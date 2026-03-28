from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from typing import Any, Callable
from urllib.parse import unquote, urlparse

import boto3
from botocore.config import Config as BotoConfig
from tenacity import retry, stop_after_attempt, wait_exponential

from .config import config


def get_file_key(url: str | None) -> str:
    if not url:
        return ""
    decoded = unquote(url)
    parsed = urlparse(decoded)
    return parsed.path.lstrip("/")


def _build_client():
    endpoint = os.getenv("CLOUD_STORAGE_ENDPOINT") or os.getenv("AWS_ENDPOINT_URL") or config.storage_endpoint
    region = os.getenv("CLOUD_STORAGE_REGION") or os.getenv("AWS_REGION") or "us-east-1"
    access_key = os.getenv("CLOUD_STORAGE_ACCESS_KEY_ID") or os.getenv("AWS_ACCESS_KEY_ID")
    secret_key = os.getenv("CLOUD_STORAGE_SECRET_ACCESS_KEY") or os.getenv("AWS_SECRET_ACCESS_KEY")
    session = boto3.session.Session()
    return session.client(
        "s3",
        endpoint_url=endpoint,
        region_name=region,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        config=BotoConfig(retries={"max_attempts": 3, "mode": "standard"}),
    )


_client = _build_client()
_bucket = os.getenv("CLOUD_STORAGE_BUCKET") or os.getenv("CLOUD_BUCKET_NAME") or config.storage_bucket
_public_prefix = os.getenv("CLOUD_STORAGE_PUBLIC_ENDPOINT") or config.storage_public_endpoint or ""


def _guess_content_type(path: Path, content_type: str | None) -> str | None:
    if content_type:
        return content_type
    guessed, _ = mimetypes.guess_type(str(path))
    return guessed


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=0.5, min=0.5, max=4), reraise=True)
def _with_retry(label: str, action: Callable[[], Any]) -> Any:
    return action()


def _build_location(key: str) -> str:
    if _public_prefix:
        return f"{_public_prefix.rstrip('/')}/{key}"
    return f"s3://{_bucket}/{key}"


def upload(file_name: str, file_path: str, *, content_type: str | None = None) -> dict:
    path = Path(file_path)
    extra_args: dict[str, str] = {"ACL": "private"}
    mime_type = _guess_content_type(path, content_type)
    if mime_type:
        extra_args["ContentType"] = mime_type

    def _action():
        _client.upload_file(str(path), _bucket, file_name, ExtraArgs=extra_args)
        return {"bucket": _bucket, "key": file_name, "location": _build_location(file_name)}

    return _with_retry(f"upload:{file_name}", _action)


def upload_public(file_name: str, file_path: str, *, content_type: str | None = None) -> dict:
    path = Path(file_path)
    extra_args: dict[str, str] = {"ACL": "public-read"}
    mime_type = _guess_content_type(path, content_type)
    if mime_type:
        extra_args["ContentType"] = mime_type

    def _action():
        _client.upload_file(str(path), _bucket, file_name, ExtraArgs=extra_args)
        return {"bucket": _bucket, "key": file_name, "location": _build_location(file_name)}

    return _with_retry(f"uploadPublic:{file_name}", _action)


def get_signed_download_url(file_name: str, *, expires_in: int = 1800) -> str:
    def _action():
        return _client.generate_presigned_url(
            "get_object",
            Params={"Bucket": _bucket, "Key": file_name},
            ExpiresIn=expires_in,
        )

    return _with_retry(f"getSignedUrl:{file_name}", _action)


def get_object(file_name: str) -> dict:
    def _action():
        return _client.get_object(Bucket=_bucket, Key=file_name)

    return _with_retry(f"getObject:{file_name}", _action)




def copy_object(file_path: str, copy_file_path: str) -> dict:
    def _action():
        return _client.copy_object(
            Bucket=_bucket,
            CopySource={"Bucket": _bucket, "Key": copy_file_path},
            Key=file_path,
        )

    return _with_retry(f"copyObject:{file_path}", _action)


def delete_object(file_name: str) -> dict:
    def _action():
        return _client.delete_object(Bucket=_bucket, Key=file_name)

    return _with_retry(f"deleteObject:{file_name}", _action)


def delete_objects(file_names: list[str]) -> dict:
    def _action():
        return _client.delete_objects(
            Bucket=_bucket,
            Delete={"Objects": [{"Key": name} for name in file_names]},
        )

    return _with_retry(f"deleteObjects:{len(file_names)}", _action)
