import type { Graph } from '../model/graph';
import type { ParseError } from '../parsing/types';

export interface ModelSlice {
  graph: Graph;
  parseErrors: ParseError[];
  setGraph: (graph: Graph) => void;
  setParseErrors: (errors: ParseError[]) => void;
}

export const createModelSlice = (
  set: (fn: (state: ModelSlice) => Partial<ModelSlice>) => void
): ModelSlice => ({
  graph: { nodes: [], edges: [] },
  parseErrors: [],
  setGraph: (graph) => set(() => ({ graph })),
  setParseErrors: (parseErrors) => set(() => ({ parseErrors })),
});
