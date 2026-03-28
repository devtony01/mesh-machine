from __future__ import annotations

from io import BytesIO
import os
from pathlib import Path
import tempfile

import numpy as np
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from .schema import ThreeDPipeline, ThreeDRequest
from ..common.constants import CODE_DIR, YOLO_CACHE_DIR, YOLO_CONFIG_DIR, YOLO_MODEL_PATH, YOLO_SETTINGS_DIR
from ..common.file_upload import download_private_file

os.environ.setdefault("YOLO_CONFIG_DIR", str(YOLO_CONFIG_DIR))
os.environ.setdefault("ULTRALYTICS_SETTINGS_DIR", str(YOLO_SETTINGS_DIR))

try:
    import cv2
except Exception:  # pragma: no cover
    cv2 = None

try:
    from ultralytics import YOLO
except Exception:  # pragma: no cover
    YOLO = None


_yolo_model = None

_http_session = None

HUMAN_HINTS = ("human", "person", "man", "woman", "boy", "girl", "body", "portrait")
SYNTHETIC_HINTS = ("anime", "cartoon", "illustration", "logo", "icon", "drawing", "sketch")
OBJECT_HINTS = ("object", "product", "item", "furniture", "tool", "device")


def _load_model():
    global _yolo_model
    if YOLO is None:
        return None

    if _yolo_model is None:
        cache_root = YOLO_CACHE_DIR
        cache_root.mkdir(parents=True, exist_ok=True)
        model_path = YOLO_MODEL_PATH

        if not model_path.exists() and model_path.name == "yolo11n.pt":
            weights_url = os.getenv(
                "VISION_MODEL_URL",
                "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt",
            )
            response = _get_http_session().get(weights_url, timeout=120)
            response.raise_for_status()
            model_path.write_bytes(response.content)

        os.environ.setdefault("YOLO_CONFIG_DIR", str(YOLO_CONFIG_DIR))
        os.environ.setdefault("ULTRALYTICS_SETTINGS_DIR", str(YOLO_SETTINGS_DIR))
        _yolo_model = YOLO(str(model_path))

    return _yolo_model


def _classify_with_yolo(request: ThreeDRequest) -> dict[str, bool] | None:
    if not request.image_uri or cv2 is None:
        return None

    model = _load_model()
    if model is None:
        return None

    image_path = _download_image(request.image_uri)
    image_bytes = image_path.read_bytes()
    image_data = np.asarray(bytearray(BytesIO(image_bytes).read()), dtype=np.uint8)
    image = cv2.imdecode(image_data, cv2.IMREAD_COLOR)
    if image is None:
        return None

    results = model.predict(image, verbose=False)
    if not results:
        return {
            "is_human": False,
            "is_real_object": False,
        }

    boxes = results[0].boxes
    if boxes is None or boxes.cls is None:
        return {
            "is_human": False,
            "is_real_object": False,
        }

    class_ids = [int(cls_id) for cls_id in boxes.cls.tolist()]
    is_human = any(cls_id == 0 for cls_id in class_ids)
    is_real_object = any(cls_id != 0 for cls_id in class_ids)
    return {
        "is_human": is_human,
        "is_real_object": is_real_object,
    }


def _classify_with_heuristics(request: ThreeDRequest) -> dict[str, bool]:
    source = f"{request.image_uri or ''} {request.prompt or ''}".lower()
    is_human = any(token in source for token in HUMAN_HINTS)
    is_synthetic = any(token in source for token in SYNTHETIC_HINTS)
    is_real_object = (any(token in source for token in OBJECT_HINTS) or bool(request.image_uri)) and not is_synthetic
    return {
        "is_human": is_human,
        "is_real_object": is_real_object,
    }


def _download_image(uri: str) -> Path:
    tmp_dir = Path(tempfile.gettempdir()) / "sam3d-detect"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    filename = Path(uri).name or "input.png"
    dest = tmp_dir / filename

    download_private_file(uri, str(dest))
    return dest


def _get_http_session() -> requests.Session:
    global _http_session
    if _http_session is None:
        retry = Retry(
            total=3,
            connect=3,
            read=3,
            backoff_factor=0.5,
            status_forcelist=(429, 500, 502, 503, 504),
            allowed_methods=("GET", "HEAD"),
            raise_on_status=False,
        )
        adapter = HTTPAdapter(max_retries=retry)
        session = requests.Session()
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        _http_session = session
    return _http_session


def classify_source(request: ThreeDRequest, *, require_yolo: bool = False) -> dict[str, bool]:
    try:
        yolo_result = _classify_with_yolo(request)
        if yolo_result is not None:
            return yolo_result
    except Exception:  # pragma: no cover
        yolo_result = None

    if require_yolo:
        raise RuntimeError("YOLO detector unavailable for strict classification.")

    return _classify_with_heuristics(request)


def validate_requested_pipeline(pipeline: ThreeDPipeline, detection: dict[str, bool]) -> None:
    if pipeline == ThreeDPipeline.SAM_3D_BODY and not detection["is_human"]:
        raise ValueError("Image does not contain a human body.")
    if pipeline == ThreeDPipeline.SAM_3D_OBJECTS and detection["is_human"]:
        raise ValueError("Image appears to contain a human body; use sam3d-body instead.")
    if pipeline == ThreeDPipeline.SAM_3D_OBJECTS and not detection["is_real_object"]:
        raise ValueError("Image does not contain a real-life object.")
