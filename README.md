# C-ITS — Cooperative Intelligent Transportation System

A Smart City Traffic Command Center demonstrating V2V (vehicle-to-vehicle)
cooperation over ordinary Internet infrastructure (WebSockets) instead of
DSRC/C-V2X radio hardware. Every "vehicle" is a browser tab running the same
React app; a FastAPI server brokers live position updates between nearby
vehicles, and each client independently predicts collisions — the server
never touches collision logic.

The map uses Leaflet and OpenStreetMap tiles and does not require a maps API
key. A Render Blueprint is provided in `render.yaml`; production hosting
requires a MongoDB connection string and an always-on backend service.

## Architecture

```
Vehicle A (browser) --WebSocket--\
Vehicle B (browser) --WebSocket---> FastAPI Broker --> Haversine nearby-filter --> broadcasts each vehicle only what's within 500m
Vehicle C (browser) --WebSocket--/
```

- **Vehicles never talk directly to each other.** The FastAPI server is the
  only broker.
- **The server never predicts collisions.** It stores each vehicle's latest
  state in RAM (never Mongo) and pushes each vehicle a filtered list of
  what's nearby. Every browser tab runs `collisionPrediction.js` on its own
  nearby list.
- **MongoDB is for persistence only** — users, registration, login history,
  collision/event logs. Local development can fall back to an in-process
  memory store if MongoDB is unavailable. Production refuses to start without
  a reachable MongoDB instance.
- **Communication layer is isolated** in `websocket_manager.py` /
  `useWebSocket.js` specifically so it can later be swapped for MQTT,
  C-V2X, or DSRC without touching collision-prediction or UI code.

## What's implemented

- Full JWT auth: register (personal/vehicle/driver/emergency-contact
  fields), login, refresh, protected routes, bcrypt hashing, auto token
  refresh on 401 via an Axios interceptor.
- Persistent authenticated WebSocket per vehicle, heartbeat ping/pong with
  RTT measurement, auto-reconnect with backoff.
- Haversine-based 500m nearby-vehicle filtering on the server; only public
  fields (`vehicleId`, type, position, speed, heading, acceleration, brake,
  timestamp) ever leave the server — license numbers, phone, email, etc.
  never do.
- Client-side collision prediction: projects both vehicles forward 1s/2s/3s,
  finds closest approach, derives risk level (Safe / Warning / High Risk /
  Collision Imminent), a heuristic collision probability, and
  time-to-collision.
- Leaflet/OpenStreetMap dashboard: nearby markers colored by risk,
  predicted "ghost" position marker, animated risk-colored lines,
  comm-radius circle, vehicle detail panel on click.
- Dashboard: connected/nearby/collision/emergency counts, average speed,
  packet counters, WebSocket status, live RTT, live clock, live event feed,
  analytics charts (speed over time, vehicle type distribution, risk
  distribution, packets/sec) via Recharts.
- Admin dashboard: connected vehicles, registered users, server stats
  (role-gated, `role: admin` at registration).
- The map displays only real WebSocket-connected vehicles and shows an
  explicit "No Active Vehicles" empty state when none are connected.

## What you'll need to supply

1. **MongoDB** for persistence — set `MONGO_URI` in `backend/.env`.
2. Multiple physical devices/tabs with GPS permission if you want to see
   genuine multi-vehicle GPS cooperation.

The map uses free OpenStreetMap tiles; no map API key or map billing account
is required.

## Running it

### Backend

```bash
cd backend
python3 -m venv venv && source venv/bin/activate   # optional but recommended
pip install -r requirements.txt
cp .env.example .env        # then edit MONGO_URI / JWT_SECRET_KEY
uvicorn app.main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env         # local API and WebSocket URLs default to localhost
npm run dev
```

Open the printed local URL (default `http://localhost:5173`) in multiple
tabs/devices, register vehicles, and grant GPS permission to see live
WebSocket updates. No dummy vehicles are generated.

To view the admin dashboard, register with `"role": "admin"` (the register
form defaults to `driver`; either add a role selector in `Register.jsx` or
register the first admin via the API directly, then log in and visit
`/admin`).

## Production deployment (Render)

The root-level `render.yaml` defines a Render Blueprint with a static
frontend and an always-on backend (`0.5 CPU / 512 MB`, currently listed at
$7/month). The static site is free; MongoDB is external and may have its own
charges. Render's free web service is not suitable for production because it
can spin down.

In Render, create a Blueprint from this repository's `main` branch. Enter a
MongoDB Atlas connection string when prompted for `MONGO_URI`; Render
generates the JWT secret. Keep secrets in Render's environment settings, not
in Git or chat. Configure Atlas network access to allow the Render service.
The Blueprint connects the public HTTPS API and WSS endpoints and sets the
frontend origin for backend CORS.

## Known trade-offs / next steps

- JWT logout is stateless (no server-side blocklist yet) — documented in
  `auth.py`. Add a Redis-backed `jti` blocklist for real token revocation.
- The in-memory Mongo fallback is for local development only; production
  startup fails if MongoDB is unavailable.
- Bundle isn't code-split yet (~930KB JS, noted by Vite's build warning) —
  fine for a demo, worth `React.lazy`-splitting the map/analytics
  routes before shipping.
- Traffic heatmap layer and some of the more exotic event types (packet
  delay detection, sudden-acceleration detection server-side) are stubbed
  as clear extension points rather than fully built out — the architecture
  is there to add them without restructuring anything.
