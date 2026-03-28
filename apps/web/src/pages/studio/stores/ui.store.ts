import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

import { useFiltersStore } from './filters.store';

type UiState = {
  workspace: 'rig' | 'three-d' | 'convert';
  navbarOpened: boolean;
  jobsViewMode: 'list' | 'grid';
  showAdvancedFilters: boolean;
};

type UiActions = {
  setWorkspace: (workspace: UiState['workspace']) => void;
  toggleNavbar: () => void;
  openNavbar: () => void;
  closeNavbar: () => void;
  setJobsViewMode: (mode: 'list' | 'grid') => void;
  setShowAdvancedFilters: (value: boolean) => void;
};

export const useUiStore = create(
  subscribeWithSelector<UiState & UiActions>((set) => ({
  workspace: 'three-d',
  navbarOpened: false,
  jobsViewMode: 'list',
  showAdvancedFilters: true,
  setWorkspace: (workspace) => set({ workspace }),
  toggleNavbar: () => set((state) => ({ navbarOpened: !state.navbarOpened })),
  openNavbar: () => set({ navbarOpened: true }),
  closeNavbar: () => set({ navbarOpened: false }),
  setJobsViewMode: (mode) => set({ jobsViewMode: mode }),
  setShowAdvancedFilters: (value) => set({ showAdvancedFilters: value }),
  })),
);

export type UiListenerDeps = {
  onWorkspaceChange: (workspace: UiState['workspace']) => void;
};

export const attachUiListeners = ({ onWorkspaceChange }: UiListenerDeps) =>
  useUiStore.subscribe(
    (state) => state.workspace,
    (workspace) => {
      onWorkspaceChange(workspace);
    },
    { fireImmediately: true },
  );

let unsubscribeUiListeners: (() => void) | null = null;

if (typeof window !== 'undefined') {
  unsubscribeUiListeners = attachUiListeners({
    onWorkspaceChange: (workspace) => {
      const list = workspace === 'three-d' ? 'three-d' : workspace;
      useFiltersStore.getState().setList(list);
    },
  });
}

export const disposeUiListeners = () => {
  if (unsubscribeUiListeners) {
    unsubscribeUiListeners();
    unsubscribeUiListeners = null;
  }
};
