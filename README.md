# API Sentinel

**Know when your APIs slow down, break their contracts, or go offline—before your users do.**

API Sentinel is an end-to-end API observability, reliability, and testing platform. Instead of juggling separate tools for uptime checks, latency dashboards, schema validation, incident tracking, and load testing, engineering teams get a single workspace to monitor every service from development through production.

---

## How API Sentinel Works (End-to-End Flow)

```mermaid
flowchart LR
    A["Register API & Environments"] --> B["Configure Endpoint Monitors"]
    B --> C["Automated Scheduled Probes"]
    C --> D["Health & Schema Evaluation"]
    D --> E["Live Health Dashboard & Metrics"]
    D --> F["Alert Rules & Incident Correlation"]
    F --> G["Email / Slack / Webhook Notifications"]
    A --> H["API Tester & Load Testing"]
```

---

## Why Teams Use API Sentinel

- **Spot issues in seconds, not after support tickets arrive**: Continuous synthetic probes check your endpoints on your schedule and surface real-time `HEALTHY`, `DEGRADED`, `DOWN`, and `UNKNOWN` states—never assuming an unmonitored API is healthy.
- **Catch silent breakages (`HTTP 200` with broken payloads)**: Automatic contract monitoring detects missing fields, type changes, and breaking response shifts even when status codes look normal.
- **Pinpoint *which* endpoint or environment is struggling**: Drill down from organization-wide endpoint health into a single API, compare `Development`, `Staging`, `UAT`, and `Production` side by side, or overlay multiple monitors on one color-coded graph.
- **Turn noise into actionable incidents**: Alert rules, cooldowns, and automated incident timelines group recurring failures into clear `OPEN → ACKNOWLEDGED → RESOLVED` workflows routed to Email, Slack, or Webhooks.
- **Test before you ship**: Debug endpoints in the built-in API Tester (with `cURL` import) and validate capacity with on-demand load tests from the same platform.

---

## Key Features & How They Deliver Value

### 1. Application Health Dashboard & API Drill-Down

Navigate seamlessly from high-level system health down to individual endpoint executions and configuration:

```mermaid
flowchart TD
    Home["Application Health Overview (/dashboard)"] --> Cards["Clickable Summary Cards"]
    Home --> Table["API Health Overview Table"]
    Cards -->|"Total / Healthy / Issues"| Dir["API Directory (/monitoring/apis?status=...)"]
    Cards -->|"Active Incidents"| IncPage["Incidents Workspace (/incidents)"]
    Table -->|"Click Any Row"| ApiDash["Individual API Dashboard (/monitoring/apis/:apiId)"]
    Dir --> ApiDash
    ApiDash --> T1["Overview: Availability, P50/P95/P99, History"]
    ApiDash --> T2["Endpoints: Live Status + Slide-Over Probe Drawer"]
    ApiDash --> T3["Monitors: Intervals, Auth, Next Run, Pause/Run"]
    ApiDash --> T4["Metrics: 1h / 6h / 24h / 7d / 30d Charts"]
    ApiDash --> T5["Incidents: Correlated Outages & Alert Events"]
    ApiDash --> T6["Settings: API, Environments, Auth & Headers"]
```

- **At-a-Glance Health Summary**: Track **Total Endpoints**, **Healthy Endpoints**, **Issues / Degraded**, and **Active Incidents** from live execution data, with one-click filtering into affected services.
- **Service vs. Endpoint Clarity**: See both the individual endpoint status (`GET /checkout`, `POST /orders`) and the aggregated health of its parent service (`SVC: HEALTHY | DEGRADED | DOWN | UNKNOWN`), so a partial outage on one route never hides behind healthy `/health` checks.

---

### 2. Health Evaluation & Service Aggregation

Every endpoint is evaluated over a sliding window of its last 20 executions, and service-level health is deterministically rolled up across all monitored endpoints:

```mermaid
flowchart TD
    Checks["Last 20 Endpoint Executions"] --> HasHistory{"Any Valid Checks?"}
    HasHistory -->|No| Unknown["UNKNOWN (Never Treated as Healthy)"]
    HasHistory -->|Yes| DownCheck{"3+ Consecutive Failures OR Availability Below 70%?"}
    DownCheck -->|Yes| EpDown["Endpoint: DOWN"]
    DownCheck -->|No| DegCheck{"Breaking Schema Drift OR 1-2 Failures OR Latency Above 1000ms OR Availability Below 95%?"}
    DegCheck -->|Yes| EpDeg["Endpoint: DEGRADED"]
    DegCheck -->|No| EpHealthy["Endpoint: HEALTHY"]

    EpDown --> Agg["Service-Level Aggregation"]
    EpDeg --> Agg
    EpHealthy --> Agg

    Agg -->|"All Evaluated Endpoints DOWN"| SvcDown["SVC: DOWN"]
    Agg -->|"Any Endpoint DOWN or DEGRADED"| SvcDeg["SVC: DEGRADED"]
    Agg -->|"All Evaluated Endpoints HEALTHY"| SvcHealthy["SVC: HEALTHY"]
    Agg -->|"No Endpoints Have History"| SvcUnknown["SVC: UNKNOWN"]
```

