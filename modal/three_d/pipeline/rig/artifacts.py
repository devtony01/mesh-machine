from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass(frozen=True)
class RigRunnerArtifacts:
    # Internal runner outputs consumed by rig services before they build the
    # public Modal response schema.
    mesh_path: Path | None = None
    rig_path: Path | None = None
    skeleton_path: Path | None = None
    skin_weights_path: Path | None = None
    metadata: dict[str, Any] = field(default_factory=dict)
