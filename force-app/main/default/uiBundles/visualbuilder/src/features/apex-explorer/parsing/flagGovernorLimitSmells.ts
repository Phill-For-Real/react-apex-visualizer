import type { Graph, GraphNode } from '../model/graph';

/**
 * Attaches soqlInLoop/dmlInLoop annotations directly onto dataOperation
 * nodes that are structurally nested (via children closure) inside a loop
 * node. These render as in-diagram badges, not a side-panel report.
 */
export function flagGovernorLimitSmells(graph: Graph): Graph {
  const nodesById = new Map<string, GraphNode>(graph.nodes.map((n) => [n.id, n]));

  const descendantIds = (nodeId: string): Set<string> => {
    const visited = new Set<string>();
    const stack = [...(nodesById.get(nodeId)?.children ?? [])];
    while (stack.length > 0) {
      const id = stack.pop();
      if (!id || visited.has(id)) continue;
      visited.add(id);
      const node = nodesById.get(id);
      if (node?.children) {
        stack.push(...node.children);
      }
    }
    return visited;
  };

  const loopNodes = graph.nodes.filter((n) => n.kind === 'loop');

  for (const loop of loopNodes) {
    const descendants = descendantIds(loop.id);
    for (const id of descendants) {
      const node = nodesById.get(id);
      if (!node || node.kind !== 'dataOperation') continue;

      const operation = node.data?.operation;
      const annotationType = operation === 'SOQL' ? 'soqlInLoop' : operation === 'DML' ? 'dmlInLoop' : undefined;
      if (!annotationType) continue;

      const alreadyFlagged = node.annotations?.some((a) => a.type === annotationType);
      if (alreadyFlagged) continue;

      node.annotations = [
        ...(node.annotations ?? []),
        {
          type: annotationType,
          severity: 'critical',
          data: { loopNodeId: loop.id },
        },
      ];
    }
  }

  return graph;
}
