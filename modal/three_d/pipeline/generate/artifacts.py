from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class RunnerArtifacts:
    mesh_path: Path | None = None
    preview_image_path: Path | None = None
    texture_paths: list[Path] = field(default_factory=list)
    object_paths: list[Path] = field(default_factory=list)
    scene_path: Path | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
