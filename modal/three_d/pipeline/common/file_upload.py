from __future__ import annotations

from uuid import uuid4
from pathlib import Path

from . import cloud_storage


def build_file_name(prefix: str, file_path: str) -> str:
    original_name = Path(file_path).name or "file"
    return f"{prefix}/{uuid4()}-{original_name}"


def upload_private_file(prefix: str, file_path: str) -> str:
    file_name = build_file_name(prefix, file_path)
    result = cloud_storage.upload(file_name, file_path)
    location = result.get("location")
    if not location:
        raise RuntimeError("An error occurred while uploading a file")
    return location


def upload_public_file(prefix: str, file_path: str) -> str:
    file_name = build_file_name(prefix, file_path)
    result = cloud_storage.upload_public(file_name, file_path)
    location = result.get("location")
    if not location:
        raise RuntimeError("An error occurred while uploading a file")
    return location


def download_private_file(file_url: str, dest_path: str) -> str:
    key = cloud_storage.get_file_key(file_url)
    if not key:
        raise RuntimeError("Invalid storage url")

    response = cloud_storage.get_object(key)
    body = response.get("Body")
    if body is None:
        raise RuntimeError("Storage object missing body")
    path = Path(dest_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "wb") as handle:
        handle.write(body.read())
    return str(path)
