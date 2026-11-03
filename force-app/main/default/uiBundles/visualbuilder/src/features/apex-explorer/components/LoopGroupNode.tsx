import { Handle, Position } from '@xyflow/react';
import { Badge } from '@/components/ui/badge';
import type { ApexNodeProps } from './ApexNodeShell';
import { GroupCollapseToggle } from './GroupCollapseToggle';
import { useIsSearchMatch } from '../hooks/useIsSearchMatch';

/**
 * Renders a loop as a labeled, bordered container - React Flow positions
 * and sizes group nodes to contain their parented children automatically.
 *
 * Unlike leaf node types, container nodes don't go through ApexNodeShell
 * (they have their own label-as-container-title chrome), so the Phase 3
 * `runtimeStat` iteration-count badge (see applyRuntimeOverlay.ts) is
 * rendered directly here, next to the loop's label.
 */
export function LoopGroupNode({ data }: ApexNodeProps) {
  const runtimeStat = data.graphNode.annotations?.find((a) => a.type === 'runtimeStat');
  const iterations = runtimeStat && typeof runtimeStat.data.iterations === 'number'
    ? runtimeStat.data.iterations
    : undefined;
  const isSearchMatch = useIsSearchMatch(data.graphNode.label);

  return (
    <div
      className={`h-full w-full rounded-lg border-2 border-dashed border-orange-400 bg-orange-50/40 ${
        isSearchMatch ? 'ring-2 ring-yellow-400 ring-offset-1' : ''
      }`}
    >
      <Handle type="target" position={Position.Top} />
      <div className="absolute -top-3 left-2 flex items-center gap-1.5">
        <div className="flex items-center gap-1 rounded bg-orange-400 px-2 py-0.5 text-[10px] font-semibold text-white">
          <GroupCollapseToggle nodeId={data.graphNode.id} />
          {data.graphNode.label}
        </div>
        {iterations !== undefined && <Badge variant="outline">ran {iterations}x</Badge>}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
