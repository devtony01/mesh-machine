from __future__ import annotations

import logging

import redis

from .config import config

logger = logging.getLogger("redis")


def redis_error_handler(error: Exception) -> None:
    message = f"[Redis] {error}"
    if config.redis_errors_policy == "throw":
        raise RuntimeError(message)
    logger.error(message)


_client: redis.Redis | None = None


def get_client() -> redis.Redis:
    global _client
    if _client is None:
        if not config.redis_uri:
            raise RuntimeError("REDIS_URI is not configured.")
        _client = redis.Redis.from_url(
            config.redis_uri,
            decode_responses=True,
            socket_connect_timeout=5,
            socket_timeout=5,
            retry_on_timeout=True,
        )
    return _client