---

### 3. Multi-Monitor Comparison Dashboards

- **Custom Dashboards (`/dashboards`)**: Create project-scoped dashboards with resizable stat, gauge, bar, table, and time-series widgets.
- **Side-by-Side Monitor Comparison**: When viewing all APIs or all monitors, time-series charts plot each monitor in its own distinct color with a numbered index legend (`#1`, `#2`, `#3`, ...)—hover to highlight a monitor, or click to isolate it.
- **API & Monitor Index Bars**: Filter the entire dashboard to a specific API, environment, or individual monitor with one click, across `5m` to `30d` time windows.

---

### 4. API Reliability Score (0–100)

Distills complex telemetry into a single **0–100 score and grade** (`EXCELLENT` to `CRITICAL`) so teams can track reliability trends and compare environments objectively:

```mermaid
flowchart LR
    Avail["Availability (35%)"] --> Score["Composite Reliability Score (0-100)"]
    Err["Error Rate (25%)"] --> Score
    Lat["Response Latency (20%)"] --> Score
    Stab["Latency Stability / Jitter (10%)"] --> Score
    Schema["Schema Stability (10%)"] --> Score
    Score --> Grade["Grade: EXCELLENT / GOOD / FAIR / POOR / CRITICAL"]
```

---

### 5. Schema & Contract Drift Detection

- **Baseline Versioning**: Capture response schemas automatically or approve a baseline version per endpoint and environment.
- **Breaking Change Alerts**: Detect removed fields, missing required properties, type changes, and structural shifts—immediately flagging affected endpoints as `DEGRADED` even when they return `HTTP 200 OK`.

---

### 6. Alerting, Routing & Incident Lifecycle

```mermaid
stateDiagram-v2
    [*] --> NORMAL
    NORMAL --> PENDING: Threshold breached
    PENDING --> FIRING: Breached for duration
    PENDING --> NORMAL: Metric recovers
    FIRING --> RESOLVED: Condition clears
    RESOLVED --> NORMAL: Cooldown complete

    state "Incident Lifecycle" as Inc {
        OPEN --> ACKNOWLEDGED: Team acknowledges
        ACKNOWLEDGED --> INC_RESOLVED: Issue fixed or auto-resolved
        OPEN --> INC_RESOLVED: Auto-recovery
    }
```

- **Flexible Alert Rules**: Trigger alerts on error rate, `P95` latency, availability, consecutive failures, reliability score, or schema changes with configurable evaluation intervals and cooldowns.
- **Notification Routing**: Deliver alerts to **Email** (Gmail SMTP / Resend), **Slack**, or **HMAC-SHA256 signed Webhooks** via contact points, routing policies, and maintenance silences—with full delivery history.
- **Incident Management**: Correlate firing alerts into incidents with complete event timelines, duration tracking, and `Acknowledge` / `Resolve` actions.

---

### 7. Built-In API Tester & Load Testing

- **Interactive API Tester (`/api-tester`)**: Send ad-hoc requests, inspect response headers/timings/assertions, import `cURL` commands, and organize saved requests into project collections.
- **Load Testing (`/load-tests`)**: Run duration-based or request-count load tests directly against any registered API and environment to measure throughput, error rates, and tail latency (`P95`/`P99`) under stress.

---

### 8. Organizations, Projects & Access Control

- Isolate teams and services using **Organizations** and **Projects**, with role-based permissions (`Owner`, `Admin`, `Member`, `Viewer`).
- Deleting a project cleanly cascade-deletes all project-scoped APIs, environments, monitors, dashboards, and alert rules while unscheduling active background jobs.

---

## Quick Start (Local)

1. **Start infrastructure** (database and job queue):
   ```bash
   docker compose up -d
   ```

2. **Start the backend** (configure `DATABASE_URL`, `REDIS_HOST`/`REDIS_URL`, and your Gmail SMTP or Resend email credentials in `backend/.env`):
   ```bash
   cd backend
   cp .env.example .env
   npm install
   npx prisma generate && npx prisma db push
   npm run start:dev
   ```

3. **Start the frontend**:
   ```bash
   cd frontend
   pnpm install
   pnpm dev
   ```

4. **Open the app**:
   - **API Sentinel Web App**: `http://localhost:5174`
   - **Optional Demo Target API** (`cd demo-api && node server.js`): `http://localhost:4000`
