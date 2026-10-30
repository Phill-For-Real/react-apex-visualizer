import { useEffect, useRef, useState } from 'react';
import ELK, { type ElkNode } from 'elkjs/lib/elk.bundled';
import type { ApexFlowEdge, ApexFlowNode } from './graphToFlow';

const elk = new ELK();

const DEFAULT_NODE_WIDTH = 220;
const DEFAULT_NODE_HEIGHT = 56;

interface LayoutResult {
  nodes: ApexFlowNode[];
  isLayouting: boolean;
}

/**
 * Builds an ElkNode subtree for everything parented under `parentId`
 * (undefined for the top level), attaching at each level only the edges
 * whose source and target both live in that level's sibling set - elkjs
 * requires an edge to be declared at or above the lowest common ancestor
 * of its endpoints.
 */
function buildElkChildren(
  parentId: string | undefined,
  nodes: ApexFlowNode[],
  edges: ApexFlowEdge[]
): { children: ElkNode[]; edges: ElkNode['edges'] } {
  const siblings = nodes.filter((n) => n.parentId === parentId);
  const siblingIds = new Set(siblings.map((n) => n.id));

  const children = siblings.map((node) => {
    const nested = buildElkChildren(node.id, nodes, edges);
    const isContainer = nested.children.length > 0;
    return {
      id: node.id,
      // Containers (loop/tryCatch groups) are sized by elk from their
      // children's layout plus padding; leaf nodes get a fixed estimate.
      ...(isContainer
        ? { layoutOptions: { 'elk.padding': '[top=30,left=20,bottom=20,right=20]' } }
        : { width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT }),
      children: nested.children,
      edges: nested.edges,
    } satisfies ElkNode;
  });

  const levelEdges = edges
    .filter((e) => siblingIds.has(e.source) && siblingIds.has(e.target))
    .map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] }));

  return { children, edges: levelEdges };
}

/**
 * Lays out nodes/edges with elkjs's layered algorithm, writing resulting
 * x/y positions back onto the React Flow nodes. Re-runs only when the
 * input node/edge arrays are replaced wholesale (i.e. on reparse), not on
 * every render - the model slice is only ever replaced wholesale too, so
 * this mirrors that cache-per-view behavior.
 */
export function useElkLayout(nodes: ApexFlowNode[], edges: ApexFlowEdge[]): LayoutResult {
  const [laidOutNodes, setLaidOutNodes] = useState<ApexFlowNode[]>(nodes);
  const [isLayouting, setIsLayouting] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (nodes.length === 0) {
      return;
    }

    const requestId = ++requestIdRef.current;
    setIsLayouting(true);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const top = buildElkChildren(undefined, nodes, edges);

    const elkGraph: ElkNode = {
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': 'DOWN',
        'elk.spacing.nodeNode': '40',
        'elk.layered.spacing.nodeNodeBetweenLayers': '60',
      },
      children: top.children,
      edges: top.edges,
    };

    elk
      .layout(elkGraph)
      .then((laidOut) => {
        if (requestIdRef.current !== requestId) return; // stale response, a newer graph superseded it

        // Both elkjs and React Flow express a child's position relative to
        // its immediate parent's origin, so no cumulative offset is needed -
        // each node's x/y copies over as-is regardless of nesting depth.
        const layout = new Map<string, { x: number; y: number; width?: number; height?: number }>();
        const collect = (elkNode: ElkNode): void => {
          layout.set(elkNode.id, {
            x: elkNode.x ?? 0,
            y: elkNode.y ?? 0,
            width: elkNode.width,
            height: elkNode.height,
          });
          for (const child of elkNode.children ?? []) {
            collect(child);
          }
        };
        for (const child of laidOut.children ?? []) {
          collect(child);
        }

        const next = nodes.map((node) => {
          const placed = layout.get(node.id);
          const base = nodeById.get(node.id) ?? node;
          if (!placed) return base;
          const isContainer = nodes.some((n) => n.parentId === node.id);
          return {
            ...base,
            position: { x: placed.x, y: placed.y },
            ...(isContainer && placed.width && placed.height
              ? { style: { ...base.style, width: placed.width, height: placed.height } }
              : {}),
          };
        });
        setLaidOutNodes(next);
      })
      .finally(() => {
        if (requestIdRef.current === requestId) {
          setIsLayouting(false);
        }
      });
  }, [nodes, edges]);

  if (nodes.length === 0) {
    return { nodes: [], isLayouting: false };
  }

  return { nodes: laidOutNodes, isLayouting };
}
