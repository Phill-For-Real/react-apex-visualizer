import { Handle, Position } from '@xyflow/react';
import type { ApexNodeProps } from './ApexNodeShell';
import { GroupCollapseToggle } from './GroupCollapseToggle';
import { useIsSearchMatch } from '../hooks/useIsSearchMatch';

/**
 * Renders a try/catch/finally block as a labeled, bordered container -
 * React Flow positions and sizes group nodes to contain their parented
 * children automatically.
 */
export function TryCatchGroupNode({ data }: ApexNodeProps) {
  const isSearchMatch = useIsSearchMatch(data.graphNode.label);

  return (
    <div
      className={`h-full w-full rounded-lg border-2 border-dashed border-rose-400 bg-rose-50/40 ${
        isSearchMatch ? 'ring-2 ring-yellow-400 ring-offset-1' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="absolute -top-3 left-2 flex items-center gap-1 rounded bg-rose-400 px-2 py-0.5 text-[10px] font-semibold text-white">
        <GroupCollapseToggle nodeId={data.graphNode.id} />
        {data.graphNode.label}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
