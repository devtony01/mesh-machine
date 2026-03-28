import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

type SelectionState = {
  selectedJobId: string | null;
};

type SelectionActions = {
  setSelectedJobId: (value: string | null) => void;
  resetSelection: () => void;
};

export const useSelectionStore = create(
  subscribeWithSelector<SelectionState & SelectionActions>((set) => ({
  selectedJobId: null,
  setSelectedJobId: (value) => set({ selectedJobId: value }),
  resetSelection: () =>
    set({
      selectedJobId: null,
    }),
  })),
);
