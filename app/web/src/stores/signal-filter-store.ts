'use client';

import { create } from 'zustand';

interface SignalFilterState {
  symbol: string;
  status: string;
  setSymbol: (symbol: string) => void;
  setStatus: (status: string) => void;
}

export const useSignalFilterStore = create<SignalFilterState>((set) => ({
  symbol: '',
  status: '',
  setSymbol: (symbol) => set({ symbol }),
  setStatus: (status) => set({ status }),
}));
