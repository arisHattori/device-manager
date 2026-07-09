from typing import AsyncIterator

import asyncpg
from fastapi import Depends

from app.core.db import rls_connection
from app.core.security import CurrentUser, get_current_user


async def get_db_conn(
    user: CurrentUser = Depends(get_current_user),
) -> AsyncIterator[asyncpg.Connection]:
    """認証済みユーザーの JWT クレームを反映した RLS スコープ付きDB接続。
    ルーター内のすべてのクエリはこの接続経由で実行し、認可はRLSに委ねる。
    """
    async with rls_connection(user.jwt_claims) as conn:
        yield conn
