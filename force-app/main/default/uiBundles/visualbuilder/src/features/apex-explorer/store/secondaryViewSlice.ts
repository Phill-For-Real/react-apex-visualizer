import type { Graph } from '../model/graph';
import type { ParseError } from '../parsing/types';

export interface SecondaryViewState {
  secondaryGraph: Graph;
  secondarySourceText: string;
  secondaryParseErrors: ParseError[];
  secondaryIsOpen: boolean;
  secondaryLoading: boolean;
  secondaryError: string | null;
  setSecondaryGraph: (graph: Graph) => void;
  setSecondarySourceText: (sourceText: string) => void;
  setSecondaryParseErrors: (errors: ParseError[]) => void;
  setSecondaryIsOpen: (isOpen: boolean) => void;
  setSecondaryLoading: (loading: boolean) => void;
  setSecondaryError: (error: string | null) => void;
  closeSecondaryPanel: () => void;
}

export const createSecondaryViewSlice = (
  set: (fn: (state: SecondaryViewState) => Partial<SecondaryViewState>) => void
): SecondaryViewState => ({
  secondaryGraph: { nodes: [], edges: [] },
  secondarySourceText: '',
  secondaryParseErrors: [],
  secondaryIsOpen: false,
  secondaryLoading: false,
  secondaryError: null,
  setSecondaryGraph: (secondaryGraph) => set(() => ({ secondaryGraph })),
  setSecondarySourceText: (secondarySourceText) => set(() => ({ secondarySourceText })),
  setSecondaryParseErrors: (secondaryParseErrors) => set(() => ({ secondaryParseErrors })),
  setSecondaryIsOpen: (secondaryIsOpen) => set(() => ({ secondaryIsOpen })),
  setSecondaryLoading: (secondaryLoading) => set(() => ({ secondaryLoading })),
  setSecondaryError: (secondaryError) => set(() => ({ secondaryError })),
  closeSecondaryPanel: () =>
    set(() => ({
      secondaryIsOpen: false,
      secondaryGraph: { nodes: [], edges: [] },
      secondarySourceText: '',
      secondaryParseErrors: [],
      secondaryError: null,
    })),
});
