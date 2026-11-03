import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

vi.mock('../api/apexSourceBrowserService', () => ({
  getApexClass: vi.fn(),
  getApexTrigger: vi.fn(),
}));

vi.mock('../api/apexDependencyService', () => ({
  getComponentDependencies: vi.fn(),
}));

import { getApexClass } from '../api/apexSourceBrowserService';
import { getComponentDependencies } from '../api/apexDependencyService';
import { useApexComponentLoader } from './useApexComponentLoader';
import { useExplorerStore } from '../store/explorerStore';

const SAMPLE_SOURCE = `public class AccountHandler {
  public void run() {
    System.debug('hi');
  }
}`;

describe('useApexComponentLoader', () => {
  beforeEach(() => {
    vi.mocked(getApexClass).mockReset();
    vi.mocked(getComponentDependencies).mockReset();
    useExplorerStore.setState({
      graph: { nodes: [], edges: [] },
      parseErrors: [],
      dependencyStatus: 'idle',
      dependencyMessage: null,
    });
  });

  it('renders the Phase 1 diagram even when the dependency fetch is unavailable (graceful degradation)', async () => {
    vi.mocked(getApexClass).mockResolvedValue({
      id: '01p000000000001',
      name: 'AccountHandler',
      type: 'Class',
      body: SAMPLE_SOURCE,
      isHidden: false,
    });
    vi.mocked(getComponentDependencies).mockResolvedValue({
      edges: [],
      available: false,
      message: 'Dependency data unavailable: Beta API disabled in this org',
    });

    const { result } = renderHook(() => useApexComponentLoader());

    await act(async () => {
      await result.current.loadComponent({ id: '01p000000000001', name: 'AccountHandler', type: 'Class' });
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().graph.nodes.length).toBeGreaterThan(0);
    });

    // The Phase 1 diagram is present (a process node for the class)...
    const state = useExplorerStore.getState();
    expect(state.graph.nodes.some((n) => n.kind === 'process')).toBe(true);
    // ...and dependency status reflects "unavailable", not a thrown error -
    // this is the degrade-gracefully contract the acceptance criteria requires.
    expect(state.dependencyStatus).toBe('unavailable');
    expect(result.current.error).toBeNull();
  });

  it('merges dependency edges into the graph when the fetch succeeds', async () => {
    vi.mocked(getApexClass).mockResolvedValue({
      id: '01p000000000001',
      name: 'AccountHandler',
      type: 'Class',
      body: SAMPLE_SOURCE,
      isHidden: false,
    });
    vi.mocked(getComponentDependencies).mockResolvedValue({
      edges: [
        {
          sourceId: '01p000000000001',
          sourceName: 'AccountHandler',
          sourceType: 'ApexClass',
          targetId: '01p000000000099',
          targetName: 'OrderProcessor',
          targetType: 'ApexClass',
        },
      ],
      available: true,
    });

    const { result } = renderHook(() => useApexComponentLoader());

    await act(async () => {
      await result.current.loadComponent({ id: '01p000000000001', name: 'AccountHandler', type: 'Class' });
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().dependencyStatus).toBe('loaded');
    });

    const state = useExplorerStore.getState();
    expect(state.graph.nodes.some((n) => n.kind === 'externalCall' && n.label.includes('OrderProcessor'))).toBe(
      true
    );
  });

  it('sets a visible error without crashing when the component source itself fails to load', async () => {
    vi.mocked(getApexClass).mockRejectedValue(new Error('404 not found'));

    const { result } = renderHook(() => useApexComponentLoader());

    await act(async () => {
      await result.current.loadComponent({ id: 'missing', name: 'Missing', type: 'Class' });
    });

    await waitFor(() => {
      expect(result.current.error).toBe('404 not found');
    });
    expect(result.current.loading).toBe(false);
    // Dependency fetch is never attempted if the source itself failed to load.
    expect(getComponentDependencies).not.toHaveBeenCalled();
  });

  it('sets a clear error instead of attempting to parse a hidden (managed-package) body', async () => {
    vi.mocked(getApexClass).mockResolvedValue({
      id: '01p000000000002',
      name: 'SomeManagedClass',
      type: 'Class',
      body: '(hidden)',
      isHidden: true,
    });

    const { result } = renderHook(() => useApexComponentLoader());

    await act(async () => {
      await result.current.loadComponent({ id: '01p000000000002', name: 'SomeManagedClass', type: 'Class' });
    });

    await waitFor(() => {
      expect(result.current.error).toContain('hidden');
    });
    expect(useExplorerStore.getState().graph.nodes.length).toBe(0);
    expect(getComponentDependencies).not.toHaveBeenCalled();
  });
});
