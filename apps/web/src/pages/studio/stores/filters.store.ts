import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

import queryClient from 'query-client';

import { useSelectionStore } from './selection.store';

import type { ListParams } from './store.types';

type FiltersState = {
  params: ListParams;
  searchInput: string;
  list: 'rig' | 'three-d' | 'convert';
};

type FiltersActions = {
  setParams: (partial: Partial<ListParams>) => void;
  setSearchInput: (value: string) => void;
  setList: (value: FiltersState['list']) => void;
  setDefaults: (defaults: ListParams) => void;
  resetParams: () => void;
};

const defaultParams: ListParams = {};

export const useFiltersStore = create(
  subscribeWithSelector<FiltersState & FiltersActions>((set) => ({
  params: defaultParams,
  searchInput: '',
  list: 'three-d',
  setParams: (partial) =>
    set((state) => ({
      params: {
        ...state.params,
        ...partial,
      },
    })),
  setSearchInput: (value) => set({ searchInput: value }),
  setList: (value) => set({ list: value }),
  setDefaults: (defaults) =>
    set({
      params: defaults,
      searchInput: typeof defaults.searchValue === 'string' ? defaults.searchValue : '',
    }),
  resetParams: () =>
    set({
      params: defaultParams,
      searchInput: '',
    }),
  })),
);

type JobListKey = FiltersState['list'];

const listQueryKeyByList: Record<JobListKey, string> = {
  rig: 'autorig',
  'three-d': 'three-d-jobs',
  convert: 'convert',
};

export type FiltersListenerDeps = {
  onListChange: (list: FiltersState['list']) => void;
};

export const attachFiltersListeners = ({ onListChange }: FiltersListenerDeps) =>
  useFiltersStore.subscribe(
    (state) => state.list,
    (list) => {
      onListChange(list);
    },
    { fireImmediately: true },
  );

let unsubscribeFiltersListeners: (() => void) | null = null;

if (typeof window !== 'undefined') {
  unsubscribeFiltersListeners = attachFiltersListeners({
    onListChange: (list) => {
      queryClient.invalidateQueries({ queryKey: [listQueryKeyByList[list]] });
      useSelectionStore.getState().resetSelection();
    },
  });
}

export const disposeFiltersListeners = () => {
  if (unsubscribeFiltersListeners) {
    unsubscribeFiltersListeners();
    unsubscribeFiltersListeners = null;
  }
};
