# Local orchestration (Aspire TypeScript AppHost)

Runs Azurite, the Azure Functions API, the Preact app, and the French site with
one command:

```bash
cd apphost
npm install
aspire run
```

The Aspire dashboard URL is printed at startup. Environment variables set by
Aspire are real process variables and override `api/local.settings.json`,
`app/.env`, and `.env.local`; those files remain unchanged for standalone
development and production.

## Prerequisites

- [Aspire CLI](https://aspire.dev/get-started/install-cli/)
- Node.js 20.19+, 22.13+, or 24+
- .NET SDK
- Azure Functions Core Tools

| Resource | Fixed local address | Dashboard health |
|---|---|---|
| `db` | Azurite blob / queue / table: ports 10000 / 10001 / 10002 | — |
| `api` | http://localhost:7071 (`/api/health`) | API health |
| `app` | http://localhost:5173 | `/` |
| `site.fr` | http://localhost:5180 | `/` |
| `mocks` (optional) | http://localhost:7090 | `/healthz` |

`api` waits for Azurite and, when enabled, for the mock. The Functions host is
started with CORS for the `app` and `site.fr` origins. Production CORS remains
an Azure platform setting.

## Parameters

Without mocks, store the Azure Maps key in Aspire user-secrets (outside the
repository), or supply it from the dashboard:

```bash
aspire secret set Parameters:azure-maps-api-key "<subscription-key>"
```

| Parameter | Secret | Used by | Environment variable |
|---|---|---|---|
| `azure-maps-api-key` | yes | `api` | `AZURE_MAPS_API_KEY` |

The dashboard shows a description for each parameter. A resource whose
parameter has no value remains in the **Waiting** state. With `MOCKS=maps`, the
AppHost uses a dummy key and no parameter is created.

## Optional Azure Maps mock

The mock is a plain Node.js process (not Docker) and replaces Azure Maps for
both geocoding and route requests:

```bash
MOCKS=maps aspire run
```

PowerShell:

```powershell
$env:MOCKS = 'maps'; aspire run
```

`MOCKS=all` is equivalent. Without `MOCKS`, `api` uses the real
`https://atlas.microsoft.com` endpoint and requires
`azure-maps-api-key`.

The mock supports:

- `GET /geocode`
- `GET /route/directions/json?api-version=1.0`
- `GET` or `POST /route/directions?api-version=2025-01-01`

### Scenarios

A keyword in the geocoding address, mock request query/body, or
`MAPS_SCENARIO` selects a scenario. `MAPS_SCENARIO` applies to every request and
is useful with the current `api`, which sends numeric route coordinates.

| Keyword / setting | Result |
|---|---|
| default | Several geocoding results, or a route with instructions across Nantes, Angers/Le Mans, Tours and Paris |
| `road-numbers` | Instruction without `street`, with `roadNumbers` |
| `take-exit` | `TAKE_EXIT` instruction with signpost text |
| `no-route` | No route (`api` returns 404) |
| `empty` | Route with empty instructions (`api` returns 404) |
| `no-result` | No geocoding result |
| `error` | Upstream HTTP 500 (`api` returns 502) |
| `slow` | Two-second delay |
| `malformed` | Newly optional/omitted fields for defensive parsing |

For the route only, set the scenario before launching Aspire:

```bash
MOCKS=maps MAPS_SCENARIO=take-exit aspire run
```

```powershell
$env:MOCKS = 'maps'; $env:MAPS_SCENARIO = 'take-exit'; aspire run
```

Because the AppHost sets `AZURE_MAPS_BASE_URL` only for local mock runs, the API
continues to default to `https://atlas.microsoft.com` for standalone and
production runs.
