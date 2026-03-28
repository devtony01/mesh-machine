from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict

from ..puppeteer.runner import PuppeteerRunner


@dataclass(frozen=True)
class SkinningResult:
    rig_path: Path
    skin_npy_path: Path | None
    metadata: Dict[str, Any]


class SkinningService:
    def __init__(self):
        pass

    def compute_weights(self, runner: PuppeteerRunner, mesh_dir: Path, rig_dir: Path) -> SkinningResult:
        outputs = runner.run_skinning(mesh_dir, rig_dir)
        return SkinningResult(
            rig_path=outputs.rig_txt,
            skin_npy_path=outputs.skin_npy,
            metadata={"source": "puppeteer"},
        )
