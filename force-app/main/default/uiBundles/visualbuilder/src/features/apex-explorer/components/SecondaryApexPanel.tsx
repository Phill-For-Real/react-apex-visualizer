import { useCallback } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { useExplorerStore } from '../store/explorerStore';
import { ApexFlowCanvas } from './ApexFlowCanvas';
import { getApexClass, getApexTrigger } from '../api/apexSourceBrowserService';
import { parseApexToGraph } from '../parsing/apexToGraph';
import { getComponentDependencies } from '../api/apexDependencyService';
import { mergeDependencyGraph } from '../parsing/mergeDependencyGraph';

interface LoadableComponent {
  id: string;
  name: string;
  type: 'Class' | 'Trigger';
}

/**
 * Secondary read-only panel for side-by-side comparison of two Apex classes/triggers.
 * This component has its own independent loading logic and does not affect the primary
 * graph in the store.
 */
export function SecondaryApexPanel() {
  const secondaryIsOpen = useExplorerStore((state) => state.secondaryIsOpen);
  const secondaryGraph = useExplorerStore((state) => state.secondaryGraph);
  const secondaryParseErrors = useExplorerStore((state) => state.secondaryParseErrors);
  const secondaryLoading = useExplorerStore((state) => state.secondaryLoading);
  const secondaryError = useExplorerStore((state) => state.secondaryError);

  const closeSecondaryPanel = useExplorerStore((state) => state.closeSecondaryPanel);

  if (!secondaryIsOpen) {
    return null;
  }

  const hasGraph = secondaryGraph.nodes.length > 0;

  return (
    <div className="relative h-full flex flex-col rounded-lg border border-gray-200 bg-white">
      {/* Header with close button */}
      <div className="flex items-center justify-between p-3 border-b border-gray-200 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-900">Comparison View</h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => closeSecondaryPanel()}
          className="h-6 w-6 p-0"
          title="Close comparison panel"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-auto">
        {secondaryError && (
          <div className="p-3">
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{secondaryError}</AlertDescription>
            </Alert>
          </div>
        )}

        {secondaryParseErrors.length > 0 && (
          <div className="p-3">
            <Alert variant="destructive">
              <AlertTitle>{secondaryParseErrors.length} syntax issue(s) found</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-4 text-xs">
                  {secondaryParseErrors.map((err, i) => (
                    <li key={i}>
                      Line {err.line}, column {err.column}: {err.message}
                    </li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          </div>
        )}

        {!hasGraph && !secondaryLoading && !secondaryError && (
          <div className="flex items-center justify-center h-full text-gray-500 text-sm">
            <p>No component loaded yet</p>
          </div>
        )}

        {hasGraph && (
          <div className="p-3">
            <ApexFlowCanvas graph={secondaryGraph} isSecondary />
          </div>
        )}

        {secondaryLoading && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mb-2" />
              <p className="text-sm text-gray-600">Loading component...</p>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}

/**
 * Hook to trigger loading a component into the secondary panel.
 * Exported for use by ApexSourceBrowser and other components.
 */
export function useSecondaryComponentLoader() {
  const setSecondaryIsOpen = useExplorerStore((state) => state.setSecondaryIsOpen);
  const setSecondaryLoading = useExplorerStore((state) => state.setSecondaryLoading);
  const setSecondaryError = useExplorerStore((state) => state.setSecondaryError);
  const setSecondaryGraph = useExplorerStore((state) => state.setSecondaryGraph);
  const setSecondaryParseErrors = useExplorerStore((state) => state.setSecondaryParseErrors);
  const setSecondarySourceText = useExplorerStore((state) => state.setSecondarySourceText);

  const loadSecondaryComponent = useCallback(
    async (component: LoadableComponent) => {
      setSecondaryIsOpen(true);
      setSecondaryLoading(true);
      setSecondaryError(null);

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

        const { graph: newGraph, errors } = parseApexToGraph(record.body, record.name);
        setSecondaryGraph(newGraph);
        setSecondaryParseErrors(errors);
        setSecondarySourceText(record.body);

        // Dependency fetch is best-effort for secondary view as well
        try {
          const dependencyResult = await getComponentDependencies(component.id);
          if (dependencyResult.available && dependencyResult.edges.length > 0) {
            const mergedGraph = mergeDependencyGraph(newGraph, component.id, dependencyResult.edges);
            setSecondaryGraph(mergedGraph);
          }
        } catch (_dependencyError) {
          // Silently ignore dependency errors in secondary panel
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        setSecondaryError(message);
      } finally {
        setSecondaryLoading(false);
      }
    },
    [
      setSecondaryIsOpen,
      setSecondaryLoading,
      setSecondaryError,
      setSecondaryGraph,
      setSecondaryParseErrors,
      setSecondarySourceText,
    ]
  );

  return { loadSecondaryComponent };
}
