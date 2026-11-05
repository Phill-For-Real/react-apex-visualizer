import { useMemo } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  Background,
  Controls,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  type NodeMouseHandler,
  type NodeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { Graph } from '../model/graph';
import { useExplorerStore } from '../store/explorerStore';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';
import { graphToFlow, type ApexFlowNode } from './graphToFlow';
import { useElkLayout } from './useElkLayout';
import { collapseGroups, getCollapsibleNodeIds } from './collapseGroups';
import { sortMethodNodes } from './sortMethodNodes';
import { ProcessNode } from './ProcessNode';
import { StepNode } from './StepNode';
import { DecisionNode } from './DecisionNode';
import { DataOperationNode } from './DataOperationNode';
import { ExternalCallNode } from './ExternalCallNode';
import { LoopGroupNode } from './LoopGroupNode';
import { TryCatchGroupNode } from './TryCatchGroupNode';
import { GenericGroupNode } from './GenericGroupNode';
import { NodeKindLegend } from './NodeKindLegend';
import { NodeSearchBar } from './NodeSearchBar';
import { NodeDetailDialog } from './NodeDetailDialog';
import { Button } from '@/components/ui/button';
import { MethodSortControl } from './MethodSortControl';

const nodeTypes: NodeTypes = {
  processNode: ProcessNode,
  stepNode: StepNode,
  decisionNode: DecisionNode,
  dataOperationNode: DataOperationNode,
  externalCallNode: ExternalCallNode,
  loopGroupNode: LoopGroupNode,
  tryCatchGroupNode: TryCatchGroupNode,
  groupNode: GenericGroupNode,
};

interface ApexFlowCanvasProps {
  /**
   * If provided, renders this graph instead of reading from the global store.
   * Used by the secondary comparison panel. If not provided, reads from the
   * primary view's model slice.
   */
  graph?: Graph;
  /**
   * Whether this is a secondary/read-only instance. When true, the
   * node-detail dialog and search bar are hidden since they depend on
   * global view state (selectedNodeId, searchQuery).
   */
  isSecondary?: boolean;
}

/**
 * Toolbar for bulk collapse/expand operations on all container nodes.
 * Displayed inside a ReactFlow Panel to follow the same overlay pattern
 * as NodeSearchBar and NodeKindLegend.
 */
function CollapseToolbar() {
  const graph = useExplorerStore((state) => state.graph);
  const collapseAllGroups = useExplorerStore((state) => state.collapseAllGroups);
  const expandAllGroups = useExplorerStore((state) => state.expandAllGroups);

  const collapsibleIds = useMemo(() => getCollapsibleNodeIds(graph), [graph]);
  const hasCollapsible = collapsibleIds.length > 0;

  return (
    <div className="flex gap-2 rounded bg-white/95 px-2 py-1.5 shadow">
      <Button
        variant="outline"
        size="sm"
        onClick={() => collapseAllGroups(collapsibleIds)}
        disabled={!hasCollapsible}
        title={hasCollapsible ? 'Collapse all groups' : 'No groups to collapse'}
        aria-label="Collapse all groups"
        className="gap-1 text-xs"
      >
        <ChevronUp className="h-3 w-3" />
        Collapse all
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={() => expandAllGroups()}
        disabled={!hasCollapsible}
        title={hasCollapsible ? 'Expand all groups' : 'No groups to expand'}
        aria-label="Expand all groups"
        className="gap-1 text-xs"
      >
        <ChevronDown className="h-3 w-3" />
        Expand all
      </Button>
    </div>
  );
}

/**
 * Apex-agnostic React Flow canvas: renders either a provided Graph prop or
 * the graph from the primary model slice. Contains no Apex-specific logic -
 * the adapter layer upstream is responsible for producing the generic schema
 * this component consumes.
 */
