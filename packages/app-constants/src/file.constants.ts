export const ONE_MB_IN_BYTES = 1_048_576;

export const IMAGE_MIME_TYPE = ['image/jpg', 'image/jpeg', 'image/png'];

export const USER_AVATAR = {
  MAX_FILE_SIZE: 3 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: IMAGE_MIME_TYPE,
};

export const MODEL_MIME_TYPE = [
  'model/obj',
  'model/gltf-binary',
  'model/gltf+binary',
  'application/octet-stream',
  'text/plain',
];

export const VIDEO_MIME_TYPE = [
  'video/mp4',
  'video/quicktime',
  'video/mov',
  'video/x-m4v',
];

export const MOTION_DATA_MIME_TYPE = [
  'application/json',
  'text/json',
  'text/csv',
];
// todo: remove all job_*
export const JOB_IMAGE = {
  MAX_FILE_SIZE: 20 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: IMAGE_MIME_TYPE,
};

export const JOB_MESH = {
  MAX_FILE_SIZE: 100 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: MODEL_MIME_TYPE,
};

export const JOB_MTL = {
  MAX_FILE_SIZE: 20 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: ['text/plain'],
};

export const JOB_TEXTURE = {
  MAX_FILE_SIZE: 20 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: IMAGE_MIME_TYPE,
};

export const JOB_RIG = {
  MAX_FILE_SIZE: 50 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: MODEL_MIME_TYPE,
};

export const JOB_MOTION_VIDEO = {
  MAX_FILE_SIZE: 200 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: VIDEO_MIME_TYPE,
};
export const MODAL = {
  MAX_FILE_SIZE: 200 * ONE_MB_IN_BYTES,
  ACCEPTED_FILE_TYPES: [
    ...IMAGE_MIME_TYPE,
    ...MODEL_MIME_TYPE,
    ...VIDEO_MIME_TYPE,
    ...MOTION_DATA_MIME_TYPE,
  ],
};
// todo: remove legacy aliases
// Backward-compatible aliases used by legacy AutoRig endpoints.
export const AUTORIG_MESH = JOB_MESH;
export const AUTORIG_MTL = JOB_MTL;
export const AUTORIG_TEXTURE = JOB_TEXTURE;
export const AUTORIG_RIG = JOB_RIG;
export const AUTORIG_MOTION_VIDEO = JOB_MOTION_VIDEO;
