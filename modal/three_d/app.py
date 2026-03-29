from __future__ import annotations

import logging
import os
import shutil
import sys
from pathlib import Path
from typing import Any, Dict

import modal
import requests
from tenacity import retry, stop_after_attempt, wait_exponential_jitter

LOCAL_CODE_DIR = Path(__file__).resolve().parent
MICROMAMBA_VERSION = "2.5.0-2"
IMAGE_REV = "2026-03-19-01"

CODE_DIR = Path("/root/three_d")
if LOCAL_CODE_DIR.exists():
    sys.path.insert(0, str(LOCAL_CODE_DIR))
sys.path.insert(0, str(CODE_DIR))

from pipeline.animate.schema import PuppeteerAnimationRequest, PuppeteerAnimationResponse
from pipeline.rig.schema import ModalStatus as RigStatus, PuppeteerRequest, PuppeteerResponse, UnirigRequest, UnirigResponse
from pipeline.generate.schema import GeneratePipeline, GenerateMode, Hunyuan3DRequest, Hunyuan3DResponse, ModalStatus as GenerateStatus, Sam3DBodyRequest, Sam3DBodyResponse, Sam3DObjectsRequest, Sam3DObjectsResponse, Sam3DSceneAlignRequest, Sam3DSceneAlignResponse
from pipeline.common.config import config
from pipeline.common.file_upload import download_private_file, upload_private_file


APP_NAME = "three-d-pipeline"
GPU_TYPE = os.getenv("AUTORIG_GPU_TYPE", "H200")

ENV_COMMON = {
    "CLOUD_BUCKET_NAME": config.storage_bucket,
    "AWS_ENDPOINT_URL": config.storage_endpoint,
    "CLOUD_STORAGE_PUBLIC_ENDPOINT": config.storage_public_endpoint or "",
}


image_web = modal.Image.from_registry("python:3.10-slim").pip_install(
    "fastapi==0.115.0",
    "pydantic==2.7.1",
    "requests==2.32.3",
    "tenacity==8.2.3",
    "uvicorn",
    "boto3",
    "redis==5.0.4",
)

image_common = (
    modal.Image.from_registry(
        "nvidia/cuda:11.8.0-cudnn8-runtime-ubuntu22.04",
        add_python="3.10",
    )
    .apt_install(
        "ffmpeg",
        "build-essential",
        "cmake",
        "g++",
        "clang",
        "libgl1",
        "libegl1",
        "libegl-mesa0",
        "libglvnd0",
        "libgles2",
        "libopengl0",
        "libglu1-mesa",
        "git",
        "ninja-build",
        "ca-certificates",
        "cuda-toolkit-11-8",
        "curl",
        "tar",
    )
    .pip_install(
        "boto3",
        "redis==5.0.4",
    )
)

image_mamba = (
    modal.Image.from_registry(
        "nvidia/cuda:12.1.1-cudnn8-devel-ubuntu22.04",
        add_python="3.11",
    )
    .apt_install(
        "ffmpeg",
        "build-essential",
        "cmake",
        "g++",
        "clang",
        "libgl1",
        "libegl1",
        "libegl-mesa0",
        "libglvnd0",
        "libgles2",
        "libopengl0",
        "libglu1-mesa",
        "git",
        "ninja-build",
        "ca-certificates",
        "curl",
        "tar",
    )
    .pip_install(
        "boto3",
        "redis==5.0.4",
    )
)


