import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Badge } from '@/components/ui/badge';
import type { Annotation, GraphNode } from '../model/graph';
import type { ApexFlowNode } from './graphToFlow';
import { useIsSearchMatch } from '../hooks/useIsSearchMatch';

const SEVERITY_TO_BADGE_VARIANT: Record<Annotation['severity'], 'destructive' | 'secondary' | 'outline'> = {
  critical: 'destructive',
  warning: 'secondary',
  info: 'outline',
};

const ANNOTATION_LABEL: Record<Annotation['type'], string> = {
  soqlInLoop: 'SOQL in loop',
  dmlInLoop: 'DML in loop',
  runtimeStat: 'runtime',
  exception: 'exception',
  note: 'note',
};

interface ApexNodeShellProps {
  graphNode: GraphNode;
  accentClassName: string;
  children?: React.ReactNode;
}

/**
 * Renders a Phase 3 `runtimeStat` annotation's badge text. The same
 * annotation type carries different data depending on which kind of node
 * it's attached to (see applyRuntimeOverlay.ts):
 * - a `loop` node gets `{ iterations }` -> "ran Nx"
 * - a `dataOperation` node gets `{ rows, elapsedMs }` -> "N rows · Mms"
 * Falls back to the generic "runtime" label if neither shape matches,
 * rather than rendering nothing.
 */
function formatRuntimeStatLabel(annotation: Annotation): string {
  const { data } = annotation;
  if (typeof data.iterations === 'number') {
    return `ran ${data.iterations}x`;
  }
  if (typeof data.rows === 'number' || typeof data.elapsedMs === 'number') {
    const parts: string[] = [];
    if (typeof data.rows === 'number') {
      parts.push(`${data.rows} row${data.rows === 1 ? '' : 's'}`);
    }
    if (typeof data.elapsedMs === 'number') {
      parts.push(`${data.elapsedMs}ms`);
    }
    return parts.join(' · ');
  }
  return ANNOTATION_LABEL.runtimeStat;
}

function annotationLabel(annotation: Annotation): string {
  if (annotation.type === 'runtimeStat') {
    return formatRuntimeStatLabel(annotation);
  }
  if (annotation.type === 'exception' && typeof annotation.data.exceptionType === 'string') {
    return annotation.data.exceptionType;
  }
  return ANNOTATION_LABEL[annotation.type];
}

/**
 * Shared chrome for leaf node types: label, source line, and annotation
 * badges rendered directly on the node - this in-diagram visibility is the
 * build spec's explicit differentiator versus a side-panel lint report.
 *
 * Labels are clamped to 3 lines to prevent excessively tall nodes that can
 * throw off elkjs layout spacing. When text is truncated, a trailing ellipsis
 * (…) signals there's more to see; clicking the node opens NodeDetailDialog.
 */
export function ApexNodeShell({ graphNode, accentClassName, children }: ApexNodeShellProps) {
  // Phase 5 find-by-name search (NodeSearchBar.tsx): a case-insensitive
  // substring match on this node's label gets a visible highlight ring,
  // independent of whichever node the search bar panned/zoomed to first -
  // every matching node is highlighted, not just the one centered on.
  const isSearchMatch = useIsSearchMatch(graphNode.label);

  return (
    <div
      className={`relative min-w-[180px] max-w-[260px] rounded-md border bg-white px-3 py-2 text-xs shadow-sm ${accentClassName} ${
        isSearchMatch ? 'ring-2 ring-yellow-400 ring-offset-1' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="font-medium text-gray-900 break-words line-clamp-3">{graphNode.label}</div>
      {graphNode.sourceRef && (
        <div className="mt-0.5 text-[10px] text-gray-400">line {graphNode.sourceRef.startLine}</div>
      )}
      {children}
      {graphNode.annotations && graphNode.annotations.length > 0 && (
        <div className="absolute -top-2 -right-2 flex flex-wrap justify-end gap-1 max-w-[220px]">
          {graphNode.annotations.map((annotation, index) => (
            <Badge
              key={index}
              variant={SEVERITY_TO_BADGE_VARIANT[annotation.severity]}
              title={annotation.type === 'exception' ? String(annotation.data.message ?? '') : undefined}
            >
              {annotationLabel(annotation)}
            </Badge>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

export type ApexNodeProps = NodeProps<ApexFlowNode>;
