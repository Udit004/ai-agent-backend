# HomeShip Debian k3s Home Server & Observability Runbook

Reference documentation for the **Debian k3s home server** (~8 GB RAM) and **`agentic-ai-backend`** deployment, observability, and remote management setup.

> **Note on `hireflow`:** No `hireflow` folder was found in the parent workspace directory (`c:\Users\91863\Documents\web development project`), so this document covers `agentic-ai-backend` and the shared Debian k3s cluster infrastructure directly observed during this session (where `hireflow` was seen running in the `hireflow` namespace and collected by Alloy).

---

## 1. Architecture Overview

- **Host OS:** Debian (`vivek018`) running **k3s** (single-node, ~8 GB RAM, `local-path` default StorageClass).
- **Ingress / Public Exposure:** **Cloudflare Tunnel** (`cloudflared` running on the Debian host) routing public hostnames directly to k3s `ClusterIP`s (`http://<CLUSTER_IP>:<PORT>`).
- **CI/CD:**
  - **Build:** GitHub Actions (`ubuntu-latest`) builds multi-stage Docker images and pushes immutable `:${{ github.sha }}` tags to **GHCR** (`ghcr.io/udit004/ai-agent-backend`).
  - **Deploy:** Self-hosted GitHub Actions runner (`[self-hosted, Linux, X64, ai-agent]`) decrypts `.deploy/app.env.age` with `age`, applies the Kubernetes Secret, Deployment, and Service, and patches `homeship.dev/env-sha256` to trigger a rolling restart.
- **Monitoring Stack (`monitoring` namespace):**
  - **Prometheus** (`prometheus-server:80`, `scrape_interval: 1m`, `kube-state-metrics`, `node-exporter`)
  - **Grafana Alloy** (`alloy` pod) → **Loki** (`loki:3100`) for container logs
  - **OTel Collector** (`otel-collector.monitoring.svc.cluster.local:4318`) → **Tempo** (`tempo:4317`) for traces
  - **Grafana** (`grafana:80`)
- **Cluster Management UI:** **Headlamp Web** (`headlamp` namespace) behind Cloudflare Tunnel + Cloudflare Access (email OTP).

---

## 2. `agentic-ai-backend` Deployment Files

| File | Purpose |
|---|---|
| [`.deploy/config.yml`](.deploy/config.yml) | App metadata (`agentic-ai-backend`, namespace `agentic-ai`, port `5000`, service port `80`). |
| [`.deploy/app.env.age`](.deploy/app.env.age) | `age`-encrypted `.env` file committed safely to Git. |
| [`Dockerfile`](Dockerfile) | Multi-stage `node:22-alpine` build, non-root `UID 10001`, exposes `5000`, runs `node dist/server.js`. |
| [`k8s/deployment.yml`](k8s/deployment.yml) | `replicas: 1`, `RollingUpdate` (`maxUnavailable: 0`, `maxSurge: 1`), `/health` probes, `100m`/`128Mi` requests, `500m`/`512Mi` limits, `prometheus.io/*` annotations. |
| [`k8s/service.yml`](k8s/service.yml) | `ClusterIP` on port `80` → `targetPort: http` (`5000`). |
| [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) | `build-and-push` (`ubuntu-latest`) + `deploy` (`ai-agent` self-hosted runner). |
| [`k8s/grafana-dashboard.json`](k8s/grafana-dashboard.json) | `dashboard.grafana.app/v2` dashboard (`agentic-ai-backend-obs`). |

### Encrypting `.env` Locally
Before committing secret changes:
```powershell
$DEPLOYMENT_PUBLIC_KEY = "age1cp4a3ul8jl4mfrnwrg9wsqmhylcw0zw3ew4f5w0hwkuktyvz3c5q9fuawt"
age -r $DEPLOYMENT_PUBLIC_KEY -o .deploy/app.env.age .env
age-inspect .deploy/app.env.age
```
*(Ensure `.env` uses LF line endings, no duplicate keys, and no spaces around `=`.)*

---

## 3. Observability Setup (Prometheus + Loki + Tempo + Grafana)

### Prometheus Metrics ([`observability/metrics.js`](observability/metrics.js))
- Scraped via pod annotations (`prometheus.io/scrape: "true"`, `port: "5000"`, `path: "/metrics"`).
- **Important:** `prometheus-server` has **`scrape_interval: 1m`**. In Grafana queries, use `[5m]` instead of `[$__rate_interval]` in `rate(...)` so short time windows (like `Last 15 minutes`) always have enough samples.
- For metrics that may not exist yet (like `5xx` errors), append `or vector(0)` or `or (0 * ...)` so panels show `0` instead of `No data`.

### Loki Logs via Grafana Alloy
1. **Alloy Namespace Allowlist (`monitoring` namespace → `configmap/alloy`):**
   Alloy discovers pods only in listed namespaces:
   ```hcl
   discovery.kubernetes "application_pods" {
     role = "pod"
     namespaces {
       names = ["vyaparsathi", "hireflow", "attendease", "agentic-ai"]
     }
   }
   ```
   *(Add any new app namespace here when onboarding a new project.)*
