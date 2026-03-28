import { create } from 'zustand';

type ViewerState = {
  viewerLoading: boolean;
  viewerLoadFailed: boolean;
};

type ViewerActions = {
  setViewerLoading: (value: boolean) => void;
  setViewerLoadFailed: (value: boolean) => void;
  resetViewerState: () => void;
};

export const useViewerStore = create<ViewerState & ViewerActions>((set) => ({
  viewerLoading: true,
  viewerLoadFailed: false,
  setViewerLoading: (value) => set({ viewerLoading: value }),
  setViewerLoadFailed: (value) => set({ viewerLoadFailed: value }),
  resetViewerState: () =>
    set({
      viewerLoading: false,
      viewerLoadFailed: false,
    }),
}));
