import { ChevronDown, ChevronRight } from 'lucide-react';
import { useExplorerStore } from '../store/explorerStore';

interface GroupCollapseToggleProps {
  nodeId: string;
  className?: string;
}

/**
 * Small chevron button shared by LoopGroupNode/TryCatchGroupNode/
 * GenericGroupNode to toggle `viewSlice.collapsedGroups` for this
 * container (see store/viewSlice.ts's `toggleGroupCollapsed` - scaffolded
 * since Phase 0 but unused by any UI until this Phase 5 wiring). Rendering
 * (hiding descendants when collapsed) happens upstream, in
 * collapseGroups.ts, before the graph reaches graphToFlow/useElkLayout -
 * this component only flips the flag and reflects its current state.
 *
 * Stops event propagation on click so it doesn't also trigger React Flow's
 * onNodeClick (which would open the Phase 5 node detail dialog for the
 * group itself) - collapsing and inspecting are different actions on the
 * same node.
 */
export function GroupCollapseToggle({ nodeId, className }: GroupCollapseToggleProps) {
  const isCollapsed = useExplorerStore((state) => state.collapsedGroups.includes(nodeId));
  const toggleGroupCollapsed = useExplorerStore((state) => state.toggleGroupCollapsed);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        toggleGroupCollapsed(nodeId);
      }}
      title={isCollapsed ? 'Expand group' : 'Collapse group'}
      aria-label={isCollapsed ? 'Expand group' : 'Collapse group'}
      className={`rounded p-0.5 text-white/90 hover:bg-black/10 ${className ?? ''}`}
    >
      {isCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
    </button>
  );
}
