from __future__ import annotations

from enum import Enum
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class MotionType(str, Enum):
    NONE = "none"
    VIDEO = "video"


class ExportFormat(str, Enum):
    GLB = "glb"
    BPY = "bpy"
    FBX = "fbx"


class AutoRigStatus(str, Enum):
    QUEUED = "queued"
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


class ConvertStatus(str, Enum):
    RUNNING = "running"
    COMPLETED = "completed"
    FAILED = "failed"


def _to_camel(value: str) -> str:
    parts = value.split("_")
    return parts[0] + "".join(part.title() for part in parts[1:])


class LossWeights(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    silhouette: float = 1.0
    reprojection_joint: float = 1.5
    reprojection_vert: float = 3.0
    optical_flow: float = 0.8
    depth: float = 0.8
    motion_smoothness: float = 0.2
    root_smoothness: float = 1.0
    coherence: float = 10.0


class OptimizerSettings(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    steps: int = 200
    learning_rate: float = 2e-3
    min_learning_rate: float = 1e-5
    warm_learning_rate: float = 1e-5
    warmup_steps: int = 20


class AnimationSettings(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    fps: int = 10
    img_size: int = 960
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


class AutoRigRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    mesh_uri: str
    mtl_uri: Optional[str] = None
    texture_uris: Optional[List[str]] = None
    rig_uri: Optional[str] = None
    motion_uri: Optional[str] = None
    motion_type: MotionType = MotionType.NONE
    settings: AnimationSettings = Field(default_factory=AnimationSettings)
    metadata: Dict[str, Any] = Field(default_factory=dict)


class AutoRigArtifacts(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    rigged_mesh_uri: str
    skeleton_uri: str
    skin_weights_uri: str
    motion_source_uri: Optional[str] = None
    animation_uri: Optional[str] = None
    exports: Dict[ExportFormat, str]
    export_mime_types: Dict[ExportFormat, str] = Field(default_factory=dict)


class AutoRigMetrics(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    durations_ms: Dict[str, int] = Field(default_factory=dict)
    loss_history: Optional[List[float]] = None
    inputs: Optional[Dict[str, str]] = None
    current_stage: Optional[str] = None
    progress: Optional[float] = None


class AutoRigResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: AutoRigStatus
    artifacts: Optional[AutoRigArtifacts] = None
    metrics: Optional[AutoRigMetrics] = None
    error: Optional[str] = None


class ConvertRequest(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    user_id: str
    project_id: Optional[str] = None
    source_uri: str
    source_format: ExportFormat
    target_format: ExportFormat


class ConvertResponse(BaseModel):
    model_config = ConfigDict(alias_generator=_to_camel, populate_by_name=True)
    job_id: str
    status: ConvertStatus
    source_uri: str
    source_format: ExportFormat
    target_format: ExportFormat
    source_mime_type: Optional[str] = None
    output_uri: Optional[str] = None
    output_mime_type: Optional[str] = None
    error: Optional[str] = None
