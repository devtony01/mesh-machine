from __future__ import annotations

from enum import Enum
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field


def _to_camel(value: str) -> str:
    parts = value.split("_")
    return parts[0] + "".join(part.title() for part in parts[1:])


class ThreeDMode(str, Enum):
    IMAGE_TO_3D = "image-to-3d"
    TEXT_TO_3D = "text-to-3d"
    SCENE_ALIGN = "scene-align"


class ThreeDPipeline(str, Enum):
    HUNYUAN3D = "hunyuan3d"
    SAM_3D_BODY = "sam3d-body"
    SAM_3D_OBJECTS = "sam3d-objects"
    SAM_3D_SCENE_ALIGN = "sam3d-scene-align"


class ThreeDStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class ThreeDRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    mode: ThreeDMode
    pipeline: ThreeDPipeline
    prompt: Optional[str] = None
    image_uri: Optional[str] = None
    mesh_uri: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class ThreeDResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ThreeDStatus
    mode: ThreeDMode
    pipeline: ThreeDPipeline
    output: Optional[Dict[str, Any]] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


class ExportedArtifacts(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    preview_image_uri: Optional[str] = None
    texture_uris: list[str] = Field(default_factory=list)
    object_uris: list[str] = Field(default_factory=list)
    scene_uri: Optional[str] = None
