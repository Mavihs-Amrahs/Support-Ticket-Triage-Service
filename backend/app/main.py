from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.routes import router, seed_categories
from app.core.config import settings
from app.database import Base, SessionLocal, engine

Base.metadata.create_all(bind=engine)
with SessionLocal() as db:
    seed_categories(db)

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="AI-assisted support ticket triage API",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)

@app.get("/health", tags=["health"])
def health():
    return {"status": "ok", "service": settings.app_name}
