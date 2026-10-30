import { create } from 'zustand';
import { createModelSlice, type ModelSlice } from './modelSlice';
import { createViewSlice, type ViewSlice } from './viewSlice';

export type ExplorerStore = ModelSlice & ViewSlice;

export const useExplorerStore = create<ExplorerStore>((set) => ({
  ...createModelSlice(set),
  ...createViewSlice(set),
}));
