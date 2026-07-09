from uuid import UUID

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, get_current_user, require_admin, require_operator
from app.models.schemas import DeviceCategory, DeviceCreate, DeviceOut, DeviceStatus, DeviceUpdate

router = APIRouter(prefix="/devices", tags=["devices"])

_LIST_QUERY = """
SELECT
  d.id, d.device_code, d.name, d.category, d.manufacturer, d.model,
  d.os_type, d.os_version, d.status, d.created_at,
  l.user_id AS current_borrower_id,
  u.name AS current_borrower_name,
  l.due_date
FROM public.devices d
LEFT JOIN public.loans l ON l.device_id = d.id AND l.returned_at IS NULL
LEFT JOIN public.users u ON u.id = l.user_id
"""


@router.get("", response_model=list[DeviceOut])
async def list_devices(
    _: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
    q: str | None = Query(default=None, max_length=200, description="端末名・管理コード・機種名・メーカーで横断検索"),
    category: DeviceCategory | None = None,
    os_type: str | None = Query(default=None, max_length=100),
    status_filter: DeviceStatus | None = Query(default=None, alias="status"),
    group_id: UUID | None = Query(default=None, description="現在の借用者の所属グループで絞り込み"),
    tab: str = Query(default="all", pattern="^(all|lending|overdue)$"),
):
    conditions: list[str] = []
    values: list = []

    def add(cond: str, value) -> None:
        values.append(value)
        conditions.append(cond.format(i=len(values)))

    if q:
        add(
            "(d.name ILIKE '%' || ${i} || '%' OR d.device_code ILIKE '%' || ${i} || '%' "
            "OR d.model ILIKE '%' || ${i} || '%' OR d.manufacturer ILIKE '%' || ${i} || '%')",
            q,
        )
    if category:
        add("d.category = ${i}", category)
    if os_type:
        add("d.os_type = ${i}", os_type)
    if status_filter:
        add("d.status = ${i}", status_filter)
    if group_id:
        add("u.group_id = ${i}", group_id)

    if tab == "lending":
        conditions.append("d.status = 'lending'")
    elif tab == "overdue":
        conditions.append("d.status = 'lending' AND l.due_date < current_date")

    query = _LIST_QUERY
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY d.device_code"

    rows = await conn.fetch(query, *values)
    return [dict(r) for r in rows]


@router.get("/{device_id}", response_model=DeviceOut)
async def get_device(
    device_id: UUID,
    _: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    row = await conn.fetchrow(_LIST_QUERY + " WHERE d.id = $1", device_id)
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="端末が見つかりません")
    return dict(row)


@router.post("", response_model=DeviceOut, status_code=status.HTTP_201_CREATED)
async def create_device(
    body: DeviceCreate,
    _: CurrentUser = Depends(require_operator),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    """admin による通常登録、および 運用担当者による端末自己登録 (6-2) の両方をここで受け付ける。"""
    normalized = body.normalized()
    try:
        row = await conn.fetchrow(
            """
            INSERT INTO public.devices (device_code, name, category, manufacturer, model, os_type, os_version)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING id, device_code, name, category, manufacturer, model, os_type, os_version, status, created_at,
                      NULL::uuid AS current_borrower_id, NULL::text AS current_borrower_name, NULL::date AS due_date
            """,
            normalized.device_code,
            normalized.name,
            normalized.category,
            normalized.manufacturer,
            normalized.model,
            normalized.os_type,
            normalized.os_version,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="この端末コードは既に使用されています")
    return dict(row)


@router.patch("/{device_id}", response_model=DeviceOut)
async def update_device(
    device_id: UUID,
    body: DeviceUpdate,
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
    values.append(device_id)

    try:
        row = await conn.fetchrow(
            f"UPDATE public.devices SET {', '.join(set_clauses)} WHERE id = ${len(values)} RETURNING id",
            *values,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="この端末コードは既に使用されています")
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="端末が見つかりません")

    updated = await conn.fetchrow(_LIST_QUERY + " WHERE d.id = $1", device_id)
    return dict(updated)


@router.delete("/{device_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_device(
    device_id: UUID,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    try:
        result = await conn.execute("DELETE FROM public.devices WHERE id = $1", device_id)
    except asyncpg.RaiseError as exc:
        # guard_device_delete トリガー (貸出中は削除不可, 7-5)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc))
    if result == "DELETE 0":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="端末が見つかりません")
