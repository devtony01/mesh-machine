import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/router';
import { ActionIcon, Button, Group, Stack, Text, Tooltip } from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { showNotification } from '@mantine/notifications';
import { zodResolver } from '@hookform/resolvers/zod';
import { IconArrowUp, IconBook, IconBulb, IconPhotoUp, IconRefresh } from '@tabler/icons-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { jobsApi } from 'resources/jobs';
import { modalApi } from 'resources/modal';

import { handleApiError, handleDropzoneError } from 'utils';

import queryClient from 'query-client';

import { JOB_MESH } from 'app-constants';
import { ApiError, ExportFormat } from 'types';

import { getJobOutputFormat, getJobModelUrl } from 'pages/studio/job.utils';
import { useSelectionStore } from 'pages/studio/stores';

import classes from './index.module.css';

const schema = z
  .object({
    sourceUri: z.string().url('Source URI is required.'),
    sourceFormat: z.enum(ExportFormat),
    targetFormat: z.enum(ExportFormat),
  })
  .refine((value) => value.sourceFormat !== value.targetFormat, {
    message: 'Source and target formats must be different.',
    path: ['targetFormat'],
  });

type Values = z.infer<typeof schema>;

const formatLabel = (format: ExportFormat) => format.toUpperCase(); //todo: use case utils
const getOppositeFormat = (format: ExportFormat) => (format === ExportFormat.GLB ? ExportFormat.BPY : ExportFormat.GLB);
// we need a better UI logic for Convert component, can we borrow from ConvertX repo
const mimeToFormatMap: Record<string, ExportFormat> = {
  'model/gltf-binary': ExportFormat.GLB,
  'model/gltf+binary': ExportFormat.GLB,
  'application/x-blender': ExportFormat.BPY,
};

const inferFormatFromMimeType = (mimeType?: string | null) => {
  if (!mimeType) return null;
  return mimeToFormatMap[mimeType] ?? null;
};

const Convert = () => {
  const router = useRouter();
  const projectId = useMemo(() => (typeof router.query.projectId === 'string' ? router.query.projectId : undefined), [router.query.projectId]);
  const selectedJobId = useSelectionStore((state) => state.selectedJobId);
  const setSelectedJobId = useSelectionStore((state) => state.setSelectedJobId);
  const selectedJobQuery = jobsApi.useGet(selectedJobId ?? undefined, { enabled: Boolean(selectedJobId) });
  const uploadMedia = modalApi.useUploadMedia({ projectId, pipeline: 'convert', field: 'source' });
  const convert = modalApi.useConvert();

  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      sourceUri: '',
      sourceFormat: ExportFormat.GLB,
      targetFormat: ExportFormat.BPY,
    },
  });

  const {
    setValue,
    clearErrors,
    setError,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = methods;

  const selectedJob = selectedJobQuery.data ?? null;
  const sourceFormat = watch('sourceFormat');
  const targetFormat = watch('targetFormat');

  useEffect(() => {
    if (!selectedJob) return;

    const sourceUri = getJobModelUrl(selectedJob);
    const selectedFormat = getJobOutputFormat(selectedJob);

    if (!sourceUri || !selectedFormat) return;

    setValue('sourceUri', sourceUri, { shouldDirty: true, shouldValidate: true });
    setValue('sourceFormat', selectedFormat, { shouldDirty: true, shouldValidate: true });
    setValue('targetFormat', getOppositeFormat(selectedFormat), { shouldDirty: true, shouldValidate: true });
    clearErrors('sourceUri');
  }, [clearErrors, selectedJob, setValue]);

  const onSubmit = async (values: Values) => {
    try {
      const sourceJobId = selectedJob?._id;
      if (!sourceJobId) {
        setError('sourceUri', {
          type: 'manual',
          message: 'Select a job to convert.',
        });
        return;
      }

      const job = await convert.mutateAsync({
        sourceJobId,
        sourceFormat: values.sourceFormat,
        targetFormat: values.targetFormat,
        ...(projectId ? { projectId } : {}),
      });

      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setSelectedJobId(job._id);
      showNotification({
        title: 'Conversion queued',
        message: `Queued ${formatLabel(values.sourceFormat)} to ${formatLabel(values.targetFormat)} conversion.`,
        color: 'green',
      });
    } catch (error) {
      handleApiError(error as ApiError, setError);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Stack className={classes.formArea} gap={10}>
        <Group className={classes.formRow} justify="space-between" wrap="nowrap">
          <Text className={classes.formLabel}>Convert outputs</Text>
          <Group className={classes.formActions} gap={4} wrap="nowrap">
            <Tooltip label="Reset" withArrow position="top">
              <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Reset" onClick={() => reset()}>
                <IconRefresh size={16} stroke={1.6} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Tips" withArrow position="top">
              <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Tips">
                <IconBulb size={16} stroke={1.6} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Guide" withArrow position="top">
              <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Guide">
                <IconBook size={16} stroke={1.6} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </Group>

        <Dropzone
          accept={JOB_MESH.ACCEPTED_FILE_TYPES}
          maxSize={JOB_MESH.MAX_FILE_SIZE}
          onDrop={async ([file]) => {
            if (!file) return;

            try {
              const response = await uploadMedia.mutateAsync({ file });
              const [uri] = response.uris;
              if (!uri) return;

              const inferredFormat = inferFormatFromMimeType(file.type);
              if (!inferredFormat) {
                setError('sourceUri', {
                  type: 'manual',
                  message: 'Only GLB and BPY/BLEND files are supported for conversion.',
                });
                return;
              }

              setValue('sourceUri', uri, { shouldDirty: true, shouldValidate: true });
              setValue('sourceFormat', inferredFormat, { shouldDirty: true, shouldValidate: true });
              setValue('targetFormat', getOppositeFormat(inferredFormat), { shouldDirty: true, shouldValidate: true });
              clearErrors('sourceUri');

              showNotification({
                title: 'Upload complete',
                message: `${file.name} uploaded successfully.`,
                color: 'green',
              });
            } catch (error) {
              handleApiError(error as ApiError, setError);
            }
          }}
          onReject={handleDropzoneError}
          multiple={false}
          className={classes.uploadArea}
          disabled={uploadMedia.isPending || convert.isPending}
        >
          <Stack className={classes.uploadAreaInner} gap={8} align="center">
            <IconPhotoUp size={20} stroke={1.7} />
            <Text size="sm">
              {uploadMedia.isPending ? 'Uploading source file...' : 'Upload source file or select a generated job'}
            </Text>
          </Stack>
        </Dropzone>

        <Stack gap={2}>
          <Text size="xs" c="dimmed">
            Source format: {formatLabel(sourceFormat)}
          </Text>
          <Text size="xs" c="dimmed">
            Target format: {formatLabel(targetFormat)}
          </Text>
          {errors.sourceUri?.message ? (
            <Text size="xs" c="red">
              {errors.sourceUri.message}
            </Text>
          ) : null}
        </Stack>

        <Group className={classes.composerRow} justify="space-between" wrap="wrap" gap={8}>
          <Text size="xs" className={classes.hintText}>
            Conversion consumes 1 credit.
          </Text>
          <Button
            type="submit"
            size="sm"
            className={classes.sendButton}
            leftSection={<IconArrowUp size={16} stroke={1.7} />}
            loading={uploadMedia.isPending || convert.isPending}
            disabled={uploadMedia.isPending || convert.isPending}
          >
            Convert
          </Button>
        </Group>
      </Stack>
    </form>
  );
};

export default Convert;
