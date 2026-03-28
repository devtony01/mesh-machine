from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Optional

from ..puppeteer.runner import PuppeteerRunner


@dataclass(frozen=True)
class SkeletonResult:
    rig_path: Path
    skeleton_obj_path: Optional[Path]
    metadata: Dict[str, Any]


class SkeletonService:
    def __init__(self):
        pass

    def generate(self, runner: PuppeteerRunner, mesh_path: Path, rig_path: Optional[Path]) -> SkeletonResult:
        if rig_path is not None and rig_path.exists():
            return SkeletonResult(rig_path=rig_path, skeleton_obj_path=None, metadata={"source": "provided"})

        outputs = runner.run_skeleton(mesh_path)
        return SkeletonResult(
            rig_path=outputs.rig_txt,
            skeleton_obj_path=outputs.skeleton_obj,
            metadata={"source": "puppeteer"},
        )
