import json
import httpx
from app.core.config import settings

CATEGORIES = {
    "Billing": "Payments, invoices, refunds and charges",
    "Technical": "Bugs, errors, outages and product failures",
    "Account": "Login, access, profile and account security",
    "Shipping": "Delivery, tracking and order fulfilment",
    "General": "Other questions and product information",
}
PRIORITIES = {"Critical", "High", "Medium", "Low"}

def rule_classify(text: str) -> dict:
    value = text.lower()
    if any(word in value for word in ("fraud", "hacked", "data breach", "security breach")):
        priority, category = "Critical", "Account"
    elif any(word in value for word in ("charged twice", "double charged", "payment deducted", "money stolen", "outage", "urgent")):
        priority = "High"
        category = "Billing" if any(word in value for word in ("payment", "charge", "refund", "billing")) else "Technical"
    elif any(word in value for word in ("refund", "invoice", "payment", "charged", "billing")):
        priority, category = "Medium", "Billing"
    elif any(word in value for word in ("login", "password", "account", "sign in")):
        priority, category = "Medium", "Account"
    elif any(word in value for word in ("delivery", "shipping", "package", "order")):
        priority, category = "Medium", "Shipping"
    elif any(word in value for word in ("not working", "broken", "error", "crash")):
        priority, category = "High", "Technical"
    else:
        priority, category = "Low", "General"
    sentiment = "Frustrated" if any(word in value for word in ("angry", "frustrated", "terrible", "immediately", "unacceptable")) else "Neutral"
    return {
        "category": category, "priority": priority,
        "reason": "Assigned using keyword-based fallback rules.",
        "sentiment": sentiment, "method": "rules",
    }

async def classify_ticket(subject: str, description: str) -> dict:
    fallback = rule_classify(subject + ". " + description)
    if not settings.groq_api_key:
        return fallback

    prompt = (
        "Classify this support ticket. Return only JSON with keys category, priority, reason, sentiment. "
        "Allowed categories: " + ", ".join(CATEGORIES) + ". Allowed priorities: " + ", ".join(PRIORITIES)
        + ". Subject: " + subject + ". Description: " + description
    )
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": "Bearer " + settings.groq_api_key, "Content-Type": "application/json"},
                json={
                    "model": settings.groq_model,
                    "temperature": 0,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": "You are a precise support ticket triage assistant."},
                        {"role": "user", "content": prompt},
                    ],
                },
            )
            response.raise_for_status()
            result = json.loads(response.json()["choices"][0]["message"]["content"])

        if result.get("category") not in CATEGORIES or result.get("priority") not in PRIORITIES:
            return fallback
        return {
            "category": result["category"],
            "priority": result["priority"],
            "reason": str(result.get("reason", "Classified by Groq"))[:500],
            "sentiment": str(result.get("sentiment", "Neutral"))[:30],
            "method": "groq",
        }
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        return fallback
