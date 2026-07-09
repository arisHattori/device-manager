import json
from contextlib import asynccontextmanager
from typing import AsyncIterator

import asyncpg

from app.core.config import get_settings

_pool: asyncpg.Pool | None = None


async def init_pool() -> None:
    global _pool
    if _pool is None:
        _pool = await asyncpg.create_pool(get_settings().database_url, min_size=1, max_size=10)


async def close_pool() -> None:
    global _pool
    if _pool is not None:
        await _pool.close()
        _pool = None


def get_pool() -> asyncpg.Pool:
    if _pool is None:
        raise RuntimeError("DB pool is not initialized")
    return _pool


@asynccontextmanager
async def rls_connection(jwt_claims: dict) -> AsyncIterator[asyncpg.Connection]:
    """Postgres の RLS (auth.uid()) が機能するよう、Supabase と同じ方法で
    request.jwt.claims / role を接続スコープに設定してから接続を貸し出す。

    これにより認可の実体は常に DB 側の RLS ポリシーであり、API層のroleチェックは
    早期403のための補助レイヤーという多層防御構成になる。
    """
    pool = get_pool()
    async with pool.acquire() as conn:
        async with conn.transaction():
            await conn.execute("SET LOCAL ROLE authenticated")
            await conn.execute(
                "SELECT set_config('request.jwt.claims', $1, true)", json.dumps(jwt_claims)
            )
            yield conn


async def fetch_current_profile(user_id: str, jwt_claims: dict) -> dict | None:
    async with rls_connection(jwt_claims) as conn:
        row = await conn.fetchrow(
            "SELECT id, email, name, role, group_id FROM public.users WHERE id = $1", user_id
        )
        return dict(row) if row else None
