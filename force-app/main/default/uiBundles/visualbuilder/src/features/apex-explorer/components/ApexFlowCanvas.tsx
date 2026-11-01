import { useMemo } from 'react';
import { Background, Controls, MiniMap, ReactFlow, type NodeTypes } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useExplorerStore } from '../store/explorerStore';
import { graphToFlow } from './graphToFlow';
import { useElkLayout } from './useElkLayout';
import { ProcessNode } from './ProcessNode';
import { StepNode } from './StepNode';
import { DecisionNode } from './DecisionNode';
import { DataOperationNode } from './DataOperationNode';
import { ExternalCallNode } from './ExternalCallNode';
import { LoopGroupNode } from './LoopGroupNode';
import { TryCatchGroupNode } from './TryCatchGroupNode';
import { GenericGroupNode } from './GenericGroupNode';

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
  const dependencyStatus = useExplorerStore((state) => state.dependencyStatus);
  const dependencyMessage = useExplorerStore((state) => state.dependencyMessage);
  const runtimeOverlayStatus = useExplorerStore((state) => state.runtimeOverlayStatus);
  const runtimeOverlayMessage = useExplorerStore((state) => state.runtimeOverlayMessage);

  const { nodes: flowNodes, edges: flowEdges } = useMemo(() => graphToFlow(graph), [graph]);
  const { nodes: laidOutNodes, isLayouting } = useElkLayout(flowNodes, flowEdges);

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
      <ReactFlow nodes={laidOutNodes} edges={flowEdges} nodeTypes={nodeTypes} fitView>
        <Background />
        <Controls />
        <MiniMap />
      </ReactFlow>
    </div>
  );
}
