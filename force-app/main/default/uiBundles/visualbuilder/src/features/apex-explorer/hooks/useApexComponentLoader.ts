import { useCallback, useState } from 'react';
import { getApexClass, getApexTrigger } from '../api/apexSourceBrowserService';
import { getComponentDependencies } from '../api/apexDependencyService';
import { parseApexToGraph } from '../parsing/apexToGraph';
import { mergeDependencyGraph } from '../parsing/mergeDependencyGraph';
import { useExplorerStore } from '../store/explorerStore';

export type LoadableComponentType = 'Class' | 'Trigger';

export interface LoadableComponent {
  id: string;
  name: string;
  type: LoadableComponentType;
}

interface UseApexComponentLoaderResult {
  /**
   * Loads one Apex class/trigger's source, renders its Phase 1 diagram, and
   * then fetches + merges its Phase 2 cross-component dependency edges.
   * Used both by the org browser (initial load) and by the externalCall
   * node's click-through handler (drilling into a dependency target) - both
   * are "jump into this component's own view", just triggered differently.
   */
  loadComponent: (component: LoadableComponent) => Promise<void>;
  loading: boolean;
  error: string | null;
}

/**
 * Shared load-and-render pipeline for a single Apex class/trigger, reused
 * by ApexSourceBrowser's org picker and by ExternalCallNode's click-through
 * navigation. Keeps the model slice (`graph`) as the single source of truth
 * for both the Phase 1 parse result and the Phase 2 dependency overlay -
 * both go through `setGraph`, never a piecemeal mutation.
 */
export function useApexComponentLoader(): UseApexComponentLoaderResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setGraph = useExplorerStore((state) => state.setGraph);
  const setParseErrors = useExplorerStore((state) => state.setParseErrors);
  const setSourceText = useExplorerStore((state) => state.setSourceText);
  const setDependencyStatus = useExplorerStore((state) => state.setDependencyStatus);
  const addToRecentlyViewed = useExplorerStore((state) => state.addToRecentlyViewed);

  const loadComponent = useCallback(
    async (component: LoadableComponent) => {
      setLoading(true);
      setError(null);
      setDependencyStatus('idle');

      try {
        const record =
          component.type === 'Trigger'
            ? await getApexTrigger(component.id)
            : await getApexClass(component.id);

        if (record.isHidden) {
          throw new Error(
            `${record.name}'s source is hidden (it belongs to a managed package or is certified) - there is no Apex body for this org to parse.`
          );
        }

        const { graph, errors } = parseApexToGraph(record.body, record.name);
        setGraph(graph);
        setParseErrors(errors);
        setSourceText(record.body);

        // Add to recently viewed list (only for org-browsed components, not pasted/uploaded)
        addToRecentlyViewed({
          id: component.id,
          name: component.name,
          type: component.type,
        });

        // Dependency fetch is best-effort and must never block or crash the
        // already-rendered Phase 1 diagram - MetadataComponentDependency is
        // Beta and can be unavailable in a given org/release.
        setDependencyStatus('loading');
        try {
          const dependencyResult = await getComponentDependencies(component.id);
          if (dependencyResult.available && dependencyResult.edges.length > 0) {
            const mergedGraph = mergeDependencyGraph(graph, component.id, dependencyResult.edges);
            setGraph(mergedGraph);
            setDependencyStatus('loaded');
          } else {
            setDependencyStatus('unavailable', dependencyResult.message ?? null);
          }
        } catch (dependencyError) {
          const message =
            dependencyError instanceof Error ? dependencyError.message : String(dependencyError);
          setDependencyStatus('unavailable', message);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setError(message);
      } finally {
        setLoading(false);
      }
    },
    [setGraph, setParseErrors, setSourceText, setDependencyStatus, addToRecentlyViewed]
  );

  return { loadComponent, loading, error };
}
