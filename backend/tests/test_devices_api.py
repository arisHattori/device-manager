from datetime import datetime, timezone
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.deps import get_db_conn
from app.api.routers import devices
from app.core.security import CurrentUser, get_current_user

DEVICE_ROW = {
    "id": uuid4(),
    "device_code": "AN-001",
    "name": "テスト端末",
    "category": "smartphone",
    "manufacturer": "Apple",
    "model": "iPhone 15",
    "os_type": "iOS",
    "os_version": "18",
    "status": "available",
    "created_at": datetime.now(timezone.utc),
    "current_borrower_id": None,
    "current_borrower_name": None,
    "due_date": None,
}


class FakeConnection:
    async def fetch(self, query, *args):
        return [DEVICE_ROW]

    async def fetchrow(self, query, *args):
        return DEVICE_ROW

    async def execute(self, query, *args):
        return "DELETE 1"


def _build_app(role: str) -> FastAPI:
    app = FastAPI()
    app.include_router(devices.router, prefix="/api/v1")
    app.dependency_overrides[get_current_user] = lambda: CurrentUser(
        id="11111111-1111-1111-1111-111111111111", email="u@example.com", role=role, jwt_claims={}
    )
    app.dependency_overrides[get_db_conn] = lambda: FakeConnection()
    return app


def test_external_can_list_devices():
    client = TestClient(_build_app("external"))
    response = client.get("/api/v1/devices")
    assert response.status_code == 200
    assert response.json()[0]["device_code"] == "AN-001"


def test_external_cannot_create_device():
    client = TestClient(_build_app("external"))
    response = client.post("/api/v1/devices", json={"category": "smartphone"})
    assert response.status_code == 403


def test_operator_can_create_device():
    client = TestClient(_build_app("member"))
    response = client.post("/api/v1/devices", json={"category": "smartphone", "name": "自己登録端末"})
    assert response.status_code == 201


def test_operator_cannot_edit_device():
    client = TestClient(_build_app("member"))
    response = client.patch(f"/api/v1/devices/{DEVICE_ROW['id']}", json={"status": "retired"})
    assert response.status_code == 403


def test_admin_can_edit_device():
    client = TestClient(_build_app("admin"))
    response = client.patch(f"/api/v1/devices/{DEVICE_ROW['id']}", json={"status": "retired"})
    assert response.status_code == 200
