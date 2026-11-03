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
  /**
   * True when this dependency target is the handler class a trigger
   * dispatches into (root process node is a trigger AND the target is an
   * ApexClass) - see isTriggerHandlerEdge below. Distinguishes "this is
   * *the* handler class for the trigger you're looking at" from an
   * arbitrary cross-class reference, so the UI (ExternalCallNode.tsx) can
   * render it differently. Omitted (not `false`) for every other
   * dependency target, consistent with how DependencyTargetData itself is
   * only ever set on nodes that have it.
   */
  isTriggerHandlerLink?: true;
}

const PROCESS_COMPONENT_TYPES = new Set(['ApexClass', 'ApexTrigger']);

/**
 * Mirrors applyRuntimeOverlay.ts's rootComponentSimpleName pattern:
 * ApexGraphVisitor.ts's visitTriggerUnit always prefixes a trigger's
 * process-node label with "trigger " (see that file), so checking for the
 * prefix is a cheap, reliable way to tell "the component currently being
 * viewed is a trigger" without needing a separate boolean on GraphNode.
 */
function isTriggerRootNode(rootNode: GraphNode): boolean {
  return /^trigger\s+/i.test(rootNode.label);
}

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
  const rootIsTrigger = isTriggerRootNode(rootNode);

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

    // A trigger's handler class: the component currently being viewed is a
    // trigger, the trigger is the caller (not the callee) in this
    // dependency row, and the other side is a plain ApexClass - see
    // DependencyTargetData.isTriggerHandlerLink.
    const isTriggerHandlerLink = rootIsTrigger && isRootSource && otherType === 'ApexClass';

    const id = nodeId(otherId);
    if (!existingIds.has(id)) {
      existingIds.add(id);
      const data: Record<string, unknown> = PROCESS_COMPONENT_TYPES.has(otherType)
        ? ({
            dependencyComponentId: otherId,
            dependencyComponentType: otherType,
            isDependencyNode: true,
            ...(isTriggerHandlerLink ? { isTriggerHandlerLink: true as const } : {}),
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
