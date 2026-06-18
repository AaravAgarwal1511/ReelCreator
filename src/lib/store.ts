import { create } from 'zustand';

import type { MediaItem, TimingMode } from './timeline';

type ReelState = {
  /** Ordered list of selected photos/videos (render order). */
  items: MediaItem[];
  /** 'auto' fits photos to 90s; 'manual' uses a fixed per-photo duration. */
  mode: TimingMode;
  /** Seconds per photo when in manual mode. */
  manualSeconds: number;

  addItems: (items: MediaItem[]) => void;
  removeItem: (id: string) => void;
  moveUp: (id: string) => void;
  moveDown: (id: string) => void;
  setMode: (mode: TimingMode) => void;
  setManualSeconds: (seconds: number) => void;
  reset: () => void;
};

function swap<T>(arr: T[], a: number, b: number): T[] {
  const next = arr.slice();
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

export const useReelStore = create<ReelState>((set) => ({
  items: [],
  mode: 'auto',
  manualSeconds: 3,

  addItems: (newItems) =>
    set((state) => {
      // de-dupe by id so re-picking the same asset doesn't add twice
      const existing = new Set(state.items.map((i) => i.id));
      const additions = newItems.filter((i) => !existing.has(i.id));
      return { items: [...state.items, ...additions] };
    }),

  removeItem: (id) =>
    set((state) => ({ items: state.items.filter((i) => i.id !== id) })),

  moveUp: (id) =>
    set((state) => {
      const idx = state.items.findIndex((i) => i.id === id);
      if (idx <= 0) return state;
      return { items: swap(state.items, idx, idx - 1) };
    }),

  moveDown: (id) =>
    set((state) => {
      const idx = state.items.findIndex((i) => i.id === id);
      if (idx === -1 || idx >= state.items.length - 1) return state;
      return { items: swap(state.items, idx, idx + 1) };
    }),

  setMode: (mode) => set({ mode }),
  setManualSeconds: (seconds) =>
    set({ manualSeconds: Number.isFinite(seconds) ? seconds : 0 }),

  reset: () => set({ items: [], mode: 'auto', manualSeconds: 3 }),
}));
