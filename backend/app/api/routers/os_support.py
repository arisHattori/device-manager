from uuid import UUID

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, require_admin, require_operator
from app.models.schemas import OsSupportCreate, OsSupportOut, OsSupportUpdate

router = APIRouter(prefix="/os-support", tags=["os_support"])

_COLUMNS = "id, manufacturer, model_name, os_type, supported_os_versions, latest_os_version, support_end_date, notes"


@router.get("", response_model=list[OsSupportOut])
async def list_os_support(
    _: CurrentUser = Depends(require_operator),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    rows = await conn.fetch(f"SELECT {_COLUMNS} FROM public.os_support ORDER BY manufacturer, model_name")
    return [dict(r) for r in rows]


@router.post("", response_model=OsSupportOut, status_code=status.HTTP_201_CREATED)
async def create_os_support(
    body: OsSupportCreate,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    row = await conn.fetchrow(
        f"""
        INSERT INTO public.os_support
            (manufacturer, model_name, os_type, supported_os_versions, latest_os_version, support_end_date, notes)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING {_COLUMNS}
        """,
        body.manufacturer,
        body.model_name,
        body.os_type,
        body.supported_os_versions,
        body.latest_os_version,
        body.support_end_date,
        body.notes,
    )
    return dict(row)


@router.patch("/{os_support_id}", response_model=OsSupportOut)
async def update_os_support(
    os_support_id: UUID,
    body: OsSupportUpdate,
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
    values.append(os_support_id)

    row = await conn.fetchrow(
        f"""
        UPDATE public.os_support SET {', '.join(set_clauses)}
        WHERE id = ${len(values)}
        RETURNING {_COLUMNS}
        """,
        *values,
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="マスタデータが見つかりません")
    return dict(row)


@router.delete("/{os_support_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_os_support(
    os_support_id: UUID,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    result = await conn.execute("DELETE FROM public.os_support WHERE id = $1", os_support_id)
    if result == "DELETE 0":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="マスタデータが見つかりません")
