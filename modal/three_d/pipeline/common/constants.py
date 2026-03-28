from __future__ import annotations

from pathlib import Path

JOB_STREAM = "jobs-updates"

CODE_DIR = Path("/root/three_d")
PUPPETEER_ROOT = Path("/root/puppeteer")
HUNYUAN3D_ROOT = Path("/root/Hunyuan3D-2")
SAM3D_BODY_ROOT = Path("/root/sam-3d-body")
SAM3D_OBJECTS_ROOT = Path("/root/sam-3d-objects")
WAN22_ROOT = Path("/root/Wan2.2")

CACHE_ROOT = Path("/root/.cache_volume")

HF_HOME = CACHE_ROOT / "huggingface"
HUGGINGFACE_HUB_CACHE = HF_HOME / "hub"
TRANSFORMERS_CACHE = HF_HOME / "transformers"

HUNYUAN3D_CACHE_DIR = CACHE_ROOT / "hunyuan3d"
HUNYUAN3D_TEXGEN_CACHE_SENTINEL = HUNYUAN3D_CACHE_DIR / ".texgen_extensions_built"

SAM3D_BODY_CACHE_DIR = CACHE_ROOT / "sam-3d-body"
SAM3D_OBJECTS_CACHE_DIR = CACHE_ROOT / "sam-3d-objects" / "hf"

HUNYUAN3D_ENABLE_TEXTURE = True

SAM3D_BODY_HF_REPO = "facebook/sam-3d-body-dinov3"
SAM3D_BODY_DETECTOR = "sam3"
SAM3D_BODY_SEGMENTOR = "sam3"
SAM3D_BODY_FOV = "moge2"
SAM3D_DETECTOR_PATH = ""
SAM3D_SEGMENTOR_PATH = ""
SAM3D_FOV_PATH = ""
SAM3D_BODY_USE_MASK = True
SAM3D_BODY_BBOX_THRESHOLD = 0.8

SAM3D_OBJECTS_HF_REPO = "facebook/sam-3d-objects"
SAM3D_OBJECTS_HF_CONFIG = "checkpoints/hf/pipeline.yaml"
SAM3D_OBJECTS_HF_FILES = ""

YOLO_CACHE_DIR = Path("/root/ultralytics")
YOLO_CONFIG_DIR = YOLO_CACHE_DIR
YOLO_SETTINGS_DIR = YOLO_CACHE_DIR
YOLO_MODEL_PATH = YOLO_CACHE_DIR / "yolo11n.pt"

PYOPENGL_PLATFORM = "egl"
EGL_PLATFORM = "surfaceless"
SDL_VIDEODRIVER = "dummy"
QT_QPA_PLATFORM = "offscreen"
LIBGL_ALWAYS_SOFTWARE = "1"
MESA_LOADER_DRIVER_OVERRIDE = "llvmpipe"

WAN22_I2V_CKPT_DIR = CACHE_ROOT / "wan2.2" / "Wan2.2-I2V-A14B"



def get_work_root(pipeline: str) -> Path:
    root = Path("/tmp") / pipeline
    root.mkdir(parents=True, exist_ok=True)
    return root
