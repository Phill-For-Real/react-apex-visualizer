import { Handle, Position } from '@xyflow/react';
import type { ApexNodeProps } from './ApexNodeShell';

/**
 * Generic container for the extensibility "group" node kind - not reached
 * by the Apex adapter in Phase 1, but registered so a future non-Apex
 * schema consumer (build-spec Phase 5 stretch goal) renders correctly.
 */
export function GenericGroupNode({ data }: ApexNodeProps) {
  return (
    <div className="h-full w-full rounded-lg border-2 border-dashed border-slate-400 bg-slate-50/40">
      <Handle type="target" position={Position.Top} />
      <div className="absolute -top-3 left-2 rounded bg-slate-400 px-2 py-0.5 text-[10px] font-semibold text-white">
        {data.graphNode.label}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
