from __future__ import annotations

import os
from pathlib import Path

from pydantic import BaseModel, ConfigDict, ValidationError


class PipelineConfig(BaseModel):
    model_config = ConfigDict(frozen=True)
    app_env: str = "development"
    is_dev: bool = False
    storage_bucket: str = "autorig-pipeline"
    storage_endpoint: str = "https://kciraaurzkwtakofhflj.storage.supabase.co/storage/v1/s3"
    storage_public_endpoint: str | None = None
    redis_uri: str | None = None
    redis_errors_policy: str = "log"


def _validate_config(process_env: dict[str, str | Path | None]) -> PipelineConfig:
    try:
        return PipelineConfig.model_validate(process_env)
    except ValidationError as exc:
        print("Invalid pipeline config:", exc)
        raise


def _load_config() -> PipelineConfig:
    app_env = os.getenv("APP_ENV", "development")
    process_env: dict[str, str | None | bool] = {
        "app_env": app_env,
        "is_dev": app_env == "development",
        "storage_bucket": os.getenv("CLOUD_STORAGE_BUCKET", "autorig-pipeline"),
        "storage_endpoint": os.getenv(
            "CLOUD_STORAGE_ENDPOINT",
            "https://kciraaurzkwtakofhflj.storage.supabase.co/storage/v1/s3",
        ),
        "storage_public_endpoint": os.getenv("CLOUD_STORAGE_PUBLIC_ENDPOINT"),
        "redis_uri": os.getenv("REDIS_URI"),
        "redis_errors_policy": os.getenv("REDIS_ERRORS_POLICY", "log"),
    }
    return _validate_config(process_env)


config = _load_config()
