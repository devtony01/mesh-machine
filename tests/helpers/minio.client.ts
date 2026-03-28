import { Client } from 'minio';

const endpoint = process.env.MINIO_ENDPOINT ?? 'http://minio:9000';
const accessKeyId = process.env.MINIO_ACCESS_KEY ?? 'minioadmin';
const secretAccessKey = process.env.MINIO_SECRET_KEY ?? 'minioadmin';
export const minioBucket = process.env.MINIO_BUCKET ?? 'ship-test';

const endpointUrl = new URL(endpoint);
const client = new Client({
  endPoint: endpointUrl.hostname,
  port: Number(endpointUrl.port || (endpointUrl.protocol === 'https:' ? 443 : 80)),
  useSSL: endpointUrl.protocol === 'https:',
  accessKey: accessKeyId,
  secretKey: secretAccessKey,
});

export const ensureBucket = async (): Promise<void> => {
  const exists = await client.bucketExists(minioBucket);
  if (!exists) {
    await client.makeBucket(minioBucket, 'us-east-1');
  }
};

export const listObjects = async (): Promise<string[]> => {
  const keys: string[] = [];
  const stream = client.listObjectsV2(minioBucket, '', true);

  return new Promise((resolve, reject) => {
    stream.on('data', (obj) => {
      if (obj?.name) keys.push(obj.name);
    });
    stream.on('end', () => resolve(keys));
    stream.on('error', reject);
  });
};

export const deleteAllObjects = async (): Promise<void> => {
  const keys = await listObjects();
  if (keys.length === 0) return;
  await client.removeObjects(minioBucket, keys);
};