2. **Alloy RBAC Permission (required per namespace):**
   Grant `system:serviceaccount:monitoring:alloy` read access to `pods` and `pods/log` in the target namespace:
   ```bash
   kubectl apply -f - <<'EOF'
   apiVersion: rbac.authorization.k8s.io/v1
   kind: Role
   metadata:
     name: alloy-pod-logs-reader
     namespace: agentic-ai
   rules:
     - apiGroups: [""]
       resources: ["pods", "pods/log"]
       verbs: ["get", "list", "watch"]
   ---
   apiVersion: rbac.authorization.k8s.io/v1
   kind: RoleBinding
   metadata:
     name: alloy-pod-logs-reader
     namespace: agentic-ai
   subjects:
     - kind: ServiceAccount
       name: alloy
       namespace: monitoring
   roleRef:
     apiGroup: rbac.authorization.k8s.io
     kind: Role
     name: alloy-pod-logs-reader
   EOF
   ```
3. **Loki Query Pattern:**
   - Stream selector: `{instance=~"$namespace/.*"}` with `queryType: "range"`.
   - Use `[5m]` (not `[$__rate_interval]`) in LogQL `rate(...)` queries.

### OpenTelemetry Traces → Tempo ([`observability/otel.js`](observability/otel.js))
Set these in `.env` (encrypted into `.deploy/app.env.age`) because `otel-collector` lives in `monitoring`:
```env
OTEL_ENABLED=true
OTEL_SERVICE_NAME=agentic-ai-backend
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector.monitoring.svc.cluster.local:4318
```
*(Note: `/health`, `/api/status`, and `/metrics` are ignored by `HttpInstrumentation` and `requestLogger.js` to avoid probe noise.)*

### Grafana Dashboard ([`k8s/grafana-dashboard.json`](k8s/grafana-dashboard.json))
- Keep `"metadata": { "name": "agentic-ai-backend-obs" }` unchanged when editing.
- Concrete datasource UIDs used on this server:
  - Prometheus: `PBFA97CFB590B2093`
  - Loki: `cg7hekrpu6qyoa`
  - Tempo: `ag7fpxbfpkow0d`
- Pushing `k8s/grafana-dashboard.json` to GitHub does **not** auto-update Grafana; paste changes into Grafana **Dashboard Settings → JSON Model → Save changes**.

---

## 4. Cloudflare Tunnel & Server Downtime Alerts

- **Routing:** Because `cloudflared` runs on the Debian host (outside k3s), point Public Hostnames to **`http://<CLUSTER_IP>:<PORT>`** (not `*.svc.cluster.local`).
- **Whole-Server Downtime Notification (Email via Cloudflare):**
  - Cloudflare Dashboard → **Notifications** → **Add** → **Cloudflare Tunnel** → **Tunnel Health** → select tunnel → **Email**.
  - Alerts within ~1–2 minutes if the server loses power, internet, or crashes (since in-cluster Prometheus/Grafana cannot send alerts when the host itself is down).
- **Private Internal UIs:** Protect internal tools (Headlamp, Grafana, Kubero) with **Cloudflare Zero Trust → Access → Applications (Self-hosted)** using an **Allow → Emails** policy.

---

## 5. Cluster Management UIs

### Headlamp Web (Active — Recommended)
Deployed in `headlamp` namespace (`32Mi`–`96Mi` RAM) with `cluster-admin` binding, exposed via Cloudflare Tunnel + Cloudflare Access (no SSH `16443` port-forwarding needed).

- **RBAC:** `kubectl create clusterrolebinding headlamp-admin --clusterrole=cluster-admin --serviceaccount=headlamp:headlamp`
- **Permanent Token:** Stored in `Secret/headlamp-permanent-token` (`namespace: headlamp`). Retrieve anytime with:
  ```bash
  kubectl get secret headlamp-permanent-token -n headlamp -o jsonpath='{.data.token}' | base64 -d; echo
  ```

### Kubero (Installed, Scaled to `0` Replicas)
Kubero (`kubero` + `kubero-operator-system`) is installed (with `kube-rbac-proxy` patched to `quay.io/brancz/kube-rbac-proxy:v0.11.0` and `kubero-data` PVC on `local-path`), but scaled to `0` to save RAM.

- **Start Kubero when needed:**
  ```bash
  kubectl scale deployment kubero-operator-controller-manager -n kubero-operator-system --replicas=1
  kubectl scale deployment kubero -n kubero --replicas=1
  ```
- **Stop Kubero (0 MB RAM, keeps config & images):**
  ```bash
  kubectl scale deployment kubero -n kubero --replicas=0
  kubectl scale deployment kubero-operator-controller-manager -n kubero-operator-system --replicas=0
  ```
- If deploying apps via Kubero on 8 GB RAM, always use **Deployment Strategy: `Docker`** (prebuilt GHCR images) so no builds run on the home server.

---

## 6. Lightweight Redis Template (100 MB Cap)

For future apps needing Redis on this 8 GB server, deploy `redis:7-alpine` as an internal `ClusterIP` service with:
- `--maxmemory 100mb --maxmemory-policy allkeys-lru --appendonly yes`
- `requests: 64Mi`, `limits: 128Mi`, `local-path` PVC (`256Mi`)
- Internal URL: `redis://:<PASSWORD>@redis.redis.svc.cluster.local:6379` (never expose port `6379` via Cloudflare Tunnel).
