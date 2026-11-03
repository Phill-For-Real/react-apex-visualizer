import { useReactFlow } from '@xyflow/react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useExplorerStore } from '../store/explorerStore';
import type { ApexFlowNode } from './graphToFlow';

/**
 * Phase 5 find-by-name search: a case-insensitive substring match on each
 * node's label (GraphNode.label - exact fuzzy-match scoring is explicitly
 * out of scope per the task). Must be rendered as a child of <ReactFlow>
 * (e.g. via its <Panel> component) so useReactFlow() resolves - ReactFlow
 * provides its context internally to whatever it renders as children, it
 * is not available to siblings outside the <ReactFlow> element.
 *
 * `searchQuery` lives in the view slice (store/viewSlice.ts) since it's
 * transient UI state, not data derived from code - matching highlighting
 * (see graphToFlow.ts/ApexNodeShell.tsx's consumption of this) is read
 * directly off that same query string rather than duplicated state here.
 */
export function NodeSearchBar() {
  const searchQuery = useExplorerStore((state) => state.searchQuery);
  const setSearchQuery = useExplorerStore((state) => state.setSearchQuery);
  const reactFlow = useReactFlow<ApexFlowNode>();

  const handleChange = (value: string) => {
    setSearchQuery(value);
    if (value.trim().length === 0) return;

    const query = value.trim().toLowerCase();
    const match = reactFlow.getNodes().find((n) => n.data.graphNode.label.toLowerCase().includes(query));
    if (!match) return;

    // Use the internal node's `internals.positionAbsolute` (resolved
    // relative to the flow's root, unlike `match.position`, which is
    // parent-relative for anything nested inside a loop/tryCatch/group
    // sub-flow) so panning lands on the correct spot even for a deeply
    // nested match.
    const internalNode = reactFlow.getInternalNode(match.id);
    const absolutePosition = internalNode?.internals.positionAbsolute ?? match.position;
    const width = internalNode?.measured?.width ?? match.width ?? 0;
    const height = internalNode?.measured?.height ?? match.height ?? 0;

    void reactFlow.setCenter(absolutePosition.x + width / 2, absolutePosition.y + height / 2, {
      zoom: 1,
      duration: 400,
    });
  };

  return (
    <div className="relative w-56">
      <Search className="pointer-events-none absolute top-1/2 left-2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
      <Input
        value={searchQuery}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Find node by name…"
        className="h-8 bg-white/95 pl-7 text-xs shadow"
      />
    </div>
  );
}
