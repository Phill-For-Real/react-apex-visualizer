import type { Edge as FlowEdge, Node as FlowNode } from '@xyflow/react';
import type { Graph, GraphNode, NodeKind } from '../model/graph';

export type ApexFlowNode = FlowNode<{ graphNode: GraphNode }, FlowNodeType>;
export type ApexFlowEdge = FlowEdge;

export type FlowNodeType =
  | 'processNode'
  | 'stepNode'
  | 'decisionNode'
  | 'loopGroupNode'
  | 'tryCatchGroupNode'
  | 'dataOperationNode'
  | 'externalCallNode'
  | 'groupNode';

const NODE_KIND_TO_FLOW_TYPE: Record<NodeKind, FlowNodeType> = {
  process: 'processNode',
  step: 'stepNode',
  decision: 'decisionNode',
  loop: 'loopGroupNode',
  tryCatch: 'tryCatchGroupNode',
  dataOperation: 'dataOperationNode',
  externalCall: 'externalCallNode',
  group: 'groupNode',
};

const CONTAINER_KINDS = new Set<NodeKind>(['loop', 'tryCatch', 'group']);

/**
 * Converts the generic Graph schema into React Flow's node/edge shape.
 * Container nodes (loop, tryCatch, group) become parents via parentId, so
 * React Flow renders them as subflows per its "Sub Flows" feature.
 */
export function graphToFlow(graph: Graph): { nodes: ApexFlowNode[]; edges: ApexFlowEdge[] } {
  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));

  // Every node's immediate structural parent, regardless of that parent's
  // kind - needed because a container ancestor (loop/tryCatch) may be
  // separated from a node by one or more non-container ancestors (e.g. a
  // decision branch), and React Flow's parentId must point at the nearest
  // *visual* container, not necessarily the immediate graph parent.
  const structuralParentOf = new Map<string, string>();
  for (const node of graph.nodes) {
    for (const childId of node.children ?? []) {
      structuralParentOf.set(childId, node.id);
    }
  }

  const parentIdByChildId = new Map<string, string>();
  for (const node of graph.nodes) {
    let ancestorId = structuralParentOf.get(node.id);
    while (ancestorId) {
      const ancestor = nodesById.get(ancestorId);
      if (!ancestor) break;
      if (CONTAINER_KINDS.has(ancestor.kind)) {
        parentIdByChildId.set(node.id, ancestor.id);
        break;
      }
      ancestorId = structuralParentOf.get(ancestorId);
    }
  }

  const nodes: ApexFlowNode[] = graph.nodes.map((graphNode) => {
    const parentId = parentIdByChildId.get(graphNode.id);
    return {
      id: graphNode.id,
      type: NODE_KIND_TO_FLOW_TYPE[graphNode.kind],
      position: { x: 0, y: 0 },
      data: { graphNode },
      ...(parentId ? { parentId, extent: 'parent' as const } : {}),
    };
  });

  const edges: ApexFlowEdge[] = graph.edges
    // Parent-to-child control edges are already expressed via parentId; omit
    // them from the rendered edge set to avoid a redundant line into every
    // child of a container.
    .filter((edge) => parentIdByChildId.get(edge.target) !== edge.source)
    .map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      label: edge.label,
      type: 'smoothstep',
    }));

  return { nodes, edges };
}
