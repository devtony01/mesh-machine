import { useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { ActionIcon, Button, Group, Radio, SegmentedControl, Stack, Text, Textarea, Tooltip } from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { showNotification } from '@mantine/notifications';
import { IconArrowUp, IconArrowsMaximize, IconPhotoAi, IconPhotoUp, IconSparkles } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { modalApi } from 'resources/modal';

import { handleApiError, handleDropzoneError } from 'utils';

import queryClient from 'query-client';

import { JOB_IMAGE } from 'app-constants';
import { ApiError } from 'types';

import { useSelectionStore } from 'pages/studio/stores';

import classes from './index.module.css';

type Mode = 'image' | 'text' | 'sceneAlign';

const schema = z.object({
  prompt: z.string().optional(),
  imageUri: z.string().url().nullable().optional(),
});

type Values = z.infer<typeof schema>;

const pipelineByMode = {
  image: [
    { value: 'hunyuan3d', label: 'Hunyuan3D' },
    { value: 'sam3d-body', label: 'SAM 3D Body' },
    { value: 'sam3d-objects', label: 'SAM 3D Objects' },
  ],
  text: [{ value: 'hunyuan3d', label: 'Hunyuan3D' }],
  sceneAlign: [{ value: 'sam3d-scene-align', label: 'Scene Align' }],
} as const;

type PipelineValue =
  | 'hunyuan3d'
  | 'sam3d-body'
  | 'sam3d-objects'
  | 'sam3d-scene-align';

const ThreeD = () => {
  const router = useRouter();
  const projectId = useMemo(() => (typeof router.query.projectId === 'string' ? router.query.projectId : undefined), [router.query.projectId]);
  const setSelectedJobId = useSelectionStore((state) => state.setSelectedJobId);
  const [mode, setMode] = useState<Mode>('image');
  const [pipeline, setPipeline] = useState<PipelineValue>('hunyuan3d');

  const methods = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      prompt: '',
      imageUri: null,
    },
  });

  const {
    register,
    setValue,
    clearErrors,
    setError,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = methods;

  const imageUri = watch('imageUri');

  const uploadMedia = modalApi.useUploadMedia({ projectId, pipeline, field: 'image' });
  const hunyuan3d = modalApi.useHunyuan3D();
  const sam3dBody = modalApi.useSam3DBody();
  const sam3dObjects = modalApi.useSam3DObjects();
  const sceneAlign = modalApi.useSam3DSceneAlign();

  const isUploading = uploadMedia.isPending;
  const isSubmitting = hunyuan3d.isPending || sam3dBody.isPending || sam3dObjects.isPending || sceneAlign.isPending;

  const submitDisabled = mode === 'text' ? !watch('prompt')?.trim() || isSubmitting : !imageUri || isSubmitting || isUploading;

  const handleFileUpload = async (file: File) => {
    try {
      const response = await uploadMedia.mutateAsync({ file });
      const [uri] = response.uris;
      if (!uri) return;
      setValue('imageUri', uri, { shouldDirty: true, shouldValidate: true });
      clearErrors('imageUri');
    } catch (error) {
      handleApiError(error as ApiError, setError);
    }
  };

  const onSubmit = async (values: Values) => {
    try {
      const request = {
        projectId,
        prompt: values.prompt?.trim() || null,
        imageUri: values.imageUri ?? null,
      };

      const job =
        pipeline === 'sam3d-body'
          ? await sam3dBody.mutateAsync(request)
          : pipeline === 'sam3d-objects'
            ? await sam3dObjects.mutateAsync(request)
            : pipeline === 'sam3d-scene-align'
              ? await sceneAlign.mutateAsync(request)
              : await hunyuan3d.mutateAsync(request);

      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setSelectedJobId(job._id);
      showNotification({
        title: 'Job submitted',
        message: `${pipeline} was queued successfully.`,
        color: 'green',
      });
      reset({ prompt: '', imageUri: null });
    } catch (error) {
      handleApiError(error as ApiError, setError);
    }
  };

  const modeOptions = [
    { value: 'image', label: <IconPhotoAi size={15} stroke={1.8} /> },
    { value: 'text', label: <IconSparkles size={15} stroke={1.8} /> },
    { value: 'sceneAlign', label: <IconArrowsMaximize size={15} stroke={1.8} /> },
  ];

  const pipelineOptions = pipelineByMode[mode];

  return (
    <>
      <Stack className={classes.segmentedRow}>
        <SegmentedControl
          fullWidth
          value={mode}
          onChange={(value) => {
            const nextMode = value as Mode;
            setMode(nextMode);
            setPipeline(pipelineByMode[nextMode][0].value as PipelineValue);
          }}
          data={modeOptions}
          classNames={{
            root: classes.modeSegmentedRoot,
            control: classes.modeSegmentedControl,
            indicator: classes.modeSegmentedIndicator,
            label: classes.modeSegmentedLabel,
          }}
        />
      </Stack>

      <Stack className={classes.formArea} gap={10}>
        {mode !== 'text' && (
          <>
            <Group className={classes.formRow} justify="space-between" wrap="nowrap">
              <Text className={classes.formLabel}>Source image</Text>
            </Group>
            <Dropzone
              id="studio-dropzone"
              accept={JOB_IMAGE.ACCEPTED_FILE_TYPES}
              maxSize={JOB_IMAGE.MAX_FILE_SIZE}
              onDrop={async ([file]) => {
                if (file) await handleFileUpload(file);
              }}
              onReject={handleDropzoneError}
              multiple={false}
              className={classes.uploadArea}
              disabled={isUploading || isSubmitting}
            >
              <Stack className={classes.uploadAreaInner} gap={8} align="center">
                <IconPhotoUp size={22} stroke={1.7} />
                <Text size="sm">{imageUri ? 'Image uploaded' : 'Upload source image'}</Text>
              </Stack>
            </Dropzone>
            {errors.imageUri?.message && <Text size="xs" c="red.6">{errors.imageUri.message}</Text>}
          </>
        )}

        <Text className={classes.formLabel}>{mode === 'sceneAlign' ? 'Scene notes' : 'Prompt'}</Text>
        <Textarea
          className={classes.promptInput}
          placeholder={mode === 'text' ? 'Describe your model in detail...' : 'Optional guidance...'}
          minRows={6}
          autosize
          {...register('prompt')}
        />

        <Text className={classes.formLabel}>Pipeline</Text>
        <Radio.Group value={pipeline} onChange={(value) => setPipeline(value as PipelineValue)} className={classes.pipelineGroup}>
          {pipelineOptions.map((option) => (
            <Radio key={option.value} value={option.value} label={option.label} className={classes.pipelineCard} />
          ))}
        </Radio.Group>

        <Group className={classes.composerRow} justify="space-between" wrap="nowrap">
          <Tooltip label="Reset" withArrow position="top">
            <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Reset" onClick={() => reset({ prompt: '', imageUri: null })}>
              <IconPhotoUp size={16} stroke={1.6} />
            </ActionIcon>
          </Tooltip>
          <Button
            variant="subtle"
            className={classes.toggleButton}
            disabled={submitDisabled}
            loading={isSubmitting}
            onClick={handleSubmit(onSubmit)}
          >
            Queue {pipeline}
          </Button>
          <Tooltip label="Submit" withArrow position="top">
            <ActionIcon className={classes.sendButton} aria-label="Send" onClick={handleSubmit(onSubmit)} disabled={submitDisabled}>
              <IconArrowUp size={14} stroke={2} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Stack>
    </>
  );
};

export default ThreeD;
