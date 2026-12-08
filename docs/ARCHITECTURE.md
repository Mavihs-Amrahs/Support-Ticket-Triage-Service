# TriageDesk — Architecture and Codebase Walkthrough

This document explains the current repository implementation. It describes what the code does today and distinguishes it from planned production improvements.

## 1. High-level architecture

```mermaid
flowchart TD
  U[User / Browser] --> R[React App: frontend/src/App.jsx]
  R --> S[API helper: frontend/src/services/api.js]
  S -->|HTTP + JSON| F[FastAPI app]
  F --> M[CORS middleware]
  M --> A[API router: backend/app/api/routes.py]
  A --> P[Pydantic schemas]
  A --> C[Classifier service]
  C -->|Configured key| G[Groq chat completions API]
  C -->|No key or API/JSON/allowed-value failure| B[Rule-based fallback]
  A --> O[SQLAlchemy ORM]
  O --> D[PyMySQL driver]
  D --> DB[(MySQL: tickets, categories, classifications)]
  A -->|JSON response| S
  S --> R
```

The browser never connects directly to MySQL. It calls FastAPI. FastAPI owns validation, classification, and database access.

## 2. Startup sequence

### FastAPI startup

The backend container runs this command from `backend/Dockerfile`:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The relevant startup code is in `backend/app/main.py`:

1. Imports the API router and database objects.
2. Calls `Base.metadata.create_all(bind=engine)`. This creates any missing tables described by the imported SQLAlchemy models. It does not act as a schema migration system.
3. Opens a SQLAlchemy session and calls `seed_categories(db)`, which inserts the standard categories if they do not already exist.
4. Creates the FastAPI application.
5. Adds CORS middleware using `CORS_ORIGINS`.
6. Registers the API router.

The route module imports the SQLAlchemy model classes, so those models are registered in `Base.metadata` before `create_all` runs.

### React startup

The frontend's `frontend/src/main.jsx` mounts the React `App` component into the HTML element with id `root`. The app is built using Vite and production static files are served by Nginx in the frontend container.

## 3. Exact request flow: create a ticket

Example browser operation: the user fills the Create Ticket form and clicks Submit.

1. **React form** — `frontend/src/App.jsx`, function `submitTicket(event)`
   - Prevents the browser's default form submission.
   - Sets the loading state.
   - Calls `createTicket(form)`.
2. **Frontend API helper** — `frontend/src/services/api.js`, function `createTicket(data)`
   - Calls the shared `request()` helper.
   - Sends `POST /tickets` with JSON body and `Content-Type: application/json`.
   - The API base URL is `VITE_API_URL`, defaulting to `http://localhost:8000/api/v1`.
3. **FastAPI routing and request validation** — `backend/app/main.py` registers the router; `backend/app/api/routes.py` declares `@router.post("/tickets")`.
   - FastAPI validates the body against `TicketCreate` before entering the endpoint.
   - `TicketCreate` is defined in `backend/app/schemas/ticket.py`; it checks name/subject/description lengths and email format.
   - FastAPI resolves `Depends(get_db)` and supplies a SQLAlchemy `Session`.
4. **Endpoint orchestration** — `create_ticket(payload, db)` in `backend/app/api/routes.py`
   - Calls `seed_categories(db)`.
   - Awaits `classify_ticket(subject, description)`.
   - Looks up the returned category row.
   - Creates a `Ticket` ORM object and calls `db.add(ticket)`.
   - Calls `db.flush()` so the database generates the ticket ID before the related classification is inserted.
   - Creates a `Classification` record using the ticket ID and category ID.
   - Calls `db.commit()`.
   - Queries the saved ticket with its classification/category relationships loaded.
   - Calls `serialize(ticket)` to form the response shape.
5. **Response validation** — FastAPI validates the returned object against `TicketOut` and serializes it as JSON.
6. **React update** — `submitTicket()` adds the response to React state, selects the created ticket, closes the form, then calls `refresh()` to reload dashboard data.

### Classifier decision path

File: `backend/app/services/classifier.py`

