import type { Graph, GraphNode } from '../model/graph';
import type { DependencyEdge } from '../api/apexDependencyService';

/**
 * Metadata carried on a synthesized externalCall node that points at
 * another component in the org, so the UI's click-through handler knows
 * what to load next. Stored in GraphNode.data, which is already typed as
 * Record<string, unknown> - no schema change needed.
 */
export interface DependencyTargetData {
  dependencyComponentId: string;
  dependencyComponentType: string;
  isDependencyNode: true;
}

const PROCESS_COMPONENT_TYPES = new Set(['ApexClass', 'ApexTrigger']);

function nodeId(componentId: string): string {
  return `dependency-${componentId}`;
}

/**
 * Augments a parsed graph with cross-component dependency edges fetched
 * from the Tooling API (MetadataComponentDependency), following the same
 * pattern as flagGovernorLimitSmells: a pure post-processing step over an
 * already-parsed Graph, run after parseApexToGraph rather than folded into
 * the single-file parser/visitor itself.
 *
 * For every dependency edge touching `rootComponentId`, this adds (if not
 * already present) an `externalCall` node for the *other* component and an
 * `invokes` edge connecting it to the graph's root `process` node. Only
 * ApexClass/ApexTrigger targets are click-through-navigable (that's all the
 * Phase 1 viewer can render); other component types still appear as nodes
 * for context, just without navigation data attached.
 *
 * Returns the same Graph reference, nodes/edges arrays replaced - callers
 * that read graph.nodes/graph.edges after calling this see the merged
 * result, consistent with flagGovernorLimitSmells' in-place-ish style.
 */
export function mergeDependencyGraph(
  graph: Graph,
  rootComponentId: string,
  dependencyEdges: DependencyEdge[]
): Graph {
  if (dependencyEdges.length === 0) {
    return graph;
  }

  const rootNode = graph.nodes.find((n) => n.kind === 'process');
  if (!rootNode) {
    return graph;
  }

  const existingIds = new Set(graph.nodes.map((n) => n.id));
  const newNodes: GraphNode[] = [];
  const newEdges: Graph['edges'] = [];
  let edgeCounter = 0;

  for (const edge of dependencyEdges) {
    // Figure out which side of the edge is "the other component" relative
    // to the root we're viewing - MetadataComponentDependency rows can have
    // the root as either the source or the target.
    const isRootSource = edge.sourceId === rootComponentId;
    const isRootTarget = edge.targetId === rootComponentId;
    if (!isRootSource && !isRootTarget) {
      continue;
    }

    const otherId = isRootSource ? edge.targetId : edge.sourceId;
    const otherName = isRootSource ? edge.targetName : edge.sourceName;
    const otherType = isRootSource ? edge.targetType : edge.sourceType;

    if (otherId === rootComponentId) {
      continue; // self-referential row, nothing to add
    }

    const id = nodeId(otherId);
    if (!existingIds.has(id)) {
      existingIds.add(id);
      const data: Record<string, unknown> = PROCESS_COMPONENT_TYPES.has(otherType)
        ? ({
            dependencyComponentId: otherId,
            dependencyComponentType: otherType,
            isDependencyNode: true,
          } satisfies DependencyTargetData)
        : { isDependencyNode: true };

      newNodes.push({
        id,
        kind: 'externalCall',
        label: `${otherType}: ${otherName}`,
        data,
      });
    }

    edgeCounter += 1;
    // invokes edges always point from "caller" to "callee" regardless of
    // which side the root happened to be on in the MetadataComponentDependency
    // row, so the arrow direction on the diagram reads naturally.
    const [edgeSource, edgeTarget] = isRootSource ? [rootNode.id, id] : [id, rootNode.id];
    newEdges.push({
      id: `dependency-edge-${edgeCounter}`,
      source: edgeSource,
      target: edgeTarget,
      kind: 'invokes',
      label: otherType,
    });
  }

  return {
    nodes: [...graph.nodes, ...newNodes],
    edges: [...graph.edges, ...newEdges],
  };
}
