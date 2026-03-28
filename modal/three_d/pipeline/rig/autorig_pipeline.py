from __future__ import annotations

from dataclasses import dataclass
import logging
from pathlib import Path
from time import perf_counter
from typing import Optional

from .schema import AutoRigRequest, AutoRigResponse, AutoRigArtifacts, AutoRigMetrics, ExportFormat, MotionType, AutoRigStatus
from .services.skeleton_service import SkeletonService
from .services.skinning_service import SkinningService
from .services.animation_service import AnimationService
from .puppeteer.runner import PuppeteerRunner
from ..common.file_upload import download_private_file, upload_private_file
from ..common.constants import JOB_STREAM, get_work_root
from ..common.streams_emitter import StreamConfig, publish_to_room


@dataclass(frozen=True)
class AutoRigPipeline:
    skeleton_service: SkeletonService
    skinning_service: SkinningService
    animation_service: AnimationService
    def _prepare_work_dir(self, job_id: str) -> Path:
        work_dir = get_work_root("autorig") / job_id
        if work_dir.exists():
            for item in work_dir.iterdir():
                if item.is_dir():
                    for child in item.rglob("*"):
                        if child.is_file():
                            child.unlink(missing_ok=True)
                else:
                    item.unlink(missing_ok=True)
        work_dir.mkdir(parents=True, exist_ok=True)
        return work_dir

    def run(
        self,
        request: AutoRigRequest,
    ) -> AutoRigResponse:
        logger = logging.getLogger("autorig.pipeline")
        logging.basicConfig(level=logging.INFO)
        metrics = AutoRigMetrics()
        stream_config = StreamConfig(
            stream_name=JOB_STREAM,
            consumer_group="autorig-gateway-group",
        )

        def emit_progress(stage: str, progress: float) -> None:
            metrics.current_stage = stage
            metrics.progress = progress
            publish_to_room(
                stream_config,
                room_id=f"user-{request.user_id}",
                event_name="job:updated",
                data=AutoRigResponse(
                    job_id=request.job_id,
                    status=AutoRigStatus.RUNNING,
                    metrics=metrics,
                ).model_dump(by_alias=True),
            )
        try:
            logger.info("autorig start job_id=%s", request.job_id)
            emit_progress("initializing", 5)
            work_dir = self._prepare_work_dir(request.job_id)
            logger.info("work_dir ready path=%s", work_dir)
            runner = PuppeteerRunner(work_dir, device="cuda:0")
            logger.info("ensure_weights start")
            runner.ensure_weights()
            logger.info("ensure_weights done")
            emit_progress("weights-ready", 15)

            logger.info("prepare_mesh start uri=%s", request.mesh_uri)
            mesh_path, rig_from_glb = runner.prepare_mesh(
                request.mesh_uri,
                request.job_id,
                mtl_uri=request.mtl_uri,
                texture_uris=request.texture_uris,
            )
            logger.info("prepare_mesh done mesh=%s rig_from_glb=%s", mesh_path, rig_from_glb)
            emit_progress("mesh-prepared", 30)

            rig_path: Optional[Path] = None
            if request.rig_uri:
                rig_path = work_dir / "inputs/rigs" / f"{request.job_id}.txt"
                download_private_file(request.rig_uri, str(rig_path))
            elif rig_from_glb is not None:
                rig_path = rig_from_glb

            t0 = perf_counter()
            logger.info("skeleton start")
            skeleton = self.skeleton_service.generate(runner, mesh_path, rig_path)
            metrics.durations_ms["skeleton"] = int((perf_counter() - t0) * 1000)
            logger.info("skeleton done ms=%s", metrics.durations_ms["skeleton"])
            emit_progress("skeleton-generated", 50)

            rig_dir = work_dir / "results/skeletons"
            rig_dir.mkdir(parents=True, exist_ok=True)
            rig_txt = rig_dir / f"{mesh_path.stem}.txt"
            rig_txt.write_text(skeleton.rig_path.read_text())

            t1 = perf_counter()
            logger.info("skinning start")
            skinning = self.skinning_service.compute_weights(runner, mesh_path.parent, rig_dir)
            metrics.durations_ms["skinning"] = int((perf_counter() - t1) * 1000)
            logger.info("skinning done ms=%s", metrics.durations_ms["skinning"])
            emit_progress("skinning-generated", 70)

            base_prefix = f"three-d/{request.user_id}/{request.job_id}/rig"
            animation_uri: Optional[str] = None
            motion_source_uri: Optional[str] = request.motion_uri
            animation_output_dir: Optional[Path] = None
            t2 = perf_counter()
            motion_source: Optional[str | Path] = request.motion_uri
            if request.motion_type == MotionType.VIDEO and not motion_source:
                if mesh_path.suffix.lower() != ".obj":
                    raise RuntimeError(f"Expected OBJ mesh for motion generation, got: {mesh_path}")
                emit_progress("motion-generating", 76)
                logger.info("motion generation start (local i2v)")
                generated_motion = runner.generate_motion_video(
                    mesh_obj=mesh_path,
                    job_id=request.job_id,
                    settings=request.settings,
                )
                motion_source_uri = upload_private_file(f"{base_prefix}/motion", str(generated_motion))
                logger.info("generated motion uploaded uri=%s", motion_source_uri)
                generated_motion.unlink(missing_ok=True)
                motion_source = motion_source_uri

            if request.motion_type == MotionType.VIDEO and motion_source:
                metrics.inputs = {
                    "mesh": str(mesh_path),
                    "rig": str(skinning.rig_path),
                    "motion_source": str(motion_source),
                }
                logger.info(
                    "animation start motion_source=%s mesh=%s rig=%s",
                    motion_source,
                    mesh_path,
                    skinning.rig_path,
                )
                animation = self.animation_service.optimize(
                    runner,
                    mesh_path,
                    skinning.rig_path,
                    motion_source,
                    request.settings,
                )
                metrics.durations_ms["animation"] = int((perf_counter() - t2) * 1000)
                logger.info("animation done ms=%s", metrics.durations_ms["animation"])
                emit_progress("animation-generated", 82)
                animation_output_dir = animation.output_dir
                animation_uri = upload_private_file(
                    f"{base_prefix}/animation",
                    str(Path(shutil.make_archive(str(animation.output_dir), "zip", root_dir=str(animation.output_dir)))),
                )
                logger.info("animation uploaded uri=%s", animation_uri)
            else:
                metrics.durations_ms["animation"] = 0
                emit_progress("animation-skipped", 82)

            rig_uri = upload_private_file(f"{base_prefix}/rig", str(skinning.rig_path))
            logger.info("rig uploaded uri=%s", rig_uri)

            skeleton_uri = upload_private_file(f"{base_prefix}/rig", str(skeleton.rig_path))
            logger.info("skeleton uploaded uri=%s", skeleton_uri)

            skin_weights_uri = rig_uri

            exports = {}
            should_export_glb = ExportFormat.GLB in request.settings.export_formats
            should_export_bpy = ExportFormat.BPY in request.settings.export_formats
            glb_path = work_dir / f"{request.job_id}.glb"
            bpy_path = work_dir / f"{request.job_id}.blend"
            local_exports: dict[ExportFormat, Path] = {}

            if should_export_glb:
                try:
                    logger.info("export glb start path=%s", glb_path)
                    runner.export_glb(
                        mesh_path,
                        skinning.rig_path,
                        glb_path,
                        animation_dir=animation_output_dir,
                        fps=request.settings.fps,
                    )
                    if glb_path.exists():
                        local_exports[ExportFormat.GLB] = glb_path
                    else:
                        logger.warning("export glb skipped, file missing: %s", glb_path)
                except Exception:
                    logger.exception("export glb failed")

            if should_export_bpy:
                try:
                    logger.info("export bpy start path=%s", bpy_path)
                    if glb_path.exists():
                        runner.convert_glb_to_bpy(glb_path, bpy_path)
                    else:
                        runner.export_bpy(
                            mesh_path,
                            skinning.rig_path,
                            bpy_path,
                            animation_dir=animation_output_dir,
                            fps=request.settings.fps,
                        )
                    if bpy_path.exists():
                        local_exports[ExportFormat.BPY] = bpy_path
                    else:
                        logger.warning("export bpy skipped, file missing: %s", bpy_path)
                except Exception:
                    logger.exception("export bpy failed")

            if should_export_glb and not glb_path.exists() and bpy_path.exists():
                try:
                    logger.info("fallback convert bpy->glb path=%s", glb_path)
                    runner.convert_bpy_to_glb(bpy_path, glb_path)
                    if glb_path.exists():
                        local_exports[ExportFormat.GLB] = glb_path
                except Exception:
                    logger.exception("fallback bpy->glb failed")

            if local_exports:
                uploaded = {
                    fmt: upload_private_file(f"{base_prefix}/exports", str(path))
                    for fmt, path in local_exports.items()
                    if path.exists()
                }
                exports.update(uploaded)
                if ExportFormat.GLB in uploaded:
                    logger.info("export glb done uri=%s", uploaded[ExportFormat.GLB])
                if ExportFormat.BPY in uploaded:
                    logger.info("export bpy done uri=%s", uploaded[ExportFormat.BPY])

            export_mime_types = {}
            if ExportFormat.GLB in exports:
                export_mime_types[ExportFormat.GLB] = "model/gltf-binary"
            if ExportFormat.BPY in exports:
                export_mime_types[ExportFormat.BPY] = "application/x-blender"

            artifacts = AutoRigArtifacts(
                rigged_mesh_uri=request.mesh_uri,
                skeleton_uri=skeleton_uri,
                skin_weights_uri=skin_weights_uri,
                motion_source_uri=motion_source_uri,
                animation_uri=animation_uri,
                exports=exports,
                export_mime_types=export_mime_types,
            )

            logger.info("autorig completed job_id=%s", request.job_id)
            return AutoRigResponse(
                job_id=request.job_id,
                status=AutoRigStatus.COMPLETED,
                artifacts=artifacts,
                metrics=metrics,
            )
        except Exception as exc:
            logger.exception("autorig failed job_id=%s", request.job_id)
            metrics.current_stage = "failed"
            return AutoRigResponse(
                job_id=request.job_id,
                status=AutoRigStatus.FAILED,
                error=str(exc),
                metrics=metrics,
            )


AUTORIG_PIPELINE = AutoRigPipeline(
    skeleton_service=SkeletonService(),
    skinning_service=SkinningService(),
    animation_service=AnimationService(),
)
