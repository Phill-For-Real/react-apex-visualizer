import { useExplorerStore } from '../store/explorerStore';

/**
 * Shared predicate for the Phase 5 find-by-name search highlight: a
 * case-insensitive substring match of the current `viewSlice.searchQuery`
 * against a node's label. Used by both ApexNodeShell.tsx (leaf nodes) and
 * the container node components (LoopGroupNode/TryCatchGroupNode/
 * GenericGroupNode, which don't go through ApexNodeShell) so the
 * highlight rule stays in one place.
 */
export function useIsSearchMatch(label: string): boolean {
  const searchQuery = useExplorerStore((state) => state.searchQuery);
  const query = searchQuery.trim().toLowerCase();
  return query.length > 0 && label.toLowerCase().includes(query);
}
