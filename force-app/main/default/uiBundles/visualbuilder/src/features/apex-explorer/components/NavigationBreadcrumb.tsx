import { useCallback } from 'react';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { useExplorerStore } from '../store/explorerStore';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';
import type { NavigationHistoryEntry } from '../store/viewSlice';

/**
 * Renders a breadcrumb trail of navigated components, allowing users to
 * click back to any earlier point in the navigation history. Only displays
 * when there is history (navigationHistory.length > 0).
 *
 * Clicking a breadcrumb truncates the history to that point and reloads
 * the target component's source/graph via useApexComponentLoader.
 */
export function NavigationBreadcrumb() {
  const navigationHistory = useExplorerStore((state) => state.navigationHistory);
  const truncateNavigationHistory = useExplorerStore((state) => state.truncateNavigationHistory);
  const { loadComponent } = useApexComponentLoader();

  const handleBreadcrumbClick = useCallback(
    (index: number, entry: NavigationHistoryEntry) => {
      // Truncate history back to this point (inclusive)
      truncateNavigationHistory(index);

      // Reload the component. Since we truncated the history first,
      // loadComponent's pushNavigationHistory will not create a duplicate
      // entry (deduped by consecutive id+type check in viewSlice).
      void loadComponent({
        id: entry.id,
        name: entry.name,
        type: entry.type,
      });
    },
    [truncateNavigationHistory, loadComponent]
  );

  if (navigationHistory.length === 0) {
    return null;
  }

  return (
    <div className="mb-4">
      <Breadcrumb>
        <BreadcrumbList>
          {navigationHistory.map((entry, index) => (
            <li key={`${entry.id}-${index}`} className="flex items-center gap-1.5">
              {index > 0 && <BreadcrumbSeparator className="!m-0" />}
              {index === navigationHistory.length - 1 ? (
                <BreadcrumbPage className="truncate max-w-xs">
                  {entry.name}
                  <span className="text-xs text-muted-foreground ml-1.5">
                    ({entry.type})
                  </span>
                </BreadcrumbPage>
              ) : (
                <BreadcrumbLink
                  asChild
                  className="truncate max-w-xs"
                  onClick={(e) => {
                    e.preventDefault();
                    handleBreadcrumbClick(index, entry);
                  }}
                >
                  <button type="button" className="text-left">
                    {entry.name}
                    <span className="text-xs text-muted-foreground ml-1.5">
                      ({entry.type})
                    </span>
                  </button>
                </BreadcrumbLink>
              )}
            </li>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
