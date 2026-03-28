from __future__ import annotations

import json
import logging
import uuid
from dataclasses import dataclass
from typing import Any

from .redis_client import get_client, redis_error_handler

logger = logging.getLogger("streams_emitter")


@dataclass(frozen=True)
class StreamConfig:
    stream_name: str
    consumer_group: str = "autorig-gateway-group"
    max_length: int = 10000
    message_ttl: int = 86400


def _parse_event_name(event_name: str) -> tuple[str, str]:
    parts = event_name.split(":")
    resource = parts[0] if parts else "event"
    action = parts[1] if len(parts) > 1 else "updated"
    return resource, action


def _to_stream_fields(message: dict[str, Any]) -> dict[str, str]:
    return {
        "id": message["id"],
        "type": message["type"],
        "resource": json.dumps(message["resource"]),
        "payload": json.dumps(message["payload"]),
        "timestamp": str(message["timestamp"]),
        "from": json.dumps(message["from"]),
        "to": json.dumps(message["to"]),
    }


def publish(
    config: StreamConfig,
    *,
    target_type: str,
    target_id: str,
    event_name: str,
    data: Any,
) -> None:
    try:
        client = get_client()
    except Exception as exc:
        redis_error_handler(exc)
        return

    message_id = str(uuid.uuid4())
    resource, action = _parse_event_name(event_name)
    payload = {"eventName": event_name, "data": data}

    message = {
        "id": message_id,
        "type": f"{resource}:{action}",
        "resource": {"type": resource, "id": message_id},
        "payload": payload,
        "timestamp": int(__import__("time").time() * 1000),
        "from": {"type": resource, "id": message_id},
        "to": {"type": target_type, "id": target_id},
    }

    fields = _to_stream_fields(message)

    try:
        client.xadd(
            config.stream_name,
            fields,
            maxlen=config.max_length,
            approximate=True,
        )
        logger.debug("[Streams] published %s to %s:%s", event_name, target_type, target_id)
    except Exception as exc:
        redis_error_handler(exc)


def publish_to_room(
    config: StreamConfig,
    *,
    room_id: str,
    event_name: str,
    data: Any,
) -> None:
    publish(config, target_type="room", target_id=room_id, event_name=event_name, data=data)
