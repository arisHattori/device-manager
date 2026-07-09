from datetime import date

import pytest

from app.jobs.reminder import format_message, send_due_reminders


def test_format_message_contains_device_and_borrower():
    text = format_message("AN-001", "貸出用 iPhone", "社外 次郎", date(2026, 7, 16))
    assert "AN-001" in text
    assert "貸出用 iPhone" in text
    assert "社外 次郎" in text
    assert "2026-07-16" in text


@pytest.mark.asyncio
async def test_send_due_reminders_skips_without_webhook(monkeypatch):
    # SLACK_WEBHOOK_URL 未設定時はDBに触れず0件を返す
    from app.core import config

    monkeypatch.setattr(
        config,
        "get_settings",
        lambda: config.Settings(slack_webhook_url=None),
    )
    # reminder モジュールが参照する get_settings も差し替える
    import app.jobs.reminder as reminder_module

    monkeypatch.setattr(
        reminder_module, "get_settings", lambda: config.Settings(slack_webhook_url=None)
    )

    sent = await send_due_reminders(pool=None)  # type: ignore[arg-type]
    assert sent == 0
