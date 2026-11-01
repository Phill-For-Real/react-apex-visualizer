import { useCallback, useState } from 'react';
import { getApexLogBody } from '../api/apexLogService';
import { parseApexLog } from '../parsing/parseApexLog';
import { applyRuntimeOverlay } from '../parsing/applyRuntimeOverlay';
import { useExplorerStore } from '../store/explorerStore';

interface UseRuntimeOverlayResult {
  /**
   * Fetches one ApexLog's body, parses it, and merges the resulting
   * runtime stats onto the currently-viewed graph - same model-slice-is-
   * source-of-truth shape as useApexComponentLoader.ts's load-and-render
   * pipeline: the graph is read fresh from the store at apply time (not
   * captured in a closure) and replaced wholesale via setGraph.
   */
  applyLog: (logId: string) => Promise<void>;
  loading: boolean;
}

/**
 * Shared load-and-apply pipeline for the Phase 3 runtime overlay, used by
 * ApexLogPicker. Kept as its own hook (rather than folded into
 * useApexComponentLoader) because selecting a trace is a distinct action
 * from loading a component - the user picks a component first, then
 * separately picks a trace to overlay onto whatever is already rendered.
 */
export function useRuntimeOverlay(): UseRuntimeOverlayResult {
  const [loading, setLoading] = useState(false);

  const setGraph = useExplorerStore((state) => state.setGraph);
  const setActiveTraceId = useExplorerStore((state) => state.setActiveTraceId);
  const setRuntimeOverlayStatus = useExplorerStore((state) => state.setRuntimeOverlayStatus);

  const applyLog = useCallback(
    async (logId: string) => {
      setLoading(true);
      setActiveTraceId(logId);
      setRuntimeOverlayStatus('loading');

      try {
        const bodyResult = await getApexLogBody(logId);

        if (!bodyResult.available || !bodyResult.body) {
          setRuntimeOverlayStatus('unavailable', bodyResult.message ?? 'Log body unavailable');
          return;
        }

        const parsedLog = parseApexLog(bodyResult.body);
        const currentGraph = useExplorerStore.getState().graph;
        const overlaidGraph = applyRuntimeOverlay(currentGraph, parsedLog);

        setGraph(overlaidGraph);
        setRuntimeOverlayStatus('loaded');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setRuntimeOverlayStatus('unavailable', message);
      } finally {
        setLoading(false);
      }
    },
    [setGraph, setActiveTraceId, setRuntimeOverlayStatus]
  );

  return { applyLog, loading };
}
