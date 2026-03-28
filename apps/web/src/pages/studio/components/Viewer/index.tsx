import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { Box, Loader, Progress, Stack, Text } from '@mantine/core';

import { jobsApi } from 'resources/jobs';

import { useSelectionStore, useViewerStore } from 'pages/studio/stores';
import { getJobModelUrl, getJobProgress, getJobStage, getJobTitle, isJobPending } from 'pages/studio/job.utils';

import classes from '../../index.module.css';

const StudioModelViewer = dynamic(() => import('components/ModelViewer'), { ssr: false });
const PLACEHOLDER_GLB = 'https://modelviewer.dev/shared-assets/models/Astronaut.glb';

const Viewer = () => {
  const selectedJobId = useSelectionStore((state) => state.selectedJobId);
  const { data: job } = jobsApi.useGet(selectedJobId ?? undefined, { enabled: Boolean(selectedJobId) });
  const { viewerLoading, viewerLoadFailed, setViewerLoading, setViewerLoadFailed } = useViewerStore((state) => ({
    viewerLoading: state.viewerLoading,
    viewerLoadFailed: state.viewerLoadFailed,
    setViewerLoading: state.setViewerLoading,
    setViewerLoadFailed: state.setViewerLoadFailed,
  }));
  const timeoutRef = useRef<number | null>(null);

  const modelUrl = getJobModelUrl(job);
  const title = job ? getJobTitle(job) : null;
  const progress = job ? getJobProgress(job) : null;
  const stage = job ? getJobStage(job) : null;
  const pending = isJobPending(job);

  useEffect(() => {
    setViewerLoadFailed(false);
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    if (!modelUrl) {
      setViewerLoading(false);
      return;
    }

    setViewerLoading(true);
    timeoutRef.current = window.setTimeout(() => {
      setViewerLoadFailed(true);
      setViewerLoading(false);
      timeoutRef.current = null;
    }, 12000);

    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [modelUrl, setViewerLoadFailed, setViewerLoading]);

  const handleReady = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setViewerLoadFailed(false);
    setViewerLoading(false);
  };

  const handleError = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setViewerLoadFailed(true);
    setViewerLoading(false);
  };

  const viewerUrl = modelUrl && !viewerLoadFailed ? modelUrl : PLACEHOLDER_GLB;
  const hasJob = Boolean(job);
  const hasModel = Boolean(modelUrl && !viewerLoadFailed);

  return (
    <Box className={classes.viewerFrame}>
      {hasJob ? (
        <>
          <Box className={classes.modelViewerContainer}>
            {viewerLoading && hasModel && (
              <Stack className={classes.viewerLoader} align="center" justify="center" gap={8}>
                <Loader size="sm" />
                <Text size="xs">Loading {title}</Text>
              </Stack>
            )}
            <StudioModelViewer glbUrl={viewerUrl} onReady={handleReady} onError={hasModel ? handleError : undefined} />
          </Box>
          {!hasModel && (
            <Stack className={`${classes.viewerEmpty} ${classes.viewerOverlay ?? ''}`.trim()} align="center" justify="center" gap={12}>
              {pending ? <Loader size="sm" /> : null}
              <Text component="h2" className={classes.viewerTitle}>
                {title}
              </Text>
              <Text className={classes.viewerText}>
                {viewerLoadFailed
                  ? 'Model preview could not be loaded for this job.'
                  : pending
                    ? `${job?.status ?? 'running'}${progress !== null ? ` (${progress}%)` : ''}${stage ? ` · ${stage}` : ''}`
                    : job?.error ?? 'No model preview is available for this job yet.'}
              </Text>
              {progress !== null && <Progress value={progress} size="sm" w="100%" maw={360} />}
            </Stack>
          )}
        </>
      ) : (
        <Box className={classes.modelViewerContainer}>
          <StudioModelViewer glbUrl={PLACEHOLDER_GLB} onReady={handleReady} />
          <Stack className={`${classes.viewerEmpty} ${classes.viewerOverlay ?? ''}`.trim()} align="center" justify="flex-end" gap={8} pb={28}>
            <Text component="h2" className={classes.viewerTitle}>
              Ready to create?
            </Text>
            <Text className={classes.viewerText}>
              Select or submit a job to preview its current output in the viewer.
            </Text>
          </Stack>
        </Box>
      )}
    </Box>
  );
};

export default Viewer;
