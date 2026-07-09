from uuid import UUID

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, get_current_user, require_admin
from app.models.schemas import GroupCreate, GroupOut, GroupUpdate

router = APIRouter(prefix="/groups", tags=["groups"])


@router.get("", response_model=list[GroupOut])
async def list_groups(
    _: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    rows = await conn.fetch(
        "SELECT id, name, description, sort_order, created_at FROM public.groups ORDER BY sort_order, name"
    )
    return [dict(r) for r in rows]


@router.post("", response_model=GroupOut, status_code=status.HTTP_201_CREATED)
async def create_group(
    body: GroupCreate,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    row = await conn.fetchrow(
        """
        INSERT INTO public.groups (name, description, sort_order)
        VALUES ($1, $2, $3)
        RETURNING id, name, description, sort_order, created_at
        """,
        body.name,
        body.description,
        body.sort_order,
    )
    return dict(row)


@router.patch("/{group_id}", response_model=GroupOut)
async def update_group(
    group_id: UUID,
    body: GroupUpdate,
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
    values.append(group_id)

    row = await conn.fetchrow(
        f"""
        UPDATE public.groups SET {', '.join(set_clauses)}
        WHERE id = ${len(values)}
        RETURNING id, name, description, sort_order, created_at
        """,
        *values,
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="グループが見つかりません")
    return dict(row)


@router.delete("/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_group(
    group_id: UUID,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    result = await conn.execute("DELETE FROM public.groups WHERE id = $1", group_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="グループが見つかりません")
