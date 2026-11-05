/**
 * Displays a compact list of recently viewed Apex classes/triggers.
 * Allows quick re-access to components viewed earlier in the same session.
 * Session-only state, resets on page reload.
 */
import { useExplorerStore } from '../store/explorerStore';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';

export function RecentlyViewedList() {
  const recentlyViewed = useExplorerStore((state) => state.recentlyViewed);
  const { loadComponent, loading } = useApexComponentLoader();

  if (recentlyViewed.length === 0) {
    return null;
  }

  const handleClick = (componentId: string, componentName: string, componentType: 'Class' | 'Trigger') => {
    void loadComponent({ id: componentId, name: componentName, type: componentType });
  };

  return (
    <div className="mb-4 p-3 border rounded-md bg-amber-50">
      <div className="text-xs font-semibold text-gray-700 mb-2">Recently Viewed</div>
      <div className="flex flex-wrap gap-2">
        {recentlyViewed.map((component) => (
          <button
            key={component.id}
            onClick={() => handleClick(component.id, component.name, component.type)}
            disabled={loading}
            className="px-2 py-1 text-xs rounded border border-amber-200 bg-white hover:bg-amber-100 disabled:opacity-50 flex items-center gap-1 transition-colors"
          >
            <span className="font-mono text-xs">{component.name}</span>
            <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
              component.type === 'Class'
                ? 'bg-blue-100 text-blue-700'
                : 'bg-purple-100 text-purple-700'
            }`}>
              {component.type}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
