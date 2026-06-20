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


class LossWeights(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    silhouette: float = 1.0
    reprojection_joint: float = 1.5
    reprojection_vert: float = 1.5
    optical_flow: float = 0.2
    depth: float = 0.2
    motion_smoothness: float = 0.2


class OptimizerSettings(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    steps: int = 25
    learning_rate: float = 1e-2
    warmup_steps: int = 50


class PuppeteerAnimationSettings(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    fps: int = 8
    img_size: int = 512
    frame_count: Optional[int] = None
    main_renderer: str = "front"
    additional_renderers: List[str] = Field(default_factory=lambda: ["back", "right", "left"])
    i2v_prompt: Optional[str] = None
    i2v_negative_prompt: Optional[str] = None
    i2v_num_frames: int = 49
    i2v_num_inference_steps: int = 30
    i2v_guidance_scale: float = 1.0
    i2v_height: int = 544
    i2v_width: int = 960
    i2v_fps: int = 10
    gauss_filter: bool = False
    loss_weights: LossWeights = Field(default_factory=LossWeights)
    optimizer: OptimizerSettings = Field(default_factory=OptimizerSettings)
    export_formats: List[ExportFormat] = Field(default_factory=lambda: [ExportFormat.GLB])


class PuppeteerAnimationRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    mesh_uri: str
    rig_uri: str
    mtl_uri: Optional[str] = None
    texture_uris: Optional[List[str]] = None
    motion_video_uri: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    settings: PuppeteerAnimationSettings = Field(default_factory=PuppeteerAnimationSettings)


class PuppeteerAnimationOutput(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    mesh_uri: Optional[str] = None
    animation_uri: Optional[str] = None
    motion_video_uri: Optional[str] = None
    output_mime_type: Optional[str] = None


class PuppeteerAnimationResult(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    output: PuppeteerAnimationOutput


class PuppeteerAnimationResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ModalStatus
    result: Optional[PuppeteerAnimationResult] = None
    metrics: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
