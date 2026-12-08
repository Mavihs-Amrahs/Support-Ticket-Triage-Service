def payload(**overrides):
    data = {
        "customer_name": "Aarav Mehta",
        "customer_email": "aarav@example.com",
        "subject": "Payment deducted twice",
        "description": "My payment was deducted twice and the order is still unpaid. Please help immediately.",
    }
    data.update(overrides)
    return data

def test_health(client):
    assert client.get("/health").json()["status"] == "ok"

def test_create_ticket(client):
    response = client.post("/api/v1/tickets", json=payload())
    assert response.status_code == 201
    assert response.json()["classification"]["category"] == "Billing"

def test_ticket_reference_is_readable_and_stable(client):
    created = client.post("/api/v1/tickets", json=payload()).json()
    expected = f"TD-{created['created_at'][:4]}-{created['id']:04d}"

    assert created["reference"] == expected
    fetched = client.get(f"/api/v1/tickets/{created['id']}").json()
    assert fetched["reference"] == expected


def test_create_ticket_requires_valid_email(client):
    assert client.post("/api/v1/tickets", json=payload(customer_email="bad-email")).status_code == 422

def test_create_ticket_requires_subject(client):
    assert client.post("/api/v1/tickets", json=payload(subject="")).status_code == 422

def test_create_ticket_requires_description(client):
    assert client.post("/api/v1/tickets", json=payload(description="short")).status_code == 422

def test_list_tickets(client):
    client.post("/api/v1/tickets", json=payload())
    result = client.get("/api/v1/tickets")
    assert result.status_code == 200 and result.json()["total"] == 1

def test_get_ticket(client):
    ticket_id = client.post("/api/v1/tickets", json=payload()).json()["id"]
    assert client.get("/api/v1/tickets/" + str(ticket_id)).status_code == 200

def test_missing_ticket_returns_404(client):
    assert client.get("/api/v1/tickets/999").status_code == 404

def test_update_ticket_status(client):
    ticket_id = client.post("/api/v1/tickets", json=payload()).json()["id"]
    result = client.patch("/api/v1/tickets/" + str(ticket_id) + "/status", json={"status": "Resolved"})
    assert result.status_code == 200 and result.json()["status"] == "Resolved"

def test_invalid_status_rejected(client):
    ticket_id = client.post("/api/v1/tickets", json=payload()).json()["id"]
    result = client.patch("/api/v1/tickets/" + str(ticket_id) + "/status", json={"status": "Unknown"})
    assert result.status_code == 422

def test_filter_by_status(client):
    client.post("/api/v1/tickets", json=payload())
    assert client.get("/api/v1/tickets?status=Open").json()["total"] == 1

def test_filter_by_priority(client):
    client.post("/api/v1/tickets", json=payload())
    assert client.get("/api/v1/tickets?priority=High").json()["total"] == 1

def test_filter_by_category(client):
    client.post("/api/v1/tickets", json=payload())
    assert client.get("/api/v1/tickets?category=Billing").json()["total"] == 1

def test_search_tickets(client):
    client.post("/api/v1/tickets", json=payload())
    assert client.get("/api/v1/tickets?q=payment").json()["total"] == 1

def test_analytics(client):
    client.post("/api/v1/tickets", json=payload())
    stats = client.get("/api/v1/analytics/overview").json()
    assert stats["total_tickets"] == 1 and stats["open_tickets"] == 1
