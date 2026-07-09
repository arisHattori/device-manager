from uuid import UUID

import asyncpg
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, get_current_user
from app.models.schemas import LoanCreate, LoanOut

router = APIRouter(tags=["loans"])

_COLUMNS = "id, device_id, user_id, borrowed_at, due_date, returned_at"


@router.get("/loans", response_model=list[LoanOut])
async def list_loans(
    _: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
    active: bool | None = Query(default=None, description="true=貸出中のみ, false=返却済のみ"),
):
    query = f"SELECT {_COLUMNS} FROM public.loans"
    if active is True:
        query += " WHERE returned_at IS NULL"
    elif active is False:
        query += " WHERE returned_at IS NOT NULL"
    query += " ORDER BY borrowed_at DESC"
    rows = await conn.fetch(query)
    return [dict(r) for r in rows]


@router.get("/loans/me", response_model=list[LoanOut])
async def list_my_loans(
    user: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    rows = await conn.fetch(
        f"SELECT {_COLUMNS} FROM public.loans WHERE user_id = $1 ORDER BY borrowed_at DESC", user.id
    )
    return [dict(r) for r in rows]


@router.post("/devices/{device_id}/borrow", response_model=LoanOut, status_code=status.HTTP_201_CREATED)
async def borrow_device(
    device_id: UUID,
    body: LoanCreate,
    user: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    """貸出登録。admin/運用担当者(member)は貸出先を指定可能、
    利用者(external/自分自身)は自分宛のみ (RLS の loans_insert ポリシーで強制)。"""
    borrower_id = body.user_id or UUID(user.id)
    if user.role == "external" and str(borrower_id) != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="自分宛の貸出のみ登録できます")

    try:
        row = await conn.fetchrow(
            f"""
            INSERT INTO public.loans (device_id, user_id, due_date)
            VALUES ($1, $2, $3)
            RETURNING {_COLUMNS}
            """,
            device_id,
            borrower_id,
            body.due_date,
        )
    except asyncpg.UniqueViolationError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="この端末は既に貸出中です")
    except asyncpg.RaiseError as exc:
        # check_loan_insert トリガー (在庫状態 / allow_external_borrow)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc))
    except asyncpg.InsufficientPrivilegeError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="この操作を行う権限がありません")
    return dict(row)


@router.post("/loans/{loan_id}/return", response_model=LoanOut)
async def return_loan(
    loan_id: UUID,
    _: CurrentUser = Depends(get_current_user),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    try:
        row = await conn.fetchrow(
            f"""
            UPDATE public.loans SET returned_at = now()
            WHERE id = $1 AND returned_at IS NULL
            RETURNING {_COLUMNS}
            """,
            loan_id,
        )
    except asyncpg.RaiseError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="対象の貸出記録が見つかりません、または既に返却済みです")
    return dict(row)