def _build_hunyuan_image() -> modal.Image:
    return (
        image_common.pip_install(
            "pydantic==2.7.1",
            "requests==2.32.3",
            "tenacity==8.2.3",
            "huggingface_hub==0.26.3",
            "diffusers==0.32.2",
            "accelerate==0.28.0",
            "transformers==4.46.1",
            "sentencepiece",
            "numpy==1.26.4",
            "trimesh==4.2.3",
            "tqdm",
            "opencv-python==4.9.0.80",
            "Pillow==10.4.0",
            "pyrootutils",
            "braceexpand",
            "hydra-core==1.3.2",
            "omegaconf==2.3.0",
            "einops==0.7.0",
            "pybind11",
            "pygltflib",
            "xatlas",
            "rembg",
            "onnxruntime",
            "seaborn==0.13.2",
            "matplotlib",
            "timm",
            "lightning==2.2",
            "wheel",
            "boto3",
            "loguru",
            "pytz",
            "h5py",
            "plyfile",
            "imageio-ffmpeg==0.4.7",
            "pymeshlab",
        )
        .run_commands(
            "pip install 'numpy<2'",
            "pip uninstall -y torch torchvision torchaudio",
            "pip install --index-url https://download.pytorch.org/whl/cu118 torch==2.1.1 torchvision==0.16.1 torchaudio==2.1.1",
            "rm -rf /root/Hunyuan3D-2",
            "git clone --depth 1 https://github.com/devtony01/Hunyuan3D-2.git /root/Hunyuan3D-2",
            "CUDA_HOME=/usr/local/cuda-11.8 TORCH_CUDA_ARCH_LIST='8.0;8.6;8.9;9.0+PTX' "
            "python -m pip install /root/Hunyuan3D-2/hy3dgen/texgen/custom_rasterizer --no-deps --no-build-isolation",
            "CUDA_HOME=/usr/local/cuda-11.8 TORCH_CUDA_ARCH_LIST='8.0;8.6;8.9;9.0+PTX' "
            "python -m pip install /root/Hunyuan3D-2/hy3dgen/texgen/differentiable_renderer --no-deps --no-build-isolation",
        )
    )


image_hunyuan = _build_hunyuan_image().add_local_dir(LOCAL_CODE_DIR, remote_path="/root/three_d", copy=True)
def _build_sam_body_image() -> modal.Image:
    return (
        image_mamba.pip_install(
            "pydantic==2.7.1",
            "requests==2.32.3",
            "tenacity==8.2.3",
            "huggingface_hub==0.26.3",
            "tqdm",
            "boto3",
            "psutil",
            "numpy==1.26.4",
            "opencv-python==4.9.0.80",
            "Pillow==10.4.0",
            "ultralytics==8.3.170",
            "setuptools",
        )
        .run_commands(
            "update-ca-certificates",
            f"curl -fL https://github.com/mamba-org/micromamba-releases/releases/download/{MICROMAMBA_VERSION}/micromamba-linux-64.tar.bz2 "
            "-o /tmp/micromamba.tar.bz2",
            "tar -xvjf /tmp/micromamba.tar.bz2 -C /usr/local/bin --strip-components=1 bin/micromamba",
            "rm -f /tmp/micromamba.tar.bz2",
            "micromamba --version",
            "rm -rf /root/sam-3d-body",
            "git clone --depth 1 https://github.com/devtony01/sam-3d-body.git /root/sam-3d-body",
            "micromamba create -y -n sam3d-body -c conda-forge -c defaults python=3.11",
            "micromamba run -n sam3d-body pip install --upgrade pip",
            "micromamba run -n sam3d-body pip install -U wheel setuptools==70.1.0 packaging",
            "micromamba run -n sam3d-body pip install torch torchvision torchaudio "
            "--index-url https://download.pytorch.org/whl/cu121",
            "micromamba run -n sam3d-body pip install "
            "pytorch-lightning pyrender opencv-python yacs scikit-image einops timm dill pandas "
            "rich hydra-core hydra-submitit-launcher hydra-colorlog pyrootutils webdataset "
            "chump networkx==3.2.1 roma joblib seaborn wandb appdirs appnope ffmpeg cython "
            "jsonlines pytest xtcocotools loguru optree fvcore black pycocotools tensorboard "
            "huggingface_hub",
            "micromamba run -n sam3d-body pip install "
            "'git+https://github.com/facebookresearch/detectron2.git@a1ce2f9' --no-build-isolation --no-deps",
            "micromamba run -n sam3d-body pip install git+https://github.com/microsoft/MoGe.git",
            "rm -rf /root/sam3",
            "git clone --depth 1 https://github.com/facebookresearch/sam3.git /root/sam3",
            "micromamba run -n sam3d-body pip install /root/sam3",
            "micromamba run -n sam3d-body pip install decord psutil",
            "rm -rf /root/mhr",
            "git clone --depth 1 https://github.com/facebookresearch/MHR.git /root/mhr",
        )
    )


