<div align="center">
  <br />
  <img src="./docs/logo-light.svg#gh-light-mode-only" alt="RELAY_" height="64" /><img src="./docs/logo-dark.svg#gh-dark-mode-only" alt="RELAY_" height="64" />
  <p>
    <strong>A high-performance, open-source API management platform and gateway.</strong>
  </p>
  <br />

  [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
  [![CI Pipeline](https://github.com/mohitdebian/Relay/actions/workflows/ci.yml/badge.svg)](https://github.com/mohitdebian/Relay/actions/workflows/ci.yml)
  
  [![PRD](https://img.shields.io/badge/PRD-Product_Requirements-555555.svg)](./docs/PRD.md)
  [![HLD](https://img.shields.io/badge/HLD-High_Level_Design-555555.svg)](./docs/HLD.md)
  [![LLD](https://img.shields.io/badge/LLD-Low_Level_Design-555555.svg)](./docs/LLD.md)
  [![Design](https://img.shields.io/badge/Design-UI_&_UX-555555.svg)](./docs/design.md)
</div>

<br />

Relay is a self-hosted, lightweight alternative to enterprise API gateways. It provides a Go-based reverse proxy coupled with a Next.js dashboard for managing API keys, rate limits, analytics, and webhooks.

## <img src="./docs/headers/documentation-light.svg#gh-light-mode-only" alt="Documentation" height="24" /><img src="./docs/headers/documentation-dark.svg#gh-dark-mode-only" alt="Documentation" height="24" />

- **[Product Requirements Document (PRD)](./docs/PRD.md)** - Feature specifications and product goals.
- **[High-Level Design (HLD)](./docs/HLD.md)** - System component architecture.
- **[Low-Level Design (LLD)](./docs/LLD.md)** - Database schema (ER diagram), rate-limiting algorithms, and queue architecture.
- **[Design System & UI](./docs/design.md)** - Frontend architecture and design guidelines.

## <img src="./docs/headers/features-light.svg#gh-light-mode-only" alt="Features" height="24" /><img src="./docs/headers/features-dark.svg#gh-dark-mode-only" alt="Features" height="24" />

- **Go Gateway Proxy**: Fast reverse proxy with zero-downtime routing, retry transports, and connection pooling.
- **API Key Management**: Secure SHA-256 hashed API keys with prefixes, expiration dates, and one-click revocation.
- **Configurable Rate Limiting**: Per-API sliding-window rate limiting backed by Redis.
- **Real-time Analytics**: Monitor request volumes, latencies, and status code distributions directly from the dashboard.
- **Asynchronous Webhooks**: Event-driven webhook dispatch with HMAC-SHA256 signatures, exponential backoff, and BullMQ queues.
- **Multi-Workspace & RBAC**: Isolate environments and invite team members with Owner, Admin, or Viewer roles.
- **Audit Logging**: Complete trail of all actions performed within a workspace.

## <img src="./docs/headers/architecture-light.svg#gh-light-mode-only" alt="Architecture" height="24" /><img src="./docs/headers/architecture-dark.svg#gh-dark-mode-only" alt="Architecture" height="24" />

```mermaid
graph LR
    Client([Client Apps]) --> Gateway["Relay Gateway<br>(Go)"]
    Gateway --> Redis[(Redis)]
    Gateway --> DB[(PostgreSQL)]
    Gateway --> Upstream([Upstream APIs])
    
    Admin([Developers]) --> Dashboard["Dashboard<br>(Next.js)"]
    Dashboard --> Auth[Neon Auth]
    Dashboard --> API["Management API<br>(Node.js)"]
    API --> DB
    API --> Redis
    API --> BullMQ[BullMQ Worker]
    BullMQ -.-> Webhooks([Customer Webhooks])
```

## <img src="./docs/headers/getting-started-light.svg#gh-light-mode-only" alt="Getting Started" height="24" /><img src="./docs/headers/getting-started-dark.svg#gh-dark-mode-only" alt="Getting Started" height="24" />

### Prerequisites
- Node.js 20+
- Go 1.24+
- PostgreSQL
- Redis

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/mohitdebian/Relay.git
   cd Relay
   ```

2. **Start the local dependencies**

   If PostgreSQL and Redis are not already running, start just those services with Docker Compose from the repository root:
   ```bash
   docker compose up -d postgres redis
   ```
   The included Compose file publishes PostgreSQL on port 5432 and Redis on port 6380. Use the port of your own Redis instance if you are not using Compose.

3. **Setup Management API** (in a new terminal at the repository root)
   ```bash
   cd apps/api
   npm install
   cp ../../.env.example .env
   # Edit .env to match your PostgreSQL and Redis instances before starting.
   # For the Compose Redis service, use REDIS_URL=redis://localhost:6380.
   npm run dev
   ```

4. **Setup Dashboard** (in a new terminal at the repository root)
   ```bash
   cd apps/dashboard
   npm install
   # Create .env.local with NEXT_PUBLIC_API_URL=http://localhost:4000
   # Add your own auth settings if using authenticated features.
   npm run dev
   ```

5. **Setup Gateway Proxy** (in a new terminal at the repository root)
   ```bash
   cd gateway
   go mod download
   # Export DATABASE_URL and REDIS_URL with the same values used by the API.
   go run .
   ```
   The Go gateway reads these values from the process environment rather than from the API's `.env` file.

### Run gateway tests

From the repository root, run the same command used by the gateway CI job:

```bash
cd gateway
go test -race ./...
```

## <img src="./docs/headers/tech-stack-light.svg#gh-light-mode-only" alt="Tech Stack" height="24" /><img src="./docs/headers/tech-stack-dark.svg#gh-dark-mode-only" alt="Tech Stack" height="24" />

| Component | Technology | Description |
| :--- | :--- | :--- |
| **Gateway** | Go, `net/http` | High-performance edge proxy |
| **Management API** | Node.js, Express, TypeScript | RESTful control plane |
| **Dashboard** | Next.js 16, React 19, Vanilla CSS | Server-side rendered admin UI |
| **Database** | PostgreSQL (Neon Serverless) | Primary data store |
| **Cache & Queues**| Redis, BullMQ | Rate limiting and async job processing |
| **Authentication**| Neon Auth | Secure OpenID Connect user management |

## <img src="./docs/headers/project-structure-light.svg#gh-light-mode-only" alt="Project Structure" height="24" /><img src="./docs/headers/project-structure-dark.svg#gh-dark-mode-only" alt="Project Structure" height="24" />

```text
relay/
├── apps/
│   ├── api/          # Management API (Node.js/Express)
│   └── dashboard/    # Web UI (Next.js 16)
├── gateway/          # API Gateway Proxy (Go)
├── .github/          # CI/CD Workflows
└── docker-compose.yml
```

## <img src="./docs/headers/contributing-light.svg#gh-light-mode-only" alt="Contributing" height="24" /><img src="./docs/headers/contributing-dark.svg#gh-dark-mode-only" alt="Contributing" height="24" />

We love contributions! Whether it's bug reports, feature requests, or pull requests, all contributions are welcome. Please read our contributing guidelines before submitting a PR.

## <img src="./docs/headers/license-light.svg#gh-light-mode-only" alt="License" height="24" /><img src="./docs/headers/license-dark.svg#gh-dark-mode-only" alt="License" height="24" />

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
