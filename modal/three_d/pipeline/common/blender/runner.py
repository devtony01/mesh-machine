from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

from ..constants import (
    LIBGL_ALWAYS_SOFTWARE,
    MESA_LOADER_DRIVER_OVERRIDE,
    QT_QPA_PLATFORM,
    SDL_VIDEODRIVER,
)


def run_blender_script(script_path: Path, script_args: list[str], *, cwd: Path, env: dict[str, str]) -> None:
    run_env = env.copy()
    run_env.pop("PYTHONPATH", None)
    run_env.pop("PYTHONHOME", None)
    run_env["PYTHONNOUSERSITE"] = "1"
    run_env.setdefault("XDG_RUNTIME_DIR", "/tmp")
    run_env.setdefault("WAYLAND_DISPLAY", "")
    run_env.setdefault("DISPLAY", "")
    run_env.setdefault("GDK_BACKEND", "none")
    run_env.setdefault("SDL_VIDEODRIVER", SDL_VIDEODRIVER)
    run_env.setdefault("QT_QPA_PLATFORM", QT_QPA_PLATFORM)
    run_env.setdefault("LIBGL_ALWAYS_SOFTWARE", LIBGL_ALWAYS_SOFTWARE)
    run_env.setdefault("MESA_LOADER_DRIVER_OVERRIDE", MESA_LOADER_DRIVER_OVERRIDE)
    draco_lib = Path("/opt/blender_draco/libextern_draco.so")
    if draco_lib.exists():
        run_env.setdefault("BLENDER_EXTERN_DRACO_LIBRARY_PATH", str(draco_lib))
    else:
        run_env.setdefault("BLENDER_EXTERN_DRACO_LIBRARY_PATH", "/opt/blender_draco")

    cmd = [sys.executable, str(script_path), *script_args]
    subprocess.run(cmd, cwd=str(cwd), env=run_env, check=True)