def _build_sam_objects_image() -> modal.Image:
    return (
        image_mamba.pip_install(
            "pydantic==2.7.1",
            "requests==2.32.3",
            "tenacity==8.2.3",
            "huggingface_hub==0.26.3",
            "tqdm",
            "boto3",
            "psutil",
            "numpy==1.26.4",
            "opencv-python==4.9.0.80",
            "Pillow==10.4.0",
            "ultralytics==8.3.170",
        )
        .run_commands(
            f"echo IMAGE_REV={IMAGE_REV}",
            "update-ca-certificates",
            f"curl -fL https://github.com/mamba-org/micromamba-releases/releases/download/{MICROMAMBA_VERSION}/micromamba-linux-64.tar.bz2 "
            "-o /tmp/micromamba.tar.bz2",
            "tar -xvjf /tmp/micromamba.tar.bz2 -C /usr/local/bin --strip-components=1 bin/micromamba",
            "rm -f /tmp/micromamba.tar.bz2",
            "micromamba --version",
            "rm -rf /root/sam-3d-objects",
            "git clone --depth 1 https://github.com/devtony01/sam-3d-objects.git /root/sam-3d-objects",
            "micromamba env create -f /root/sam-3d-objects/environments/default.yml",
            "micromamba run -n sam3d-objects pip install --upgrade pip",
            "micromamba run -n sam3d-objects pip install -U wheel setuptools==69.5.1 packaging",
            "micromamba run -n sam3d-objects pip install 'urllib3<2'",
            "micromamba run -n sam3d-objects pip install appdirs wrapt editables hatchling hatch-requirements-txt",
            "PIP_NO_BUILD_ISOLATION=1 PIP_EXTRA_INDEX_URL='https://pypi.ngc.nvidia.com https://download.pytorch.org/whl/cu121' "
            "micromamba run -n sam3d-objects pip install --no-build-isolation -e '/root/sam-3d-objects[dev]'",
            "PIP_NO_BUILD_ISOLATION=1 PIP_EXTRA_INDEX_URL='https://pypi.ngc.nvidia.com https://download.pytorch.org/whl/cu121' "
            "micromamba run -n sam3d-objects pip install --no-build-isolation -e '/root/sam-3d-objects[p3d]'",
            "PIP_NO_BUILD_ISOLATION=1 PIP_FIND_LINKS='https://nvidia-kaolin.s3.us-east-2.amazonaws.com/torch-2.5.1_cu121.html' "
            "TORCH_CUDA_ARCH_LIST='8.0;8.6;8.9;9.0+PTX' CUDA_HOME=/usr/local/cuda "
            "micromamba run -n sam3d-objects pip install --no-build-isolation -e '/root/sam-3d-objects[inference]'",
            "PIP_EXTRA_INDEX_URL='https://pypi.ngc.nvidia.com https://download.pytorch.org/whl/cu121' "
            "micromamba run -n sam3d-objects bash -lc '/root/sam-3d-objects/patching/hydra'",
            "mkdir -p /root/ultralytics",
            "curl -L https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11n.pt -o /root/ultralytics/yolo11n.pt",
            "rm -rf /root/sam3",
            "git clone --depth 1 https://github.com/facebookresearch/sam3.git /root/sam3",
            "micromamba run -n sam3d-objects pip install /root/sam3",
        )
    )


