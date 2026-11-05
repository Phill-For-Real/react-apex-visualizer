import type { Graph } from '../model/graph';

export type MethodSortMode = 'declaration' | 'visibility' | 'alphabetical';

/**
 * Visibility order for sorting: global > public > protected > private
 */
const VISIBILITY_ORDER: Record<string, number> = {
  global: 0,
  public: 1,
  protected: 2,
  private: 3,
};

/**
 * Re-orders the child `step` nodes (methods) under each `process` node
 * (class/trigger) according to the selected sort mode, without modifying
 * the graph structure or content - only the order of children in each
 * process node's `children` array, which determines the top-to-bottom
 * visual order in the rendered diagram via elkjs layout.
 *
 * This is a pure function that returns a new Graph with reordered children,
 * following the pattern of collapseGroups.ts: nodes and edges are processed
 * through filter/map to produce a new graph, without mutating the input.
 */
export function sortMethodNodes(graph: Graph, sortMode: MethodSortMode): Graph {
  if (sortMode === 'declaration' || graph.nodes.length === 0) {
    // Declaration order is the original parse order, so no reordering needed
    return graph;
  }

  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));

  // Reorder children for each process node
  const nodes = graph.nodes.map((node) => {
    if (node.kind !== 'process' || !node.children || node.children.length === 0) {
      return node;
    }

    // Extract and sort the method children (kind='step') separately
    const methodChildIds: string[] = [];
    const nonMethodChildren: string[] = [];

    for (const childId of node.children) {
      const child = nodesById.get(childId);
      if (child && child.kind === 'step') {
        methodChildIds.push(childId);
      } else {
        nonMethodChildren.push(childId);
      }
    }

    if (methodChildIds.length <= 1) {
      // Nothing to sort
      return node;
    }

    // Sort the method nodes according to sortMode
    const sortedMethodIds = [...methodChildIds].sort((idA, idB) => {
      const nodeA = nodesById.get(idA);
      const nodeB = nodesById.get(idB);
      if (!nodeA || !nodeB) return 0;

      if (sortMode === 'visibility') {
        // Sort by visibility: global > public > protected > private
        const visA = (nodeA.data?.visibility as string) || 'public';
        const visB = (nodeB.data?.visibility as string) || 'public';
        const orderA = VISIBILITY_ORDER[visA] ?? 999;
        const orderB = VISIBILITY_ORDER[visB] ?? 999;

        if (orderA !== orderB) return orderA - orderB;
        // Tie-break with declaration order
        return methodChildIds.indexOf(idA) - methodChildIds.indexOf(idB);
      }

      if (sortMode === 'alphabetical') {
        // Sort alphabetically by method name (extracted from label or id)
        const labelA = nodeA.label.toLowerCase();
        const labelB = nodeB.label.toLowerCase();
        if (labelA !== labelB) return labelA.localeCompare(labelB);
        // Tie-break with declaration order
        return methodChildIds.indexOf(idA) - methodChildIds.indexOf(idB);
      }

      return 0;
    });

    // Reconstruct the children array: non-methods first (preserved order), then sorted methods
    return { ...node, children: [...nonMethodChildren, ...sortedMethodIds] };
  });

  return { nodes, edges: graph.edges };
}
