import type { Graph } from '../model/graph';
import type { ParseError } from '../parsing/types';

export interface ModelSlice {
  graph: Graph;
  parseErrors: ParseError[];
  /**
   * The raw Apex source text that produced `graph` - kept alongside the
   * graph (not the view slice) because it's input data the current model
   * was derived from, replaced wholesale on every reparse/re-load exactly
   * like `graph` itself (see docs/design.md section 6). Needed by the
   * Phase 5 node detail dialog (NodeDetailDialog.tsx) to slice out a
   * node's exact original source text by sourceRef.startLine/endLine,
   * rather than showing only the one-line label already on the node.
   */
  sourceText: string;
  setGraph: (graph: Graph) => void;
  setParseErrors: (errors: ParseError[]) => void;
  setSourceText: (sourceText: string) => void;
}

export const createModelSlice = (
  set: (fn: (state: ModelSlice) => Partial<ModelSlice>) => void
): ModelSlice => ({
  graph: { nodes: [], edges: [] },
  parseErrors: [],
  sourceText: '',
  setGraph: (graph) => set(() => ({ graph })),
  setParseErrors: (parseErrors) => set(() => ({ parseErrors })),
  setSourceText: (sourceText) => set(() => ({ sourceText })),
});
