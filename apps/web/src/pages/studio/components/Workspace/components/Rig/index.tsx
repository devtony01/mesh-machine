import { useMemo, useState } from 'react';
import { useRouter } from 'next/router';
import { ActionIcon, Button, Group, SegmentedControl, Stack, Text, Textarea, Tooltip } from '@mantine/core';
import { Dropzone } from '@mantine/dropzone';
import { showNotification } from '@mantine/notifications';
import { IconArrowUp, IconBook, IconBulb, IconPhotoUp, IconRefresh } from '@tabler/icons-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { modalApi } from 'resources/modal';

import { handleApiError, handleDropzoneError } from 'utils';

import queryClient from 'query-client';

import { JOB_MESH, JOB_TEXTURE } from 'app-constants';
import { ApiError } from 'types';

import { useSelectionStore } from 'pages/studio/stores';

import classes from './index.module.css';

type RigMode = 'unirig' | 'puppeteer';

const formSchema = z.object({
  meshUri: z.string().url('Mesh is required.'),
  prompt: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const Rig = () => {
  const router = useRouter();
  const projectId = useMemo(() => (typeof router.query.projectId === 'string' ? router.query.projectId : undefined), [router.query.projectId]);
  const setSelectedJobId = useSelectionStore((state) => state.setSelectedJobId);
  const [mode, setMode] = useState<RigMode>('puppeteer');
  const [textureUris, setTextureUris] = useState<string[]>([]);

  const methods = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      meshUri: '',
      prompt: '',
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

  const meshUri = watch('meshUri');

  const meshUpload = modalApi.useUploadMedia({ projectId, pipeline: mode, field: 'mesh' });
  const textureUpload = modalApi.useUploadMedia({ projectId, pipeline: mode, field: 'texture' });
  const unirig = modalApi.useUnirig();
  const puppeteer = modalApi.usePuppeteer();

  const isUploading = meshUpload.isPending || textureUpload.isPending;
  const isSubmitting = unirig.isPending || puppeteer.isPending;

  const handleMeshUpload = async (file: File) => {
    try {
      const response = await meshUpload.mutateAsync({ file });
      const [uri] = response.uris;
      if (!uri) return;
      setValue('meshUri', uri, { shouldDirty: true, shouldValidate: true });
      clearErrors('meshUri');
    } catch (error) {
      handleApiError(error as ApiError, setError);
    }
  };

  const handleTextureUpload = async (files: File[]) => {
    try {
      const uploads = await Promise.all(files.map((file) => textureUpload.mutateAsync({ file })));
      const uris = uploads.flatMap((item) => item.uris);
      setTextureUris((current) => [...current, ...uris]);
    } catch (error) {
      handleApiError(error as ApiError, setError);
    }
  };

  const onSubmit = async (values: FormValues) => {
    try {
      const request = {
        meshUri: values.meshUri,
        textureUris: textureUris.length ? textureUris : undefined,
        metadata: values.prompt?.trim() ? { prompt: values.prompt.trim() } : undefined,
        projectId,
      };

      const job =
        mode === 'unirig'
          ? await unirig.mutateAsync(request)
          : await puppeteer.mutateAsync(request);

      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      setSelectedJobId(job._id);
      showNotification({
        title: 'Job submitted',
        message: `${mode === 'unirig' ? 'Unirig' : 'Puppeteer'} was queued successfully.`,
        color: 'green',
      });
      reset({ meshUri: '', prompt: '' });
      setTextureUris([]);
    } catch (error) {
      handleApiError(error as ApiError, setError);
    }
  };

  return (
    <>
      <Stack className={classes.segmentedRow}>
        <SegmentedControl
          fullWidth
          value={mode}
          onChange={(value) => setMode(value as RigMode)}
          data={[
            { value: 'puppeteer', label: 'Puppeteer' },
            { value: 'unirig', label: 'Unirig' },
          ]}
          classNames={{
            root: classes.modeSegmentedRoot,
            control: classes.modeSegmentedControl,
            indicator: classes.modeSegmentedIndicator,
            label: classes.modeSegmentedLabel,
          }}
        />
      </Stack>

      <Stack className={classes.formArea} gap={10}>
        <Group className={classes.formRow} justify="space-between" wrap="nowrap">
          <Text className={classes.formLabel}>Mesh upload</Text>
          <Group className={classes.formActions} gap={4} wrap="nowrap">
            <Tooltip label="Reset" withArrow position="top">
              <ActionIcon className={classes.iconButton} variant="subtle" aria-label="Reset" onClick={() => { reset(); setTextureUris([]); }}>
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
          id="studio-dropzone"
          accept={JOB_MESH.ACCEPTED_FILE_TYPES}
          maxSize={JOB_MESH.MAX_FILE_SIZE}
          onDrop={async ([file]) => {
            if (file) await handleMeshUpload(file);
          }}
          onReject={handleDropzoneError}
          multiple={false}
          className={classes.uploadArea}
          disabled={isUploading || isSubmitting}
        >
          <Stack className={classes.uploadAreaInner} gap={8} align="center">
            <IconPhotoUp size={22} stroke={1.7} />
            <Text size="sm">{meshUri ? 'Mesh uploaded' : 'Upload source mesh'}</Text>
          </Stack>
        </Dropzone>
        {errors.meshUri?.message && <Text size="xs" c="red.6">{errors.meshUri.message}</Text>}

        <Text className={classes.formLabel}>Textures (optional)</Text>
        <Dropzone
          accept={JOB_TEXTURE.ACCEPTED_FILE_TYPES}
          maxSize={JOB_TEXTURE.MAX_FILE_SIZE}
          onDrop={handleTextureUpload}
          onReject={handleDropzoneError}
          multiple
          className={classes.uploadArea}
          disabled={isUploading || isSubmitting}
        >
          <Stack className={classes.uploadAreaInner} gap={8} align="center">
            <IconPhotoUp size={22} stroke={1.7} />
            <Text size="sm">{textureUris.length ? `${textureUris.length} texture(s) uploaded` : 'Upload textures if needed'}</Text>
          </Stack>
        </Dropzone>

        <Text className={classes.formLabel}>Notes</Text>
        <Textarea
          className={classes.promptInput}
          placeholder="Optional rigging notes..."
          minRows={6}
          autosize
          {...register('prompt')}
        />

        <Group className={classes.composerRow} justify="space-between" wrap="nowrap">
          <Button
            variant="subtle"
            className={classes.toggleButton}
            disabled={!meshUri || isUploading || isSubmitting}
            loading={isSubmitting}
            onClick={handleSubmit(onSubmit)}
          >
            Queue {mode === 'unirig' ? 'Unirig' : 'Puppeteer'}
          </Button>
          <Tooltip label="Submit" withArrow position="top">
            <ActionIcon
              className={classes.sendButton}
              aria-label="Send"
              onClick={handleSubmit(onSubmit)}
              disabled={!meshUri || isUploading || isSubmitting}
            >
              <IconArrowUp size={14} stroke={2} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </Stack>
    </>
  );
};

export default Rig;
