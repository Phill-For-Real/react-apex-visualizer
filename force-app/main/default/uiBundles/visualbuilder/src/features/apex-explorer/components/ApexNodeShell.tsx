import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Badge } from '@/components/ui/badge';
import type { Annotation, GraphNode } from '../model/graph';
import type { ApexFlowNode } from './graphToFlow';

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
 * Shared chrome for leaf node types: label, source line, and annotation
 * badges rendered directly on the node - this in-diagram visibility is the
 * build spec's explicit differentiator versus a side-panel lint report.
 */
export function ApexNodeShell({ graphNode, accentClassName, children }: ApexNodeShellProps) {
  return (
    <div
      className={`relative min-w-[180px] max-w-[260px] rounded-md border bg-white px-3 py-2 text-xs shadow-sm ${accentClassName}`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="font-medium text-gray-900 break-words">{graphNode.label}</div>
      {graphNode.sourceRef && (
        <div className="mt-0.5 text-[10px] text-gray-400">line {graphNode.sourceRef.startLine}</div>
      )}
      {children}
      {graphNode.annotations && graphNode.annotations.length > 0 && (
        <div className="absolute -top-2 -right-2 flex gap-1">
          {graphNode.annotations.map((annotation, index) => (
            <Badge key={index} variant={SEVERITY_TO_BADGE_VARIANT[annotation.severity]}>
              {ANNOTATION_LABEL[annotation.type]}
            </Badge>
          ))}
        </div>
      )}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

export type ApexNodeProps = NodeProps<ApexFlowNode>;