image_sam3d_body = _build_sam_body_image().add_local_dir(LOCAL_CODE_DIR, remote_path="/root/three_d", copy=True)
image_sam3d_objects = _build_sam_objects_image().add_local_dir(LOCAL_CODE_DIR, remote_path="/root/three_d", copy=True)
image_scene_align = (
    image_common.pip_install(
        "pydantic==2.7.1",
        "requests==2.32.3",
        "tenacity==8.2.3",
        "huggingface_hub==0.26.3",
        "numpy==1.26.4",
        "pyrender==0.1.45",
        "tqdm",
        "opencv-python==4.9.0.80",
        "Pillow==10.4.0",
        "pyrootutils",
        "braceexpand",
        "roma",
        "hydra-core==1.3.2",
        "omegaconf==2.3.0",
        "optree",
        "astor",
        "einops==0.7.0",
        "pybind11",
        "seaborn==0.13.2",
        "matplotlib",
        "timm",
        "loguru",
        "pytz",
        "h5py",
        "plyfile",
        "pymeshlab",
        "yacs",
        "fvcore",
        "easydict",
        "libigl==2.5.1",
        "scikit-learn",
        "jsonargparse",
        "ptlflow",
        "imageio-ffmpeg==0.4.7",
        "pymeshfix",
        "psutil",
        "open3d",
        "trimesh==4.2.3",
        "wheel",
    )
    .run_commands(
        "pip install 'numpy<2'",
        "pip uninstall -y torch torchvision torchaudio",
        "pip install --index-url https://download.pytorch.org/whl/cu118 torch==2.1.1 torchvision==0.16.1 torchaudio==2.1.1",
        "pip uninstall -y pytorch3d",
        "pip install --no-deps xformers==0.0.23.post1 --index-url https://download.pytorch.org/whl/cu118",
        "pip install torch-scatter -f https://data.pyg.org/whl/torch-2.1.1+cu118.html",
        "pip install --no-index --no-cache-dir pytorch3d==0.7.5 -f https://dl.fbaipublicfiles.com/pytorch3d/packaging/wheels/py310_cu118_pyt211/download.html",
        "pip install kaolin==0.15.0 -f https://nvidia-kaolin.s3.us-east-2.amazonaws.com/torch-2.1.0_cu118.html",
        "pip install spconv-cu118==2.3.6",
        "pip install --no-build-isolation cython==0.29.36",
        "ln -sf /usr/local/cuda-11.8 /usr/local/cuda",
        "CUDA_HOME=/usr/local/cuda-11.8 PATH=/usr/local/cuda-11.8/bin:$PATH "
        "LD_LIBRARY_PATH=/usr/local/cuda-11.8/lib64:$LD_LIBRARY_PATH TORCH_CUDA_ARCH_LIST='8.0;8.6;8.9;9.0+PTX' "
        "CC=gcc CXX=g++ pip install --no-build-isolation git+https://github.com/nerfstudio-project/gsplat.git@2323de5905d5e90e035f792fe65bad0fedd413e7",
        "CC=gcc CXX=g++ pip install mesh2sdf==1.1.0",
        "CC=gcc CXX=g++ pip install --no-build-isolation tetgen==0.5.2",
        "rm -rf /root/sam-3d-objects",
        "git clone --depth 1 https://github.com/devtony01/sam-3d-objects.git /root/sam-3d-objects",
    )
).add_local_dir(LOCAL_CODE_DIR, remote_path="/root/three_d", copy=True)


def _build_rig_image() -> modal.Image:
    return (
        image_common.pip_install(
            "pydantic==2.7.1",
            "fastapi==0.115.0",
            "requests==2.32.3",
            "tenacity==8.2.3",
            "huggingface_hub==0.26.3",
            "numpy==1.26.4",
            "tqdm",
            "opencv-python==4.9.0.80",
            "Pillow==10.4.0",
            "boto3",
            "loguru",
            "pygltflib",
            "pyrender==0.1.45",
            "ptlflow",
            "imageio-ffmpeg==0.4.7",
            "imageio[ffmpeg]",
            "easydict",
            "mesh2sdf==1.1.0",
            "ftfy",
            "decord",
            "librosa",
            "peft",
            "accelerate==1.1.1",
            "transformers==4.46.1",
            "tokenizers==0.20.3",
            "diffusers==0.32.2",
            "scikit-image",
            "plyfile",
            "pymeshlab",
            "yacs",
        )
        .run_commands(
            "curl -L https://download.blender.org/pypi/bpy/bpy-4.0.0-cp310-cp310-manylinux_2_28_x86_64.whl "
            "-o /tmp/bpy-4.0.0-cp310-cp310-manylinux_2_28_x86_64.whl",
            "pip install /tmp/bpy-4.0.0-cp310-cp310-manylinux_2_28_x86_64.whl",
            "rm -f /tmp/bpy-4.0.0-cp310-cp310-manylinux_2_28_x86_64.whl",
            "curl -L https://download.blender.org/release/Blender4.0/blender-4.0.0-linux-x64.tar.xz "
            "-o /tmp/blender-4.0.0-linux-x64.tar.xz",
            "mkdir -p /opt/blender /opt/blender_draco",
            "tar -xf /tmp/blender-4.0.0-linux-x64.tar.xz -C /opt/blender --strip-components=1",
            "cp /opt/blender/4.0/python/lib/python3.10/site-packages/libextern_draco.so /opt/blender_draco/",
            "ln -sf /opt/blender/blender /usr/local/bin/blender",
            "rm -f /tmp/blender-4.0.0-linux-x64.tar.xz",
            "pip install 'numpy<2'",
            "pip uninstall -y torch torchvision torchaudio",
            "pip install --index-url https://download.pytorch.org/whl/cu118 torch==2.1.1 torchvision==0.16.1 torchaudio==2.1.1",
            "pip install -U wheel setuptools==69.5.1 packaging",
            "pip install --no-build-isolation cython==0.29.36",
            "CC=gcc CXX=g++ pip install --no-build-isolation tetgen==0.5.2",
            "PIP_USE_PEP517=0 PIP_NO_BUILD_ISOLATION=1 pip install --no-build-isolation flash-attn==2.6.3",
            "pip install --no-deps xformers==0.0.23.post1 --index-url https://download.pytorch.org/whl/cu118",
            "pip install torch-scatter -f https://data.pyg.org/whl/torch-2.1.1+cu118.html",
            "pip install --no-index --no-cache-dir --no-deps pytorch3d==0.7.5 -f https://dl.fbaipublicfiles.com/pytorch3d/packaging/wheels/py310_cu118_pyt211/download.html",
            "rm -rf /root/puppeteer /root/Wan2.2",
            "git clone --depth 1 --recurse-submodules https://github.com/devtony01/Puppeteer.git /root/puppeteer",
            "cd /root/puppeteer && git submodule update --init --recursive",
            "git clone --depth 1 --recurse-submodules https://github.com/devtony01/Wan2.2.git /root/Wan2.2",
            "cd /root/Wan2.2 && git submodule update --init --recursive",
        )
    )


