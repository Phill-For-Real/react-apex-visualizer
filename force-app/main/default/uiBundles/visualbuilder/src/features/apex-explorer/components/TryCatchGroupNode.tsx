import { Handle, Position } from '@xyflow/react';
import type { ApexNodeProps } from './ApexNodeShell';

/**
 * Renders a try/catch/finally block as a labeled, bordered container -
 * React Flow positions and sizes group nodes to contain their parented
 * children automatically.
 */
export function TryCatchGroupNode({ data }: ApexNodeProps) {
  return (
    <div className="h-full w-full rounded-lg border-2 border-dashed border-rose-400 bg-rose-50/40">
      <Handle type="target" position={Position.Top} />
      <div className="absolute -top-3 left-2 rounded bg-rose-400 px-2 py-0.5 text-[10px] font-semibold text-white">
        {data.graphNode.label}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
