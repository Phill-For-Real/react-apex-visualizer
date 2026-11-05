import type { Graph, GraphNode, NodeKind } from '../model/graph';

/**
 * Node kinds that can be collapsed/expanded. Container nodes (loop,
 * tryCatch, group) plus method nodes (step) - every kind that renders its
 * own GroupCollapseToggle chevron (see LoopGroupNode/TryCatchGroupNode/
 * GenericGroupNode/StepNode) must be listed here too, so "Collapse all"
 * actually collapses everything the individual per-node toggles can.
 */
const COLLAPSIBLE_NODE_KINDS: readonly NodeKind[] = ['loop', 'tryCatch', 'group', 'step'];

/**
 * Identifies which nodes in a graph are collapsible containers (loop, tryCatch, group, step).
 * Returns an array of node ids that have the collapsible kinds and have children.
 */
export function getCollapsibleNodeIds(graph: Graph): string[] {
  return graph.nodes
    .filter(
      (node): node is GraphNode & { children: string[] } =>
        COLLAPSIBLE_NODE_KINDS.includes(node.kind) && (node.children?.length ?? 0) > 0,
    )
    .map((node) => node.id);
}

/**
 * Filters a Graph down to hide the descendants of any node whose id is in
 * `collapsedGroups` (view-slice state - see store/viewSlice.ts's
 * `collapsedGroups`/`toggleGroupCollapsed`, scaffolded since Phase 0 but
 * never actually consumed by the rendering layer until now).
 *
 * This is the "filter them out of what's passed to graphToFlow/useElkLayout
 * before rendering" approach called out as the cleanest insertion point:
 * rather than teaching React Flow or elkjs about collapse state, a
 * collapsed group's children (and grandchildren, transitively) are simply
 * omitted from the Graph handed to the rest of the rendering pipeline. The
 * collapsed container node itself is kept (with `children` cleared) so it
 * still renders - just as an empty box the admin can expand again via the
 * toggle on LoopGroupNode/TryCatchGroupNode/GenericGroupNode.
 *
 * Edges that would dangle (either endpoint removed) are dropped too, so
 * graphToFlow/useElkLayout never see a reference to a node that isn't in
 * the filtered node list.
 */
export function collapseGroups(graph: Graph, collapsedGroups: string[]): Graph {
  if (collapsedGroups.length === 0) {
    return graph;
  }

  const nodesById = new Map(graph.nodes.map((n) => [n.id, n]));
  const collapsedSet = new Set(collapsedGroups.filter((id) => nodesById.has(id)));
  if (collapsedSet.size === 0) {
    return graph;
  }

  const hiddenIds = new Set<string>();
  const collectDescendants = (nodeId: string): void => {
    const node = nodesById.get(nodeId);
    for (const childId of node?.children ?? []) {
      if (!hiddenIds.has(childId)) {
        hiddenIds.add(childId);
        collectDescendants(childId);
      }
    }
  };
  for (const id of collapsedSet) {
    collectDescendants(id);
  }

  const nodes: GraphNode[] = graph.nodes
    .filter((n) => !hiddenIds.has(n.id))
    .map((n) => (collapsedSet.has(n.id) ? { ...n, children: [] } : n));

  const visibleIds = new Set(nodes.map((n) => n.id));
  const edges = graph.edges.filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target));

  return { nodes, edges };
}
