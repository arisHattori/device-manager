from dataclasses import dataclass
from typing import Literal

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import get_settings
from app.core.db import fetch_current_profile

bearer_scheme = HTTPBearer(auto_error=False)

Role = Literal["admin", "member", "external"]


@dataclass(frozen=True)
class CurrentUser:
    id: str
    email: str
    role: Role
    jwt_claims: dict


def _decode_jwt(token: str) -> dict:
    settings = get_settings()
    try:
        # Supabase (ローカル GoTrue) は HS256 で署名する
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="トークンの有効期限が切れています")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="トークンが不正です")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> CurrentUser:
    """全APIで必須の認証チェック (7-6)。未認証アクセスは403。"""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="認証が必要です")

    claims = _decode_jwt(credentials.credentials)
    user_id = claims.get("sub")
    email = claims.get("email", "")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="トークンが不正です")

    # 実際のロールは public.users (RLSで自己行のみ参照許可) から取得する。
    # JWTの中身だけを信用しない = クライアント側の詐称を防ぐ。
    profile = await fetch_current_profile(user_id=user_id, jwt_claims=claims)
    if profile is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="ユーザープロフィールが見つかりません")

    return CurrentUser(id=user_id, email=email or profile["email"], role=profile["role"], jwt_claims=claims)


def require_admin(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """管理者専用エンドポイントのroleチェック (7-6)。"""
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="管理者権限が必要です")
    return user


def require_operator(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    """運用担当者(admin または member)専用エンドポイントのroleチェック。"""
    if user.role not in ("admin", "member"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="運用担当者権限が必要です")
    return user
