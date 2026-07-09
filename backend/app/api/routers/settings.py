import json

import asyncpg
from fastapi import APIRouter, Depends

from app.api.deps import get_db_conn
from app.core.security import CurrentUser, require_admin
from app.models.schemas import SETTINGS_LABELS_JA, SettingOut, SettingsUpdate

router = APIRouter(prefix="/settings", tags=["settings"])


def _decode(value) -> bool | int | str:
    decoded = json.loads(value) if isinstance(value, str) else value
    return decoded


@router.get("", response_model=list[SettingOut])
async def get_settings_(
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    rows = await conn.fetch("SELECT key, value, description FROM public.settings ORDER BY key")
    return [
        SettingOut(
            key=r["key"],
            value=_decode(r["value"]),
            description=r["description"],
            label_ja=SETTINGS_LABELS_JA.get(r["key"], r["key"]),
        )
        for r in rows
    ]


@router.put("", response_model=list[SettingOut])
async def update_settings(
    body: SettingsUpdate,
    _: CurrentUser = Depends(require_admin),
    conn: asyncpg.Connection = Depends(get_db_conn),
):
    fields = body.model_dump(exclude_unset=True)
    for key, value in fields.items():
        await conn.execute(
            "UPDATE public.settings SET value = $1 WHERE key = $2", json.dumps(value), key
        )
    rows = await conn.fetch("SELECT key, value, description FROM public.settings ORDER BY key")
    return [
        SettingOut(
            key=r["key"],
            value=_decode(r["value"]),
            description=r["description"],
            label_ja=SETTINGS_LABELS_JA.get(r["key"], r["key"]),
        )
        for r in rows
    ]
