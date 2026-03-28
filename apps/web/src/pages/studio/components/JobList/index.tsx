import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/router';
import {
  ActionIcon,
  Box,
  Button,
  Group,
  Loader,
  Pagination,
  Paper,
  Progress,
  Select,
  Stack,
  Text,
  TextInput,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { shallow } from 'zustand/shallow';
import {
  IconArrowsMaximize,
  IconBookmark,
  IconBookmarkFilled,
  IconFilter,
  IconFolder,
  IconLayoutGrid,
  IconSearch,
  IconSend,
  IconTrash,
  IconUpload,
} from '@tabler/icons-react';

import { jobsApi } from 'resources/jobs';
import queryClient from 'query-client';

import { JobStatus, JobType } from 'types';

import { getJobMeta, getJobProgress, getJobTitle } from 'pages/studio/job.utils';
import { useFiltersStore, useSelectionStore, useUiStore } from 'pages/studio/stores';

import classes from '../../index.module.css';

type JobsSortMode = 'newest' | 'oldest';

const DEFAULT_PAGE = 1;
const PER_PAGE = 10;

const jobsSortOptions: { value: JobsSortMode; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
];

const statusFilterOptions = [
  { value: '', label: 'All status' },
  { value: JobStatus.Queued, label: 'Queued' },
  { value: JobStatus.Running, label: 'Running' },
  { value: JobStatus.Completed, label: 'Completed' },
  { value: JobStatus.Failed, label: 'Failed' },
];

const JobList = () => {
  const router = useRouter();
  const projectId = useMemo(() => (typeof router.query.projectId === 'string' ? router.query.projectId : undefined), [router.query.projectId]);

  const { jobsViewMode, setJobsViewMode, showAdvancedFilters, setShowAdvancedFilters } = useUiStore(
    (state) => ({
      jobsViewMode: state.jobsViewMode,
      setJobsViewMode: state.setJobsViewMode,
      showAdvancedFilters: state.showAdvancedFilters,
      setShowAdvancedFilters: state.setShowAdvancedFilters,
    }),
    shallow,
  );

  const { params, setParams, searchInput, setSearchInput, list } = useFiltersStore(
    (state) => ({
      params: state.params,
      setParams: state.setParams,
      searchInput: state.searchInput,
      setSearchInput: state.setSearchInput,
      list: state.list,
    }),
    shallow,
  );

  const { selectedJobId, setSelectedJobId } = useSelectionStore(
    (state) => ({
      selectedJobId: state.selectedJobId,
      setSelectedJobId: state.setSelectedJobId,
    }),
    shallow,
  );

  const [debouncedSearch] = useDebouncedValue(searchInput, 300);

  useEffect(() => {
    if ((params.searchValue ?? '') === debouncedSearch) return;
    setParams({ searchValue: debouncedSearch, page: DEFAULT_PAGE });
  }, [debouncedSearch, params.searchValue, setParams]);

  const type = useMemo(() => {
    if (list === 'rig') return JobType.Rig;
    if (list === 'three-d') return JobType.Generate;
    return undefined;
  }, [list]);

  const listParams = useMemo(
    () => ({
      page: typeof params.page === 'number' ? params.page : DEFAULT_PAGE,
      perPage: typeof params.perPage === 'number' ? params.perPage : PER_PAGE,
      searchValue: typeof params.searchValue === 'string' ? params.searchValue : '',
      sort: params.sort ?? { createdOn: 'desc' },
      ...(projectId ? { projectId } : {}),
      ...(params.status ? { status: params.status as JobStatus } : {}),
      ...(type ? { type } : {}),
    }),
    [params, projectId, type],
  );

  const jobsQuery = jobsApi.useList(listParams);
  const jobs = jobsQuery.data?.results ?? [];
  const selectedJobQuery = jobsApi.useGet(selectedJobId ?? undefined, { enabled: Boolean(selectedJobId) });
  const updateJob = jobsApi.useUpdate();
  const deleteJob = jobsApi.useDelete();
  const jobsCount = jobsQuery.data?.count ?? 0;
  const jobsPagesCount = jobsQuery.data?.pagesCount ?? 1;
  const currentPage = typeof params.page === 'number' ? params.page : DEFAULT_PAGE;
  const jobsSortMode: JobsSortMode = params.sort?.createdOn === 'asc' ? 'oldest' : 'newest';
  const statusFilterValue = typeof params.status === 'string' ? params.status : '';

  useEffect(() => {
    if (!jobs.length) {
      setSelectedJobId(null);
      return;
    }

    const selectedExists = jobs.some((job) => job._id === selectedJobId);
    if (!selectedExists) {
      setSelectedJobId(jobs[0]._id);
    }
  }, [jobs, selectedJobId, setSelectedJobId]);

  const selectedJob = selectedJobQuery.data ?? null;

  const handleToggleBookmark = async () => {
    if (!selectedJob) return;

    await updateJob.mutateAsync({
      id: selectedJob._id,
      bookmarked: !selectedJob.bookmarked,
    });

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['jobs'] }),
      queryClient.invalidateQueries({ queryKey: ['jobs', selectedJob._id] }),
    ]);
  };

  const handleDelete = async () => {
    if (!selectedJob) return;

    await deleteJob.mutateAsync({ id: selectedJob._id });
    setSelectedJobId(null);
    await queryClient.invalidateQueries({ queryKey: ['jobs'] });
  };

  return (
    <Stack className={classes.rightPanel} gap={10}>
      <Paper className={classes.upgradeBanner} withBorder radius="md">
        <Group justify="space-between" wrap="nowrap" gap={10}>
          <Text size="xs">
            You are on a free plan. Upgrade to unlock private and priority generations, more polygon options, free retries, and much more.
          </Text>
          <Button size="compact-xs" className={classes.upgradeButton}>
            Upgrade
          </Button>
        </Group>
      </Paper>

      <Group className={classes.searchRow} gap={8} wrap="nowrap">
        <TextInput
          className={classes.searchBox}
          leftSection={<IconSearch size={15} stroke={1.8} />}
          value={searchInput}
          onChange={(event) => setSearchInput(event.currentTarget.value)}
          placeholder={list === 'convert' ? 'Search all jobs' : `Search ${list} jobs`}
        />
        <Button
          className={classes.uploadButton}
          leftSection={<IconUpload size={15} stroke={2} />}
          onClick={() => document.getElementById('studio-dropzone')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
        >
          Upload
        </Button>
      </Group>

      <Paper className={classes.filters} withBorder radius="md">
        <Group justify="space-between" wrap="nowrap" gap={6}>
          <Group className={classes.viewSwitch} gap={2} wrap="nowrap">
            <Tooltip label="List view" withArrow position="top">
              <ActionIcon
                className={jobsViewMode === 'list' ? classes.viewSwitchActive : classes.iconButton}
                variant="subtle"
                aria-label="List view"
                onClick={() => setJobsViewMode('list')}
              >
                <IconFolder size={14} stroke={1.8} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label="Grid view" withArrow position="top">
              <ActionIcon
                className={jobsViewMode === 'grid' ? classes.viewSwitchActive : classes.iconButton}
                variant="subtle"
                aria-label="Grid view"
                onClick={() => setJobsViewMode('grid')}
              >
                <IconLayoutGrid size={14} stroke={1.8} />
              </ActionIcon>
            </Tooltip>
          </Group>

          <Group className={classes.filterButtons} gap={3} wrap="nowrap">
            {[undefined, JobStatus.Queued, JobStatus.Running, JobStatus.Completed].map((status, index) => (
              <Tooltip key={index} label={status ?? 'All status'} withArrow position="top">
                <ActionIcon
                  className={classes.iconButton}
                  variant="subtle"
                  aria-label="Quick filter"
                  onClick={() => setParams({ status, page: DEFAULT_PAGE })}
                >
                  <IconArrowsMaximize size={14} stroke={1.8} />
                </ActionIcon>
              </Tooltip>
            ))}
          </Group>

          <Tooltip label="Advanced filters" withArrow position="top">
            <ActionIcon
              className={showAdvancedFilters ? classes.viewSwitchActive : classes.iconButton}
              variant="subtle"
              aria-label="Advanced filters"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
            >
              <IconFilter size={14} stroke={1.8} />
            </ActionIcon>
          </Tooltip>
        </Group>
        <Select
          className={classes.sortSelect}
          data={jobsSortOptions}
          value={jobsSortMode}
          onChange={(value) =>
            setParams({ sort: { createdOn: value === 'oldest' ? 'asc' : 'desc' }, page: DEFAULT_PAGE })
          }
          size="xs"
          allowDeselect={false}
          aria-label="Sort jobs"
        />
        {showAdvancedFilters && (
          <Group className={classes.filtersRow} gap={6} wrap="nowrap">
            <Select
              className={classes.filterSelect}
              data={statusFilterOptions}
              value={statusFilterValue}
              onChange={(value) => setParams({ status: (value || undefined) as JobStatus | undefined, page: DEFAULT_PAGE })}
              size="xs"
              placeholder="Status"
              allowDeselect={false}
            />
          </Group>
        )}
      </Paper>

      <Paper className={classes.selectionCard} withBorder radius="md">
        <Text size="xs">{selectedJob ? `${getJobTitle(selectedJob)} selected.` : 'No job selected.'}</Text>
        <Group className={classes.selectionActions} gap={6} wrap="nowrap">
          <ActionIcon
            variant="default"
            aria-label="Bookmark"
            disabled={!selectedJob || updateJob.isPending}
            onClick={() => void handleToggleBookmark()}
          >
            {selectedJob?.bookmarked ? <IconBookmarkFilled size={14} stroke={1.8} /> : <IconBookmark size={14} stroke={1.8} />}
          </ActionIcon>
          <ActionIcon
            variant="default"
            aria-label="Delete"
            disabled={!selectedJob || deleteJob.isPending}
            onClick={() => void handleDelete()}
          >
            <IconTrash size={14} stroke={1.8} />
          </ActionIcon>
        </Group>
      </Paper>

      <Paper className={classes.assetsViewport} withBorder radius="md">
        <Box className={classes.assetsViewportContent}>
          {jobsQuery.isLoading || jobsQuery.isFetching ? (
            <Stack className={classes.assetsPlaceholder} align="center" justify="center" gap={8}>
              <Loader size="sm" />
              <Text size="xs">Loading jobs...</Text>
            </Stack>
          ) : jobsQuery.isError ? (
            <Stack className={classes.assetsPlaceholder} align="center" justify="center" gap={8}>
              <IconSend size={14} stroke={1.8} />
              <Text size="xs">Could not load jobs. Please refresh.</Text>
            </Stack>
          ) : jobs.length ? (
            jobsViewMode === 'list' ? (
              <Stack className={classes.jobsList} gap={6}>
                {jobs.map((job) => {
                  const progress = getJobProgress(job);
                  const active = selectedJobId === job._id;

                  return (
                    <UnstyledButton
                      key={job._id}
                      className={`${classes.jobRow} ${active ? classes.jobRowActive : ''}`}
                      onClick={() => setSelectedJobId(job._id)}
                    >
                      <Group justify="space-between" align="flex-start" wrap="nowrap" gap={8}>
                        <Box>
                          <Text className={classes.jobTitle}>{getJobTitle(job)}</Text>
                          <Text className={classes.jobMeta}>{getJobMeta(job)}</Text>
                          {progress !== null && <Progress className={classes.jobProgress} value={progress} size="xs" />}
                        </Box>
                        <Group gap={6} wrap="nowrap">
                          {job.bookmarked ? <IconBookmarkFilled size={14} stroke={1.8} /> : null}
                          <Text className={classes.jobStatus}>{job.status}</Text>
                        </Group>
                      </Group>
                    </UnstyledButton>
                  );
                })}
              </Stack>
            ) : (
              <Box className={classes.jobsGrid}>
                {jobs.map((job) => {
                  const progress = getJobProgress(job);
                  const active = selectedJobId === job._id;

                  return (
                    <UnstyledButton
                      key={job._id}
                      className={`${classes.jobCard} ${active ? classes.jobCardActive : ''}`}
                      onClick={() => setSelectedJobId(job._id)}
                    >
                      <Text className={classes.jobTitle}>{getJobTitle(job)}</Text>
                      <Text className={classes.jobMeta}>{getJobMeta(job)}</Text>
                      {progress !== null && <Progress className={classes.jobProgress} value={progress} size="xs" />}
                      <Group gap={6} wrap="nowrap" justify="space-between">
                        {job.bookmarked ? <IconBookmarkFilled size={14} stroke={1.8} /> : <span />}
                        <Text className={classes.jobStatus}>{job.status}</Text>
                      </Group>
                    </UnstyledButton>
                  );
                })}
              </Box>
            )
          ) : (
            <Stack className={classes.assetsPlaceholder} align="center" justify="center" gap={8}>
              <Text size="xs">No jobs yet.</Text>
            </Stack>
          )}
        </Box>

        <Paper className={classes.floatingPagination} shadow="none">
          <Group justify="space-between" wrap="nowrap">
            <Text size="xs">{jobsCount} results</Text>
            <Pagination total={Math.max(1, jobsPagesCount)} value={currentPage} onChange={(page) => setParams({ page })} size="sm" />
          </Group>
        </Paper>
      </Paper>
    </Stack>
  );
};

export default JobList;
