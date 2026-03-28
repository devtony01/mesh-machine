import {
  CompleteMultipartUploadCommandOutput,
  CopyObjectCommand,
  CopyObjectCommandOutput,
  DeleteObjectCommand,
  DeleteObjectCommandOutput,
  DeleteObjectsCommand,
  DeleteObjectsCommandOutput,
  GetObjectCommand,
  GetObjectOutput,
  PutObjectCommandInput,
  S3Client,
} from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { readFile } from 'node:fs/promises';
import retry from 'async-retry';

import { caseUtil } from 'utils';
import logger from 'logger';

import config from 'config';

import { BackendFile, ToCamelCase } from 'types';

import * as helpers from './cloud-storage.helper';

const client = new S3Client({
  forcePathStyle: config.CLOUD_STORAGE_FORCE_PATH_STYLE ?? false,
  region: config.CLOUD_STORAGE_REGION ?? 'us-east-1',
  endpoint: config.CLOUD_STORAGE_ENDPOINT,
  maxAttempts: 3,
  credentials: {
    accessKeyId: config.CLOUD_STORAGE_ACCESS_KEY_ID as string,
    secretAccessKey: config.CLOUD_STORAGE_SECRET_ACCESS_KEY as string,
  },
});

const bucket = config.CLOUD_STORAGE_BUCKET;

type UploadOutput = ToCamelCase<CompleteMultipartUploadCommandOutput>;

const withRetry = async <T>(label: string, action: () => Promise<T>): Promise<T> =>
  retry(action, {
    retries: 3,
    factor: 2,
    minTimeout: 500,
    maxTimeout: 4000,
    onRetry: (error, attempt) => {
      logger.warn('[Storage] retry %s for %s: %s', attempt, label, error);
    },
  });

const upload = async (fileName: string, file: BackendFile): Promise<UploadOutput> => {
  return withRetry(`upload:${fileName}`, async () => {
    const params: PutObjectCommandInput = {
      Bucket: bucket,
      ContentType: file.mimetype as string,
      Body: await readFile(file.filepath as string),
      Key: fileName,
      ACL: 'private',
    };

    const multipartUpload = new Upload({
      client,
      params,
    });

    return multipartUpload.done().then((value) => caseUtil.toCamelCase<UploadOutput>(value));
  });
};

const uploadPublic = async (fileName: string, file: BackendFile): Promise<UploadOutput> => {
  return withRetry(`uploadPublic:${fileName}`, async () => {
    const params: PutObjectCommandInput = {
      Bucket: bucket,
      ContentType: file.mimetype as string,
      Body: await readFile(file.filepath as string),
      Key: fileName,
      ACL: 'public-read',
    };

    const multipartUpload = new Upload({
      client,
      params,
    });

    return multipartUpload.done().then((value) => caseUtil.toCamelCase<UploadOutput>(value));
  });
};

const getSignedDownloadUrl = (fileName: string): Promise<string> => {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: fileName,
  });

  return withRetry(`getSignedUrl:${fileName}`, () => getSignedUrl(client, command, { expiresIn: 1800 }));
};

const getObject = (fileName: string): Promise<GetObjectOutput> => {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: fileName,
  });

  return withRetry(`getObject:${fileName}`, () => client.send(command));
};

type CopyOutput = ToCamelCase<CopyObjectCommandOutput>;

const copyObject = async (filePath: string, copyFilePath: string): Promise<CopyOutput> => {
  const command = new CopyObjectCommand({
    Bucket: bucket,
    CopySource: encodeURI(`${bucket}/${copyFilePath}`),
    Key: filePath,
  });

  return withRetry(`copyObject:${filePath}`, () =>
    client.send(command).then((value) => caseUtil.toCamelCase<CopyOutput>(value)),
  );
};

type DeleteOutput = ToCamelCase<DeleteObjectCommandOutput>;

const deleteObject = async (fileName: string): Promise<DeleteOutput> => {
  const command = new DeleteObjectCommand({
    Bucket: bucket,
    Key: fileName,
  });

  return withRetry(`deleteObject:${fileName}`, () =>
    client.send(command).then((value) => caseUtil.toCamelCase<DeleteOutput>(value)),
  );
};

const deleteObjects = async (fileNames: string[]): Promise<DeleteObjectsCommandOutput> => {
  const command = new DeleteObjectsCommand({
    Bucket: bucket,
    Delete: {
      Objects: fileNames.map((fileName) => ({ Key: fileName })),
    },
  });

  return withRetry(`deleteObjects:${fileNames.length}`, () =>
    client.send(command).then((value) => caseUtil.toCamelCase<DeleteOutput>(value)),
  );
};

export default {
  ...helpers,
  upload,
  uploadPublic,
  getObject,
  copyObject,
  deleteObject,
  deleteObjects,
  getSignedDownloadUrl,
};
