import pytest
from fastapi import HTTPException

from app.core.security import CurrentUser, require_admin, require_operator


def _user(role: str) -> CurrentUser:
    return CurrentUser(id="u1", email="u@example.com", role=role, jwt_claims={"sub": "u1"})


def test_require_admin_allows_admin():
    assert require_admin(_user("admin")).role == "admin"


@pytest.mark.parametrize("role", ["member", "external"])
def test_require_admin_rejects_non_admin(role):
    with pytest.raises(HTTPException) as exc_info:
        require_admin(_user(role))
    assert exc_info.value.status_code == 403


@pytest.mark.parametrize("role", ["admin", "member"])
def test_require_operator_allows_internal(role):
    assert require_operator(_user(role)).role == role


def test_require_operator_rejects_external():
    with pytest.raises(HTTPException) as exc_info:
        require_operator(_user("external"))
    assert exc_info.value.status_code == 403