- `classify_ticket(subject, description)` first calculates a rule-based result using `rule_classify()`.
- If `GROQ_API_KEY` is empty, it returns the rule-based result immediately.
- Otherwise it uses HTTPX to call the Groq chat-completions endpoint with the configured model and a JSON response format request.
- It parses the response body with `json.loads()`.
- It accepts the Groq result only if category and priority are in the application's allowed sets.
- HTTP errors, missing response fields, JSON parsing errors, type errors, or disallowed category/priority cause the rule result to be returned.
- The returned `method` value is `groq` or `rules`, so the dashboard/database can show which path produced the classification.

This is a simple resilient fallback, not a retry queue or guaranteed AI decision. The rule classifier is keyword based and can misclassify ambiguous text.

## 4. Other frontend/API flows

### Initial dashboard load

In `App.jsx`, `useEffect(() => { refresh(); }, [])` calls `refresh()` once after the component mounts.

`refresh()` executes three independent calls concurrently with `Promise.all()`:

- `getTickets({ limit: 100 })` → `GET /api/v1/tickets`
- `getOverview()` → `GET /api/v1/analytics/overview`
- `getCategories()` → `GET /api/v1/analytics/categories`

When all succeed, React state is updated and the API indicator becomes connected. If the calls fail, the app keeps its illustrative initial preview data and shows the demo/offline indicator. The weekly ticket-volume chart is currently sample data; overview and category metrics come from the API after a successful refresh.

### Search and filtering

The current visible-ticket search/filter is client-side in `App.jsx`, using `useMemo()` over the tickets currently loaded into React. The backend list endpoint separately supports server-side query parameters `status`, `priority`, `category`, `q`, `limit`, and `offset`, but the current dashboard does not yet send every UI filter to the server.

### Status update

The ticket detail drawer calls `changeStatus(ticket, status)`. That calls `updateStatus()` in `services/api.js`, which sends `PATCH /api/v1/tickets/{id}/status`. The backend `update_status()` route validates the allowed status, updates the ORM object, commits, reloads and returns the ticket. React updates its local state and refreshes metrics.

### Theme toggle

The theme state lives in React `App.jsx`. An effect sets the theme class and saves the choice in browser `localStorage`. CSS selectors in `frontend/src/styles.css` implement the dark color palette. This is a browser preference; it is not stored in MySQL.

## 5. MySQL: why Workbench is not required

There are two different things:

- **MySQL Server** is the database process that stores and queries data.
- **MySQL Workbench** is an optional desktop GUI client for administering and inspecting a MySQL server.

In this project, Docker Compose runs the MySQL Server in the `db` container. You do not need to open Workbench for the application to create or use its database.

On first initialization of the official MySQL container's data directory, the environment variables in `docker-compose.yml` tell the image to create the database, user and password:

- `MYSQL_DATABASE` → `support_triage`
- `MYSQL_USER` → `triage`
- `MYSQL_PASSWORD` → the application's database user's password
- `MYSQL_ROOT_PASSWORD` → root account password

Then the backend starts. SQLAlchemy's `create_all()` creates the three tables from the Python ORM models:

- `tickets`
- `categories`
- `classifications`

The schema is therefore created by application startup code, not by manually running a SQL script in Workbench. `create_all()` creates missing tables but does not provide versioned schema migrations; Alembic would be a good future improvement.

### How to connect Workbench optionally

If you choose to inspect the Docker database with Workbench, use a Standard TCP/IP connection:

- Hostname: `127.0.0.1`
- Port: `3307` (host-side published port)
- Username: value of `MYSQL_USER` in your local `.env` (default in Compose: `triage`)
- Password: value of `MYSQL_PASSWORD` in your `.env`
- Default schema: `support_triage`

Workbench is just a client connecting through the published host port. The backend does not use Workbench.

## 6. Docker Compose: how all services start and talk

File: `docker-compose.yml`

Compose defines three services:

