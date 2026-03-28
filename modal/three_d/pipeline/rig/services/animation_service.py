from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

from ..schema import AnimationSettings
from ..puppeteer.runner import PuppeteerRunner


@dataclass(frozen=True)
class AnimationResult:
    output_dir: Path
    loss_history: Optional[List[float]]
    metadata: Dict[str, Any]


class AnimationService:
    def __init__(self):
        pass

    def optimize(
        self,
        runner: PuppeteerRunner,
        mesh_obj: Path,
        rig_txt: Path,
        motion_source: str | Path,
        settings: AnimationSettings,
    ) -> AnimationResult:
        outputs = runner.run_animation(mesh_obj, rig_txt, motion_source, settings)
        return AnimationResult(output_dir=outputs.output_dir, loss_history=None, metadata={"source": "puppeteer"})
