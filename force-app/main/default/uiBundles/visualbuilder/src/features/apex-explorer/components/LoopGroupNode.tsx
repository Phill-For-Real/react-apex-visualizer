import { Handle, Position } from '@xyflow/react';
import type { ApexNodeProps } from './ApexNodeShell';

/**
 * Renders a loop as a labeled, bordered container - React Flow positions
 * and sizes group nodes to contain their parented children automatically.
 */
export function LoopGroupNode({ data }: ApexNodeProps) {
  return (
    <div className="h-full w-full rounded-lg border-2 border-dashed border-orange-400 bg-orange-50/40">
      <Handle type="target" position={Position.Top} />
      <div className="absolute -top-3 left-2 rounded bg-orange-400 px-2 py-0.5 text-[10px] font-semibold text-white">
        {data.graphNode.label}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
