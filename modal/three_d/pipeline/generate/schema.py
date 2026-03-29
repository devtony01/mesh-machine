from __future__ import annotations

from enum import Enum
from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


def _to_camel(value: str) -> str:
    parts = value.split("_")
    return parts[0] + "".join(part.title() for part in parts[1:])


class GeneratePipeline(str, Enum):
    HUNYUAN3D = "hunyuan3d"
    SAM_3D_BODY = "sam3d-body"
    SAM_3D_OBJECTS = "sam3d-objects"
    SAM_3D_SCENE_ALIGN = "sam3d-scene-align"


class ModalStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class Hunyuan3DRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    prompt: Optional[str] = None
    image_uri: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_input(self) -> "Hunyuan3DRequest":
        if not (self.prompt or self.image_uri):
            raise ValueError("Provide either a prompt or an imageUri.")
        return self


class Hunyuan3DOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    texture_uris: list[str] = Field(default_factory=list)
    preview_image_uri: Optional[str] = None
    output_mime_type: Optional[str] = None


class Hunyuan3DResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: Hunyuan3DOutput


class Hunyuan3DResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[Hunyuan3DResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


class Sam3DBodyRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    image_uri: str
    metadata: Dict[str, Any] = Field(default_factory=dict)


class Sam3DBodyOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    preview_image_uri: Optional[str] = None
    output_mime_type: Optional[str] = None


class Sam3DBodyResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: Sam3DBodyOutput


class Sam3DBodyResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[Sam3DBodyResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


class Sam3DObjectsRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    image_uri: str
    prompt: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class Sam3DObjectsOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    preview_image_uri: Optional[str] = None
    output_mime_type: Optional[str] = None


class Sam3DObjectsResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: Sam3DObjectsOutput


class Sam3DObjectsResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[Sam3DObjectsResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


class Sam3DSceneAlignRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    image_uri: Optional[str] = None
    mesh_uri: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)

    @model_validator(mode="after")
    def validate_input(self) -> "Sam3DSceneAlignRequest":
        if not (self.image_uri or self.mesh_uri):
            raise ValueError("Provide at least an imageUri or meshUri.")
        return self


class Sam3DSceneAlignOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    aligned_scene_uri: Optional[str] = None
    aligned_object_uris: list[str] = Field(default_factory=list)
    output_mime_type: Optional[str] = None


class Sam3DSceneAlignResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: Sam3DSceneAlignOutput


class Sam3DSceneAlignResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[Sam3DSceneAlignResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
