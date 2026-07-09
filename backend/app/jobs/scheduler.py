from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from app.core.db import get_pool
from app.jobs.reminder import send_due_reminders

_scheduler: AsyncIOScheduler | None = None


async def _run_due_reminder() -> None:
    await send_due_reminders(get_pool())


def start_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        return
    _scheduler = AsyncIOScheduler(timezone="Asia/Tokyo")
    # 毎朝9時 (JST) に返却リマインドを送信 (7-4)
    _scheduler.add_job(
        _run_due_reminder,
        CronTrigger(hour=9, minute=0),
        id="due_reminder",
        replace_existing=True,
    )
    _scheduler.start()


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
