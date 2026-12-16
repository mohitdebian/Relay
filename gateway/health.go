package main

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
)

type HealthResponse struct {
	Status string `json:"status"`
}

func newHealthHandler(backendURL string, client *http.Client) http.HandlerFunc {
	var pingURL string
	if backendURL != "" {
		pingURL = strings.TrimRight(backendURL, "/") + "/health"
	}

	inFlight := make(chan struct{}, 1)
	return func(w http.ResponseWriter, _ *http.Request) {
		if pingURL != "" {
			select {
			case inFlight <- struct{}{}:
				go func() {
					defer func() { <-inFlight }()
					resp, err := client.Get(pingURL)
					if err != nil {
						return
					}

					// Reuse the connection for small health responses without
					// reading an arbitrarily large body.
					defer resp.Body.Close()
					_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4<<10))
				}()
			default:
				// A keep-alive is already in flight.
			}
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(HealthResponse{Status: "ok"})
	}
}
