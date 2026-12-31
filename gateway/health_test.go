package main

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

type healthTransport func(*http.Request) (*http.Response, error)

func (transport healthTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	return transport(req)
}

type trackedHealthBody struct {
	io.Reader
	closed chan struct{}
}

func (body trackedHealthBody) Close() error {
	close(body.closed)
	return nil
}

func checkHealthResponse(t *testing.T, handler http.HandlerFunc) {
	t.Helper()
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, httptest.NewRequest(http.MethodGet, "/health", nil))
	if w.Code != http.StatusOK || w.Header().Get("Content-Type") != "application/json" || w.Body.String() != "{\"status\":\"ok\"}\n" {
		t.Fatalf("unexpected health response: %d %v %q", w.Code, w.Header(), w.Body.String())
	}
}

func waitForHealthSignal(t *testing.T, signal <-chan struct{}) {
	t.Helper()
	select {
	case <-signal:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for the keep-alive")
	}
}

func TestHealthWithoutBackend(t *testing.T) {
	checkHealthResponse(t, newHealthHandler("", nil))
}

func TestHealthKeepAliveNormalizesURLAndClosesBody(t *testing.T) {
	urls := make(chan string, 1)
	closed := make(chan struct{})
	client := &http.Client{Transport: healthTransport(func(req *http.Request) (*http.Response, error) {
		urls <- req.URL.String()
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       trackedHealthBody{Reader: strings.NewReader("{}"), closed: closed},
		}, nil
	})}
	checkHealthResponse(t, newHealthHandler("http://backend.test/api/", client))

	waitForHealthSignal(t, closed)
	if got := <-urls; got != "http://backend.test/api/health" {
		t.Fatalf("keep-alive URL = %q", got)
	}
}

func TestHealthCoalescesKeepAliveAndRecoversAfterTimeout(t *testing.T) {
	started, timedOut, retried := make(chan struct{}), make(chan struct{}), make(chan struct{})
	release := make(chan struct{}, 1)
	t.Cleanup(func() {
		select {
		case release <- struct{}{}:
		default:
		}
	})
	var requests atomic.Int32
	client := &http.Client{
		Timeout: 100 * time.Millisecond,
		Transport: healthTransport(func(req *http.Request) (*http.Response, error) {
			switch requests.Add(1) {
			case 1:
				close(started)
				<-req.Context().Done()
				<-release
				close(timedOut)
				return nil, req.Context().Err()
			case 2:
				close(retried)
			}
			return &http.Response{StatusCode: http.StatusOK, Body: http.NoBody}, nil
		}),
	}
	handler := newHealthHandler("http://backend.test", client)
	checkHealthResponse(t, handler)
	waitForHealthSignal(t, started)
	for range 10 {
		checkHealthResponse(t, handler)
	}
	if got := requests.Load(); got != 1 {
		t.Fatalf("launched %d keep-alives while the first was still pending", got)
	}

	release <- struct{}{}
	waitForHealthSignal(t, timedOut)
	deadline := time.After(2 * time.Second)
	ticker := time.NewTicker(time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-retried:
			return
		case <-deadline:
			t.Fatal("keep-alive did not restart after a timeout")
		case <-ticker.C:
			checkHealthResponse(t, handler)
		}
	}
}

func TestHealthKeepAliveLimitsResponseDrain(t *testing.T) {
	body := strings.NewReader(strings.Repeat("x", 8<<10))
	closed := make(chan struct{})
	client := &http.Client{Transport: healthTransport(func(_ *http.Request) (*http.Response, error) {
		return &http.Response{
			StatusCode: http.StatusOK,
			Body:       trackedHealthBody{Reader: body, closed: closed},
		}, nil
	})}

	checkHealthResponse(t, newHealthHandler("http://backend.test", client))
	waitForHealthSignal(t, closed)

	// The keep-alive should close large responses without draining them in full.
	if consumed := (8 << 10) - body.Len(); consumed != 4<<10 {
		t.Fatalf("drained %d bytes, want %d", consumed, 4<<10)
	}
}
