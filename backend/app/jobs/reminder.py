"""返却リマインドの Slack Webhook 通知バッチ (仕様 7-4)。

settings.return_reminder_days 日以内に返却期限を迎える (または既に超過した)
未返却・未通知の貸出を毎朝抽出し、Slack Incoming Webhook に投稿する。

このジョブはサービスコンテキスト (RLSの外側) で動作する。
Webhook URL は秘匿情報のためバックエンドの環境変数でのみ保持し、
フロントエンドには一切渡さない (7-6)。
"""

import logging

import asyncpg
import httpx

from app.core.config import get_settings

logger = logging.getLogger("device_ledger.reminder")

_PICK_QUERY = """
SELECT
  l.id,
  l.due_date,
  d.device_code,
  coalesce(nullif(d.name, ''), d.model, d.device_code) AS device_label,
  u.name AS borrower_name
FROM public.loans l
JOIN public.devices d ON d.id = l.device_id
JOIN public.users u ON u.id = l.user_id
WHERE l.returned_at IS NULL
  AND l.notified_at IS NULL
  AND l.due_date IS NOT NULL
  AND l.due_date <= current_date + (
    SELECT (value #>> '{}')::int FROM public.settings WHERE key = 'return_reminder_days'
  )
ORDER BY l.due_date
"""


def format_message(device_code: str, device_label: str, borrower_name: str, due_date) -> str:
    return (
        f":alarm_clock: 返却期限のお知らせ: {device_code}「{device_label}」"
        f"(借用者: {borrower_name}) の返却期限は {due_date:%Y-%m-%d} です。"
    )


async def send_due_reminders(pool: asyncpg.Pool) -> int:
    """通知した件数を返す。Webhook未設定なら何もしない。"""
    webhook_url = get_settings().slack_webhook_url
    if not webhook_url:
        logger.info("SLACK_WEBHOOK_URL が未設定のためリマインド通知をスキップします")
        return 0

    async with pool.acquire() as conn:
        rows = await conn.fetch(_PICK_QUERY)
        if not rows:
            return 0

        sent = 0
        async with httpx.AsyncClient(timeout=10) as client:
            for row in rows:
                text = format_message(
                    row["device_code"], row["device_label"], row["borrower_name"], row["due_date"]
                )
                try:
                    response = await client.post(webhook_url, json={"text": text})
                    response.raise_for_status()
                except httpx.HTTPError:
                    # 失敗した貸出は notified_at を立てず、翌日のバッチで再試行する
                    logger.exception("Slack通知に失敗しました (loan_id=%s)", row["id"])
                    continue
                await conn.execute(
                    "UPDATE public.loans SET notified_at = now() WHERE id = $1", row["id"]
                )
                sent += 1

        logger.info("返却リマインドを %d 件送信しました", sent)
        return sent
