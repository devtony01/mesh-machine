from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


def _to_camel(value: str) -> str:
    parts = value.split("_")
    return parts[0] + "".join(part.title() for part in parts[1:])


class ExportFormat(str, Enum):
    GLB = "glb"
    BPY = "bpy"
    FBX = "fbx"


class ModalStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class PuppeteerSettings(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    export_formats: List[ExportFormat] = Field(default_factory=lambda: [ExportFormat.GLB])


class UnirigSettings(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    export_formats: List[ExportFormat] = Field(default_factory=lambda: [ExportFormat.GLB])


class PuppeteerRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    mesh_uri: str
    mtl_uri: Optional[str] = None
    texture_uris: Optional[List[str]] = None
    rig_uri: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    settings: PuppeteerSettings = Field(default_factory=PuppeteerSettings)


class PuppeteerOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    rig_uri: Optional[str] = None
    skeleton_uri: Optional[str] = None
    skin_weights_uri: Optional[str] = None
    output_mime_type: Optional[str] = None

class PuppeteerResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: PuppeteerOutput


class PuppeteerResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[PuppeteerResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None


class UnirigRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    mesh_uri: str
    mtl_uri: Optional[str] = None
    texture_uris: Optional[List[str]] = None
    rig_uri: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    settings: UnirigSettings = Field(default_factory=UnirigSettings)


class UnirigOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    rig_uri: Optional[str] = None
    skeleton_uri: Optional[str] = None
    skin_weights_uri: Optional[str] = None
    output_mime_type: Optional[str] = None

class UnirigResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: UnirigOutput


class UnirigResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[UnirigResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
