import { create } from 'zustand';
import { createModelSlice, type ModelSlice } from './modelSlice';
import { createViewSlice, type ViewSlice } from './viewSlice';
import { createSecondaryViewSlice, type SecondaryViewState } from './secondaryViewSlice';

export type ExplorerStore = ModelSlice & ViewSlice & SecondaryViewState;

export const useExplorerStore = create<ExplorerStore>((set) => ({
  ...createModelSlice(set),
  ...createViewSlice(set),
  ...createSecondaryViewSlice(set),
}));