image_rig = _build_rig_image().add_local_dir(LOCAL_CODE_DIR, remote_path="/root/three_d", copy=True)

image_web = image_web.add_local_dir(LOCAL_CODE_DIR, remote_path="/root/three_d")


app = modal.App(APP_NAME)

storage_secret = modal.Secret.from_name("autorig-pipeline")
storage_secrets = [storage_secret]

def _run_puppeteer(request: dict) -> dict:
    parsed_request = PuppeteerRequest.model_validate(request)
    from pipeline.rig.services.puppeteer_service import PuppeteerService
    result = PuppeteerService().generate(parsed_request)
    return result.model_dump(by_alias=True)


def _run_unirig(request: dict) -> dict:
    parsed_request = UnirigRequest.model_validate(request)
    from pipeline.rig.services.unirig_service import UnirigService
    result = UnirigService().generate(parsed_request)
    return result.model_dump(by_alias=True)


def _run_puppeteer_animation(request: dict) -> dict:
    parsed_request = PuppeteerAnimationRequest.model_validate(request)
    from pipeline.animate.services.puppeteer_service import PuppeteerAnimationService
    result = PuppeteerAnimationService().generate(parsed_request)
    return result.model_dump(by_alias=True)


def _run_hunyuan(request: dict[str, Any]) -> dict:
    parsed_request = Hunyuan3DRequest.model_validate(request)
    from pipeline.generate.services.hunyuan_service import HunyuanService
    service = HunyuanService()
    result = service.generate(parsed_request)
    return result.model_dump(by_alias=True)


def _run_sam3d_body(request: dict[str, Any]) -> dict:
    parsed_request = Sam3DBodyRequest.model_validate(request)
    from pipeline.generate.services.sam_body_service import SamBodyService
    service = SamBodyService()
    result = service.generate(parsed_request)
    return result.model_dump(by_alias=True)


def _run_sam3d_objects(request: dict[str, Any]) -> dict:
    print(f"sam3d-objects: request received IMAGE_REV={IMAGE_REV}")
    parsed_request = Sam3DObjectsRequest.model_validate(request)
    from pipeline.generate.services.sam_objects_service import SamObjectsService
    service = SamObjectsService()
    try:
        result = service.generate(parsed_request)
        return result.model_dump(by_alias=True)
    except Exception:
        import traceback
        print("sam3d-objects: exception while running")
        traceback.print_exc()
        raise


def _run_scene_align(request: dict[str, Any]) -> dict:
    parsed_request = Sam3DSceneAlignRequest.model_validate(request)
    from pipeline.generate.services.scene_align_service import SceneAlignService
    service = SceneAlignService()
    result = service.align(parsed_request)
    return result.model_dump(by_alias=True)


