from uuid import UUID

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, get_current_user, require_admin
from app.models.schemas import UserOut, UserUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("", response_model=list[UserOut])
async def list_users(
    _: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    # RLS: 運用担当者(admin/member)は全件、external は自分の行のみが返る
    rows = await conn.fetch(
        "SELECT id, email, name, role, group_id, created_at FROM public.users ORDER BY name"
    )
    return [dict(r) for r in rows]


@router.get("/me", response_model=UserOut)
async def get_me(
    user: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    row = await conn.fetchrow(
        "SELECT id, email, name, role, group_id, created_at FROM public.users WHERE id = $1", user.id
    )
    return dict(row)


@router.patch("/{user_id}", response_model=UserOut)
async def update_user(
    user_id: UUID,
    body: UserUpdate,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    fields = body.model_dump(exclude_unset=True)
    if not fields:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="更新項目がありません")

    set_clauses = []
    values: list = []
    for i, (key, value) in enumerate(fields.items(), start=1):
        set_clauses.append(f"{key} = ${i}")
        values.append(value)
    values.append(user_id)

    row = await conn.fetchrow(
        f"""
        UPDATE public.users SET {', '.join(set_clauses)}
        WHERE id = ${len(values)}
        RETURNING id, email, name, role, group_id, created_at
        """,
        *values,
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="利用者が見つかりません")
    return dict(row)
