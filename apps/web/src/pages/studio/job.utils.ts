import dayjs from 'dayjs';

import { ExportFormat, Job, JobStatus, JobType } from 'types';

const mimeToFormatMap: Record<string, ExportFormat> = {
  'model/gltf-binary': ExportFormat.GLB,
  'model/gltf+binary': ExportFormat.GLB,
  'application/x-blender': ExportFormat.BPY,
};

export const getJobTypeLabel = (type: JobType) => {
  if (type === JobType.Generate) return '3D';
  if (type === JobType.Convert) return 'Convert';
  return 'Rig';
};

export const getJobTitle = (job: Job) => `${getJobTypeLabel(job.type)} ${job._id.slice(-6)}`;

export const getJobMeta = (job: Job) => {
  const createdOn = job.createdOn ? dayjs(job.createdOn).format('M/D/YYYY, h:mm:ss A') : 'Unknown date';
  return `${getJobTypeLabel(job.type)} · ${job.pipeline} · ${createdOn}`;
};

export const getJobProgress = (job: Job) => {
  const value = job.metrics?.progress;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
};

export const getJobStage = (job: Job) => {
  const value = job.metrics?.currentStage;
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  return value;
};

export const getJobModelUrl = (job?: Job | null) => job?.result?.output?.meshUri ?? null;

export const getJobPreviewImageUrl = (job?: Job | null) => job?.result?.output?.previewImageUri ?? null;

export const getJobOutputMimeType = (job?: Job | null) => job?.result?.output?.outputMimeType ?? null;

export const getJobOutputFormat = (job?: Job | null) => {
  const mimeType = getJobOutputMimeType(job);
  if (!mimeType) return null;
  return mimeToFormatMap[mimeType] ?? null;
};

export const isJobPending = (job?: Job | null) =>
  Boolean(job && (job.status === JobStatus.Queued || job.status === JobStatus.Running));

