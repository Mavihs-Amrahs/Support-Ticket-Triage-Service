from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import case, func
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models.ticket import Category, Classification, Ticket
from app.schemas.ticket import StatusUpdate, TicketCreate, TicketList, TicketOut
from app.services.classifier import CATEGORIES, classify_ticket

router = APIRouter(prefix="/api/v1", tags=["tickets"])
VALID_STATUSES = {"Open", "In Progress", "Resolved", "Closed"}
PRIORITY_ORDER = case(
    (Classification.priority == "Critical", 4),
    (Classification.priority == "High", 3),
    (Classification.priority == "Medium", 2),
    (Classification.priority == "Low", 1),
    else_=0,
)

def seed_categories(db: Session):
    for name, description in CATEGORIES.items():
        if not db.query(Category).filter_by(name=name).first():
            db.add(Category(name=name, description=description))
    db.commit()

def ticket_query(db: Session):
    return db.query(Ticket).options(joinedload(Ticket.classification).joinedload(Classification.category))

def serialize(ticket: Ticket):
    item = ticket.classification
    return {
        "id": ticket.id,
        "reference": f"TD-{ticket.created_at.year}-{ticket.id:04d}",
        "customer_name": ticket.customer_name,
        "customer_email": ticket.customer_email,
        "subject": ticket.subject,
        "description": ticket.description,
        "status": ticket.status,
        "created_at": ticket.created_at,
        "classification": {
            "category": item.category.name,
            "priority": item.priority,
            "reason": item.reason,
            "sentiment": item.sentiment,
            "method": item.method,
        },
    }

@router.post("/tickets", response_model=TicketOut, status_code=201)
async def create_ticket(payload: TicketCreate, db: Session = Depends(get_db)):
    seed_categories(db)
    result = await classify_ticket(payload.subject, payload.description)
    category = db.query(Category).filter_by(name=result["category"]).one()
    ticket = Ticket(
        customer_name=payload.customer_name,
        customer_email=str(payload.customer_email),
        subject=payload.subject,
        description=payload.description,
        status="Open",
    )
    db.add(ticket)
    db.flush()
    db.add(Classification(
        ticket_id=ticket.id,
        category_id=category.id,
        priority=result["priority"],
        reason=result["reason"],
        sentiment=result["sentiment"],
        method=result["method"],
    ))
    db.commit()
    saved = ticket_query(db).filter(Ticket.id == ticket.id).first()
    return serialize(saved)

@router.get("/tickets", response_model=TicketList)
def list_tickets(
    status: str | None = None,
    priority: str | None = None,
    category: str | None = None,
    q: str | None = None,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    query = ticket_query(db).join(Classification).join(Category)
    if status:
        query = query.filter(Ticket.status == status)
    if priority:
        query = query.filter(Classification.priority == priority)
    if category:
        query = query.filter(Category.name == category)
    if q:
        pattern = "%" + q + "%"
        query = query.filter(
            Ticket.subject.ilike(pattern)
            | Ticket.description.ilike(pattern)
            | Ticket.customer_name.ilike(pattern)
        )
    total = query.count()
    rows = query.order_by(PRIORITY_ORDER.desc(), Ticket.created_at.desc()).offset(offset).limit(limit).all()
    return {"items": [serialize(row) for row in rows], "total": total}

@router.get("/tickets/{ticket_id}", response_model=TicketOut)
def get_ticket(ticket_id: int, db: Session = Depends(get_db)):
    ticket = ticket_query(db).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    return serialize(ticket)

@router.patch("/tickets/{ticket_id}/status", response_model=TicketOut)
def update_status(ticket_id: int, payload: StatusUpdate, db: Session = Depends(get_db)):
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=422, detail="Status must be one of " + ", ".join(sorted(VALID_STATUSES)))
    ticket = ticket_query(db).filter(Ticket.id == ticket_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    ticket.status = payload.status
    db.commit()
    updated = ticket_query(db).filter(Ticket.id == ticket_id).first()
    return serialize(updated)

@router.get("/analytics/overview")
def analytics_overview(db: Session = Depends(get_db)):
    total = db.query(func.count(Ticket.id)).scalar() or 0
    statuses = dict(db.query(Ticket.status, func.count(Ticket.id)).group_by(Ticket.status).all())
    priorities = dict(db.query(Classification.priority, func.count(Classification.id)).group_by(Classification.priority).all())
    return {
        "total_tickets": total,
        "open_tickets": statuses.get("Open", 0),
        "in_progress": statuses.get("In Progress", 0),
        "resolved_tickets": statuses.get("Resolved", 0),
        "critical_tickets": priorities.get("Critical", 0),
        "by_status": statuses,
        "by_priority": priorities,
    }

@router.get("/analytics/categories")
def analytics_categories(db: Session = Depends(get_db)):
    rows = db.query(Category.name, func.count(Classification.id)).outerjoin(Classification).group_by(Category.name).all()
    return [{"category": name, "count": count} for name, count in rows]
