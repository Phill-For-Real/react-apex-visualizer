import { useMemo } from 'react';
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
import { useExplorerStore } from '../store/explorerStore';
import { graphToFlow, type ApexFlowNode } from './graphToFlow';
import { useElkLayout } from './useElkLayout';
import { collapseGroups } from './collapseGroups';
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

/**
 * Apex-agnostic React Flow canvas: renders whatever Graph is in the model
 * slice. Contains no Apex-specific logic - the adapter layer upstream is
 * responsible for producing the generic schema this component consumes.
 */
export function ApexFlowCanvas() {
  const graph = useExplorerStore((state) => state.graph);
  const collapsedGroups = useExplorerStore((state) => state.collapsedGroups);
  const dependencyStatus = useExplorerStore((state) => state.dependencyStatus);
  const dependencyMessage = useExplorerStore((state) => state.dependencyMessage);
  const runtimeOverlayStatus = useExplorerStore((state) => state.runtimeOverlayStatus);
  const runtimeOverlayMessage = useExplorerStore((state) => state.runtimeOverlayMessage);
  const setSelectedNodeId = useExplorerStore((state) => state.setSelectedNodeId);

  // Phase 5: hide the descendants of any collapsed loop/tryCatch/group
  // container (see collapseGroups.ts) before the graph is handed to
  // graphToFlow/useElkLayout - this is the cleanest insertion point since
  // neither React Flow nor elkjs need to know collapse state exists.
  const visibleGraph = useMemo(() => collapseGroups(graph, collapsedGroups), [graph, collapsedGroups]);

  const { nodes: flowNodes, edges: flowEdges } = useMemo(() => graphToFlow(visibleGraph), [visibleGraph]);
  const { nodes: laidOutNodes, isLayouting } = useElkLayout(flowNodes, flowEdges);

  // Phase 5 click-for-detail: clicking any node opens NodeDetailDialog.tsx
  // for it, via the view-slice selectedNodeId (see viewSlice.ts). A
  // lifted single handler on <ReactFlow> rather than a per-node-type
  // onClick, per the task's suggested approach - individual node
  // components (e.g. ExternalCallNode.tsx) that have their own click
  // behavior call stopPropagation() to opt out.
  const handleNodeClick: NodeMouseHandler<ApexFlowNode> = (_event, node) => {
    setSelectedNodeId(node.id);
  };

  if (graph.nodes.length === 0) {
    return null;
  }

  return (
    <div className="relative h-[70vh] w-full rounded-lg border border-gray-200">
      {isLayouting && (
        <div className="absolute top-2 left-2 z-10 rounded bg-white/90 px-2 py-1 text-xs text-gray-500 shadow">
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
          <Panel position="top-center">
            <NodeSearchBar />
          </Panel>
          {/* top-right, not bottom-right, so the legend doesn't overlap the
              <MiniMap /> (also bottom-right) or the dependency/runtime
              overlay status banners (top-2 right-2, outside <ReactFlow>). */}
          <Panel position="top-right">
            <NodeKindLegend />
          </Panel>
        </ReactFlow>
      </ReactFlowProvider>
      <NodeDetailDialog />
    </div>
  );
}
