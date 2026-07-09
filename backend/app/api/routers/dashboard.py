import asyncpg
from fastapi import APIRouter, Depends

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, require_operator
from app.models.schemas import DashboardSummary

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/summary", response_model=DashboardSummary)
async def get_summary(
    _: CurrentUser = Depends(require_operator),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    totals = await conn.fetchrow(
        """
        SELECT
          count(*) AS total,
          count(*) FILTER (WHERE status = 'lending') AS lending,
          count(*) FILTER (WHERE status = 'available') AS available
        FROM public.devices
        """
    )
    overdue = await conn.fetchval(
        """
        SELECT count(*) FROM public.loans
        WHERE returned_at IS NULL AND due_date IS NOT NULL AND due_date < current_date
        """
    )
    category_breakdown = await conn.fetch(
        "SELECT category, count(*) AS count FROM public.devices GROUP BY category ORDER BY category"
    )
    monthly_loans = await conn.fetch(
        """
        SELECT to_char(date_trunc('month', borrowed_at), 'YYYY-MM') AS month, count(*) AS count
        FROM public.loans
        WHERE borrowed_at >= date_trunc('month', now()) - interval '11 months'
        GROUP BY 1 ORDER BY 1
        """
    )
    group_lending_breakdown = await conn.fetch(
        """
        SELECT g.name AS group_name, count(*) AS count
        FROM public.loans l
        JOIN public.users u ON u.id = l.user_id
        LEFT JOIN public.groups g ON g.id = u.group_id
        WHERE l.returned_at IS NULL
        GROUP BY g.name ORDER BY count DESC
        """
    )

    return DashboardSummary(
        total_devices=totals["total"],
        lending_devices=totals["lending"],
        available_devices=totals["available"],
        overdue_devices=overdue or 0,
        category_breakdown=[dict(r) for r in category_breakdown],
        monthly_loans=[dict(r) for r in monthly_loans],
        group_lending_breakdown=[dict(r) for r in group_lending_breakdown],
    )