@app.function(
    image=image_rig,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def puppeteer_job(request: dict) -> dict:
    return _run_puppeteer(request)


@app.function(
    image=image_rig,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def unirig_job(request: dict) -> dict:
    return _run_unirig(request)


@app.function(
    image=image_rig,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def puppeteer_animation_job(request: dict) -> dict:
    return _run_puppeteer_animation(request)


@app.function(
    image=image_hunyuan,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def hunyuan_job(request: dict[str, Any]) -> dict:
    return _run_hunyuan(request)


@app.function(
    image=image_sam3d_body,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def sam3d_body_job(request: dict[str, Any]) -> dict:
    return _run_sam3d_body(request)


@app.function(
    image=image_sam3d_objects,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def sam3d_objects_job(request: dict[str, Any]) -> dict:
    print("sam3d-objects: job invoked")
    return _run_sam3d_objects(request)


@app.function(
    image=image_scene_align,
    gpu=GPU_TYPE,
    timeout=60 * 60,
    env=ENV_COMMON,
    secrets=[*storage_secrets],
)
def scene_align_job(request: dict[str, Any]) -> dict:
    return _run_scene_align(request)


def _spawn_three_d_job(
    *,
    request: Hunyuan3DRequest | Sam3DBodyRequest | Sam3DObjectsRequest | Sam3DSceneAlignRequest,
    pipeline: GeneratePipeline,
    job_func,
) -> dict:
    payload = request.model_copy(update={"pipeline": pipeline}).model_dump(by_alias=True)
    call = job_func.spawn(payload)
    initial = Hunyuan3DResponse(
        job_id=request.job_id,
        status=GenerateStatus.RUNNING,
        result=None,
    )
    return {"callId": call.object_id, "result": initial.model_dump(by_alias=True)}


@app.function(image=image_web, secrets=[*storage_secrets])
@modal.asgi_app(requires_proxy_auth=True)
def web_app():
    from fastapi import FastAPI

    api_web_app = FastAPI()

    @api_web_app.post("/rig/puppeteer")
    def puppeteer_submit(request: PuppeteerRequest) -> dict:
        call = puppeteer_job.spawn(request.model_dump(by_alias=True))
        initial = PuppeteerResponse(job_id=request.job_id, status=RigStatus.RUNNING)
        return {"callId": call.object_id, "result": initial.model_dump(by_alias=True)}

    @api_web_app.post("/rig/unirig")
    def unirig_submit(request: UnirigRequest) -> dict:
        call = unirig_job.spawn(request.model_dump(by_alias=True))
        initial = UnirigResponse(job_id=request.job_id, status=RigStatus.RUNNING)
        return {"callId": call.object_id, "result": initial.model_dump(by_alias=True)}

    @api_web_app.post("/animate/puppeteer")
    def puppeteer_animation_submit(request: PuppeteerAnimationRequest) -> dict:
        call = puppeteer_animation_job.spawn(request.model_dump(by_alias=True))
        initial = PuppeteerAnimationResponse(job_id=request.job_id, status=RigStatus.RUNNING)
        return {"callId": call.object_id, "result": initial.model_dump(by_alias=True)}

    @api_web_app.post("/3d/hunyuan")
    def three_d_hunyuan_submit(request: Hunyuan3DRequest) -> dict:
        return _spawn_three_d_job(
            request=request,
            pipeline=GeneratePipeline.HUNYUAN3D,
            job_func=hunyuan_job,
        )

    @api_web_app.post("/3d/sam3d-body")
    def three_d_sam3d_body_submit(request: Sam3DBodyRequest) -> dict:
        return _spawn_three_d_job(
            request=request,
            pipeline=GeneratePipeline.SAM_3D_BODY,
            job_func=sam3d_body_job,
        )

    @api_web_app.post("/3d/sam3d-objects")
    def three_d_sam3d_objects_submit(request: Sam3DObjectsRequest) -> dict:
        return _spawn_three_d_job(
            request=request,
            pipeline=GeneratePipeline.SAM_3D_OBJECTS,
            job_func=sam3d_objects_job,
        )

    @api_web_app.post("/3d/scene-align")
    def three_d_scene_align_submit(request: Sam3DSceneAlignRequest) -> dict:
        return _spawn_three_d_job(
            request=request,
            pipeline=GeneratePipeline.SAM_3D_SCENE_ALIGN,
            job_func=scene_align_job,
        )

    return api_web_app
