import { randomUUID } from 'node:crypto';

import { cloudStorageService } from 'services';

import { BackendFile } from 'types';

const buildFileName = (prefix: string, file: BackendFile) => {
  const originalName = file.originalFilename || file.newFilename || 'file';

  return `${prefix}/${randomUUID()}-${originalName}`;
};

export const uploadPrivateFile = async (prefix: string, file: BackendFile): Promise<string> => {
  const fileName = buildFileName(prefix, file);
  const { location } = await cloudStorageService.upload(fileName, file);

  if (!location) {
    throw new Error('An error occurred while uploading a file');
  }

  return location;
};

export const uploadPublicFile = async (prefix: string, file: BackendFile): Promise<string> => {
  const fileName = buildFileName(prefix, file);
  const { location } = await cloudStorageService.uploadPublic(fileName, file);

  if (!location) {
    throw new Error('An error occurred while uploading a file');
  }

  return location;
};

export const removeFileByUrl = async (url: string | null | undefined) => {
  if (!url) return;

  const fileKey = cloudStorageService.getFileKey(url);

  if (!fileKey) return;

  await cloudStorageService.deleteObject(fileKey);
};

export const removeFilesByUrl = async (urls: string[]) => {
  if (!urls.length) return;

  const keys = urls
    .map((url) => cloudStorageService.getFileKey(url))
    .filter((key): key is string => Boolean(key));

  if (!keys.length) return;

  await cloudStorageService.deleteObjects(keys);
};
