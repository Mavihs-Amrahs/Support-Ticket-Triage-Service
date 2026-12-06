import os

class Settings:
    app_name = os.getenv("APP_NAME", "Support Ticket Triage Service")
    database_url = os.getenv("DATABASE_URL", "sqlite:///./support_tickets.db")
    groq_api_key = os.getenv("GROQ_API_KEY", "")
    groq_model = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")
    cors_origins = [
        origin.strip()
        for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if origin.strip()
    ]

settings = Settings()
