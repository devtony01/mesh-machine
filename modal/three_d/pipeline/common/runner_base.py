from __future__ import annotations

import logging
import os
from pathlib import Path
import shlex
import subprocess
from typing import Optional


from .constants import (
    EGL_PLATFORM,
    HF_HOME,
    HUGGINGFACE_HUB_CACHE,
    PYOPENGL_PLATFORM,
    TRANSFORMERS_CACHE,
    YOLO_CONFIG_DIR,
    YOLO_SETTINGS_DIR,
)


class RepoRunnerBase:
    def __init__(
        self,
        repo_root: Path,
        work_root: Path | None = None,
        logger_name: str | None = None,
    ):
        self.repo_root = repo_root
        self.work_root = work_root or Path(os.getenv("THREE_D_WORK_ROOT", "/tmp/three_d"))
        self.env = os.environ.copy()
        self.env.setdefault("PYOPENGL_PLATFORM", PYOPENGL_PLATFORM)
        self.env.setdefault("EGL_PLATFORM", EGL_PLATFORM)
        self.env.setdefault("HF_HOME", str(HF_HOME))
        self.env.setdefault("HUGGINGFACE_HUB_CACHE", str(HUGGINGFACE_HUB_CACHE))
        self.env.setdefault("TRANSFORMERS_CACHE", str(TRANSFORMERS_CACHE))
        self.env.setdefault("YOLO_CONFIG_DIR", str(YOLO_CONFIG_DIR))
        self.env.setdefault("ULTRALYTICS_SETTINGS_DIR", str(YOLO_SETTINGS_DIR))
        self.logger = logging.getLogger(logger_name or f"runner.{self.__class__.__name__.lower()}")
        logging.basicConfig(level=logging.INFO)
    def ensure_repo(self) -> None:
        if not self.repo_root.exists():
            raise RuntimeError(f"Repository is not available at {self.repo_root}")

    def _ensure_dir(self, path: Path) -> None:
        path.mkdir(parents=True, exist_ok=True)

    def prepare_job_dir(self, job_id: str, pipeline_name: str) -> Path:
        job_dir = self.work_root / job_id / pipeline_name
        self._ensure_dir(job_dir)
        self._ensure_dir(job_dir / "inputs")
        self._ensure_dir(job_dir / "outputs")
        return job_dir

    def _run(self, cmd: list[str], cwd: Path, env: Optional[dict[str, str]] = None) -> None:
        run_env = env or self.env
        self.logger.info("run cmd=%s cwd=%s", " ".join(cmd), cwd)
        subprocess.run(cmd, cwd=str(cwd), env=run_env, check=True)

    def _run_capture(
        self,
        cmd: list[str],
        cwd: Path,
        env: Optional[dict[str, str]] = None,
    ) -> subprocess.CompletedProcess:
        run_env = env or self.env
        self.logger.info("run cmd=%s cwd=%s", " ".join(cmd), cwd)
        result = subprocess.run(
            cmd,
            cwd=str(cwd),
            env=run_env,
            check=False,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            if result.stdout:
                self.logger.error("stdout (exit=%s):\n%s", result.returncode, result.stdout)
            if result.stderr:
                self.logger.error("stderr (exit=%s):\n%s", result.returncode, result.stderr)
            raise subprocess.CalledProcessError(
                result.returncode,
                cmd,
                output=result.stdout,
                stderr=result.stderr,
            )
        return result

    def run_command(
        self,
        command: list[str] | str,
        cwd: Optional[Path] = None,
        extra_env: Optional[dict[str, str]] = None,
    ) -> subprocess.CompletedProcess:
        cmd = shlex.split(command) if isinstance(command, str) else command
        env = self.env.copy()
        if extra_env:
            env.update(extra_env)
        run_cwd = cwd or self.repo_root
        return self._run_capture(cmd, run_cwd, env=env)