export function ApexFlowCanvas({ graph: providedGraph, isSecondary = false }: ApexFlowCanvasProps = {}) {
  const storeGraph = useExplorerStore((state) => state.graph);
  const graph = providedGraph ?? storeGraph;

  const collapsedGroups = useExplorerStore((state) => state.collapsedGroups);
  const methodSortMode = useExplorerStore((state) => state.methodSortMode);
  const dependencyStatus = useExplorerStore((state) => state.dependencyStatus);
  const dependencyMessage = useExplorerStore((state) => state.dependencyMessage);
  const runtimeOverlayStatus = useExplorerStore((state) => state.runtimeOverlayStatus);
  const runtimeOverlayMessage = useExplorerStore((state) => state.runtimeOverlayMessage);
  const setSelectedNodeId = useExplorerStore((state) => state.setSelectedNodeId);
  const navigationStack = useExplorerStore((state) => state.navigationStack);
  const popFromNavigationStack = useExplorerStore((state) => state.popFromNavigationStack);
  const { loadComponent } = useApexComponentLoader();

  // Phase 5: hide the descendants of any collapsed loop/tryCatch/group
  // container (see collapseGroups.ts) before the graph is handed to
  // graphToFlow/useElkLayout - this is the cleanest insertion point since
  // neither React Flow nor elkjs need to know collapse state exists.
  const visibleGraph = useMemo(() => collapseGroups(graph, collapsedGroups), [graph, collapsedGroups]);

  // Re-order method nodes according to the selected sort mode before rendering.
  // Like collapseGroups, this is a pure transformation applied after collapse
  // but before graphToFlow/layout, so the underlying graph is never mutated.
  const sortedGraph = useMemo(() => sortMethodNodes(visibleGraph, methodSortMode), [visibleGraph, methodSortMode]);

  const { nodes: flowNodes, edges: flowEdges } = useMemo(() => graphToFlow(sortedGraph), [sortedGraph]);
  const { nodes: laidOutNodes, isLayouting } = useElkLayout(flowNodes, flowEdges);

  // Phase 5 click-for-detail: clicking any node opens NodeDetailDialog.tsx
  // for it, via the view-slice selectedNodeId (see viewSlice.ts). A
  // lifted single handler on <ReactFlow> rather than a per-node-type
  // onClick, per the task's suggested approach - individual node
  // components (e.g. ExternalCallNode.tsx) that have their own click
  // behavior call stopPropagation() to opt out.
  // In secondary mode, suppress node clicks since the dialog is global state.
  const handleNodeClick: NodeMouseHandler<ApexFlowNode> = (_event, node) => {
    if (!isSecondary) {
      setSelectedNodeId(node.id);
    }
  };

  const handleBackClick = () => {
    const previousComponent = popFromNavigationStack();
    if (previousComponent) {
      void loadComponent(previousComponent);
    }
  };

  if (graph.nodes.length === 0) {
    return null;
  }

  return (
    <div className="relative h-[70vh] w-full rounded-lg border border-gray-200">
      {navigationStack.length > 0 && (
        <Button
          onClick={handleBackClick}
          variant="outline"
          size="sm"
          className="absolute left-2 top-2 z-10 gap-2"
          title="Go back to previous component"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
      )}
      {isLayouting && (
        <div className="absolute top-2 left-14 z-10 rounded bg-white/90 px-2 py-1 text-xs text-gray-500 shadow">
          Laying out…
        </div>
      )}
      {dependencyStatus === 'loading' && (
        <div className="absolute top-2 right-2 z-10 rounded bg-white/90 px-2 py-1 text-xs text-gray-500 shadow">
          Loading cross-component dependencies…
        </div>
      )}
      {dependencyStatus === 'unavailable' && (
        <div
          className="absolute top-2 right-2 z-10 max-w-xs rounded bg-amber-50 px-2 py-1 text-xs text-amber-700 shadow"
          title={dependencyMessage ?? undefined}
        >
          No dependency data available for this component.
        </div>
      )}
      {runtimeOverlayStatus === 'loading' && (
        <div className="absolute top-2 right-2 z-10 rounded bg-white/90 px-2 py-1 text-xs text-gray-500 shadow">
          Applying debug log overlay…
        </div>
      )}
      {runtimeOverlayStatus === 'unavailable' && (
        <div
          className="absolute top-2 right-2 z-10 max-w-xs rounded bg-amber-50 px-2 py-1 text-xs text-amber-700 shadow"
          title={runtimeOverlayMessage ?? undefined}
        >
          Runtime overlay unavailable for the selected log.
        </div>
      )}
      <ReactFlowProvider>
        <ReactFlow
          nodes={laidOutNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onNodeClick={handleNodeClick}
          fitView
        >
          <Background />
          <Controls />
          <MiniMap />
          {!isSecondary && (
            <Panel position="top-left">
              <CollapseToolbar />
            </Panel>
          )}
          {!isSecondary && (
            <Panel position="top-center">
              <NodeSearchBar />
            </Panel>
          )}
          {/* top-right, not bottom-right, so the legend doesn't overlap the
              <MiniMap /> (also bottom-right) or the dependency/runtime
              overlay status banners (top-2 right-2, outside <ReactFlow>). */}
          <Panel position="top-right">
            <div className="flex flex-col gap-2">
              <MethodSortControl />
              <NodeKindLegend />
            </div>
          </Panel>
        </ReactFlow>
      </ReactFlowProvider>
      {!isSecondary && <NodeDetailDialog />}
    </div>
  );
}
