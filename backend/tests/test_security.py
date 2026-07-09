import time

import jwt
import pytest
from fastapi import HTTPException

from app.core.config import get_settings
from app.core.security import _decode_jwt


def _make_token(**overrides) -> str:
    settings = get_settings()
    payload = {
        "sub": "11111111-1111-1111-1111-111111111111",
        "email": "admin@example.com",
        "aud": "authenticated",
        "role": "authenticated",
        "exp": int(time.time()) + 3600,
        **overrides,
    }
    return jwt.encode(payload, settings.supabase_jwt_secret, algorithm="HS256")


def test_decode_jwt_accepts_valid_token():
    token = _make_token()
    claims = _decode_jwt(token)
    assert claims["sub"] == "11111111-1111-1111-1111-111111111111"


def test_decode_jwt_rejects_expired_token():
    token = _make_token(exp=int(time.time()) - 10)
    with pytest.raises(HTTPException) as exc_info:
        _decode_jwt(token)
    assert exc_info.value.status_code == 403


def test_decode_jwt_rejects_tampered_token():
    token = _make_token() + "tampered"
    with pytest.raises(HTTPException) as exc_info:
        _decode_jwt(token)
    assert exc_info.value.status_code == 403


def test_decode_jwt_rejects_wrong_secret():
    token = jwt.encode(
        {"sub": "x", "aud": "authenticated", "exp": int(time.time()) + 3600},
        "wrong-secret",
        algorithm="HS256",
    )
    with pytest.raises(HTTPException) as exc_info:
        _decode_jwt(token)
    assert exc_info.value.status_code == 403