| Service | Build/image | Port mapping | Role |
|---|---|---|---|
| `db` | `mysql:8.4` image | `3307:3306` | MySQL server |
| `backend` | Builds `backend/Dockerfile` | `8000:8000` | FastAPI/Uvicorn |
| `frontend` | Builds `frontend/Dockerfile` | `8080:80` | Nginx serves React static build |

### Port mapping

The format is `HOST_PORT:CONTAINER_PORT`.

- `3307:3306`: your Windows PC uses port 3307 to reach MySQL's container port 3306. We use 3307 because port 3306 was already occupied on your PC.
- `8000:8000`: host port 8000 reaches FastAPI port 8000.
- `8080:80`: host port 8080 reaches Nginx port 80.

The backend does **not** connect to `localhost:3307`. Containers on the Compose network resolve the database service by its name, so the backend's connection URL uses host `db` and internal port `3306`.

### Startup order and health check

- Compose creates a private project network and the named volume `mysql_data`.
- The `db` service starts MySQL and the health check polls it.
- Backend has `depends_on: db: condition: service_healthy`, so Compose waits for the database health check before starting the backend container.
- Backend gets `DATABASE_URL`, `GROQ_API_KEY`, `GROQ_MODEL` and `CORS_ORIGINS` as environment variables.
- Backend starts Uvicorn; the app creates missing tables and seeds categories.
- Frontend image builds the React app with Vite in a Node build stage, then copies static output to an Nginx image. Nginx serves the website on host port 8080.

### Image, container, volume, network

- Image: packaged template used to create containers.
- Container: running isolated process/environment created from an image.
- Volume: persistent storage; `mysql_data` keeps MySQL data when containers are recreated.
- Network: lets services communicate using service names such as `db`.

Useful commands from the repository root:

```cmd
docker compose config
docker compose up --build -d
docker compose ps
docker compose logs -f backend
docker compose logs -f db
docker compose down
```

Do not use `docker compose down -v` unless you intentionally want to delete the named database volume and its data.

## 7. Environment variables and secrets

The local `.env` file supplies values to Docker Compose. It is intentionally excluded by `.gitignore`. `.env.example` is a template and should not contain real credentials.

Compose passes relevant values into the backend container. `backend/app/core/config.py` reads them using `os.getenv()`.

The frontend browser needs a reachable API URL. Vite's `VITE_API_URL` is a build-time frontend setting; the current Docker build sets it to `http://localhost:8000/api/v1`, suitable for a local browser. For a public deployment, it must point to the publicly reachable backend URL, and backend CORS must allow the deployed frontend origin.

Important MySQL detail: the official MySQL image's initialization variables are applied when the database data directory is first initialized. Changing passwords in `.env` after the persistent volume has already been created does not automatically rotate the existing MySQL user's password. For a real password change, update the MySQL user inside the server or intentionally reinitialize disposable development data.

## 8. Testing and CI

- `backend/tests/test_api.py` contains 15 API-level tests.
- `backend/tests/conftest.py` configures an isolated SQLite database for tests and disables the Groq key, so API tests exercise the fallback path without needing a live external API.
- `.github/workflows/ci.yml` has two jobs: install backend dependencies and run pytest; install frontend dependencies and run `npm run build`.

Passing CI validates those jobs for that commit. It does not by itself prove the live Groq integration, production MySQL configuration, or public deployment.

## 9. Current MVP boundaries and next engineering improvements

Implemented now:
- Ticket create/list/detail/status update endpoints
- Groq classification with keyword fallback
- Three-table MySQL model
- Dashboard summary/category endpoints
- React ticket form, table, search/filter UI and detail drawer
- Light/dark mode persisted in browser local storage
- Docker Compose and CI test/build jobs

Not implemented yet:
- User authentication/authorization
- Ticket assignment, replies, notifications, deletion or full CRUD
- Pagination controls in the frontend
- Real time-series data for the weekly ticket-volume chart (that chart is illustrative)
- Alembic database migrations
- Production hosting, monitoring, TLS and production secret management
- Dedicated mocked tests for Groq success, malformed model responses, and API outages

Do not report the sample chart or demo-preview values as measured production analytics.
