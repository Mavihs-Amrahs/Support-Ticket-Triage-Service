# Support Ticket Triage Service

An AI-assisted support operations dashboard. Incoming tickets are categorized and prioritized using the Groq API, validated with Pydantic, stored in MySQL, and managed through a React dashboard. If the LLM is unavailable or returns invalid data, a deterministic rule-based classifier takes over.

## Features

- Create, search, filter, inspect, and update support tickets
- Human-readable ticket references (for example, TD-2026-0001) backed by stable database IDs
- Dashboard counts and charts use live API data; sample tickets are not mixed into the workspace
- Light/dark theme toggle with the selected theme remembered in the browser
- Portfolio branding identifying Shivam Sharma as the project builder
- Groq-powered structured ticket classification
- Rule-based fallback when the model call fails
- MySQL persistence with three related tables
- Dashboard metrics and category analytics
- FastAPI Swagger documentation
- Pytest API coverage and GitHub Actions CI
- Docker Compose for local full-stack development

## Stack

React + Vite · Python · FastAPI · Pydantic · SQLAlchemy · MySQL · Groq API · Pytest · GitHub Actions · Docker

## Run with Docker

1. Copy .env.example to .env.
2. Add your GROQ_API_KEY. It is optional; the fallback classifier works without it.
3. MySQL and FastAPI are bound to the host loopback interface only; the browser reaches the API through the frontend Nginx reverse proxy. MySQL uses host port 3307 locally.
4. Run `docker compose up --build`.
5. Open the dashboard at http://localhost:8080.
6. Open API documentation locally at http://localhost:8000/docs. For a remote host, use an SSH tunnel rather than exposing the backend port.

## Run locally

Backend:
```bash
cd backend
python -m venv .venv
# Activate the virtual environment, then:
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Frontend in a second terminal:
```bash
cd frontend
npm install
npm run dev
```

## API

| Method | Endpoint | Description |
|---|---|---|
| POST | /api/v1/tickets | Create and classify a ticket |
| GET | /api/v1/tickets | List, search and filter tickets |
| GET | /api/v1/tickets/{id} | Retrieve ticket details |
| PATCH | /api/v1/tickets/{id}/status | Update ticket status |
| GET | /api/v1/analytics/overview | Dashboard metrics |
| GET | /api/v1/analytics/categories | Category counts |
| GET | /health | Health check |

List filters: status, priority, category, q, limit, and offset.

## Database

Ticket references are generated from the creation year and the database primary key (for example, `TD-2026-0001`). The integer primary key remains the internal identifier for relationships and API routes; the readable reference is returned by the API for display.

The database uses three tables:
- tickets: customer details, subject, description, status, and timestamp
- categories: normalized ticket categories
- classifications: one classification per ticket, including category, priority, reason, sentiment, and method

The method field records whether Groq or the rule-based fallback produced the result.

## Tests

Run from backend:
```bash
python -m pytest -q
``

Tests use an isolated SQLite database and do not require a Groq API key.

## Security notes

- Keep credentials in .env and never commit it.
- Use strong, unique database passwords outside local development.
- Configure CORS_ORIGINS for the actual frontend domain before public deployment.
- Validate model output before trusting or saving it.

## Project status

This is the initial functional MVP scaffold. The dashboard does not invent preview tickets or chart values when the API is unavailable. It shows an honest connection state and displays live database data once the API responds.


## Architecture and learning guide

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the detailed request lifecycle, function-by-function code map, MySQL initialization, Docker networking/ports/volumes, environment variables, testing flow, and current MVP limitations.
