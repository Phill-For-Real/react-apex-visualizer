import { Handle, Position } from '@xyflow/react';
import type { ApexNodeProps } from './ApexNodeShell';
import { GroupCollapseToggle } from './GroupCollapseToggle';
import { useIsSearchMatch } from '../hooks/useIsSearchMatch';

/**
 * Generic container for the extensibility "group" node kind - not reached
 * by the Apex adapter in Phase 1, but registered so a future non-Apex
 * schema consumer (build-spec Phase 5 stretch goal) renders correctly.
 */
export function GenericGroupNode({ data }: ApexNodeProps) {
  const isSearchMatch = useIsSearchMatch(data.graphNode.label);

  return (
    <div
      className={`h-full w-full rounded-lg border-2 border-dashed border-slate-400 bg-slate-50/40 ${
        isSearchMatch ? 'ring-2 ring-yellow-400 ring-offset-1' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="absolute -top-3 left-2 flex items-center gap-1 rounded bg-slate-400 px-2 py-0.5 text-[10px] font-semibold text-white">
        <GroupCollapseToggle nodeId={data.graphNode.id} />
        {data.graphNode.label}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
