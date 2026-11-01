import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('../api/apexLogService', () => ({
  getApexLogBody: vi.fn(),
}));

import { getApexLogBody } from '../api/apexLogService';
import { useRuntimeOverlay } from './useRuntimeOverlay';
import { useExplorerStore } from '../store/explorerStore';
import type { Graph } from '../model/graph';

const BASE_GRAPH: Graph = {
  nodes: [
    { id: 'process-1', kind: 'process', label: 'AccountHandler', children: ['soql-1'] },
    {
      id: 'soql-1',
      kind: 'dataOperation',
      label: '[SELECT Id FROM Account]',
      sourceRef: { file: 'AccountHandler.cls', startLine: 5, endLine: 5 },
      data: { operation: 'SOQL' },
    },
  ],
  edges: [],
};

describe('useRuntimeOverlay', () => {
  beforeEach(() => {
    vi.mocked(getApexLogBody).mockReset();
    useExplorerStore.setState({
      graph: BASE_GRAPH,
      parseErrors: [],
      activeTraceId: null,
      runtimeOverlayStatus: 'idle',
      runtimeOverlayMessage: null,
    });
  });

  it('applies parsed runtime stats onto the current graph and marks the overlay as loaded', async () => {
    vi.mocked(getApexLogBody).mockResolvedValue({
      id: '07L000000000001',
      available: true,
      body: [
        '09:33:12.1 (0)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account',
        '09:33:12.1 (42000000)|SOQL_EXECUTE_END|[5]|Rows:214',
      ].join('\n'),
    });

    const { result } = renderHook(() => useRuntimeOverlay());

    await act(async () => {
      await result.current.applyLog('07L000000000001');
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().runtimeOverlayStatus).toBe('loaded');
    });

    const state = useExplorerStore.getState();
    expect(state.activeTraceId).toBe('07L000000000001');
    const soqlNode = state.graph.nodes.find((n) => n.id === 'soql-1');
    const runtimeAnnotation = soqlNode?.annotations?.find((a) => a.type === 'runtimeStat');
    expect(runtimeAnnotation?.data.rows).toBe(214);
    expect(result.current.loading).toBe(false);
  });

  it('degrades gracefully to an unavailable status when the log body cannot be fetched', async () => {
    vi.mocked(getApexLogBody).mockResolvedValue({
      id: 'missing',
      available: false,
      body: null,
      message: 'Failed to fetch Apex log body: 404',
    });

    const { result } = renderHook(() => useRuntimeOverlay());

    await act(async () => {
      await result.current.applyLog('missing');
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().runtimeOverlayStatus).toBe('unavailable');
    });

    // The existing graph is left untouched - no crash, no partial overlay.
    const state = useExplorerStore.getState();
    expect(state.graph).toEqual(BASE_GRAPH);
    expect(result.current.loading).toBe(false);
  });

  it('degrades gracefully when the service call itself throws', async () => {
    vi.mocked(getApexLogBody).mockRejectedValue(new Error('network error'));

    const { result } = renderHook(() => useRuntimeOverlay());

    await act(async () => {
      await result.current.applyLog('07L000000000002');
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().runtimeOverlayStatus).toBe('unavailable');
    });
    expect(useExplorerStore.getState().runtimeOverlayMessage).toContain('network error');
  });
});
