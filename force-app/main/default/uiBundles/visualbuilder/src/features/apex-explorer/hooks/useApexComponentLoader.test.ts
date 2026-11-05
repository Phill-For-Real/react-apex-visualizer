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
      navigationStack: [],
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

  it('does not push to the navigation stack on the first load (initial browse)', async () => {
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
    });

    const { result } = renderHook(() => useApexComponentLoader());

    await act(async () => {
      await result.current.loadComponent({ id: '01p000000000001', name: 'AccountHandler', type: 'Class' });
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().graph.nodes.length).toBeGreaterThan(0);
    });

    // On the first load (from Browse Org), the navigation stack should remain empty
    // because there is no "previous" component to go back to.
    expect(useExplorerStore.getState().navigationStack).toEqual([]);
  });

  it('pushes the current component to the navigation stack before loading a new one', async () => {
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
    });

    const { result } = renderHook(() => useApexComponentLoader());

    // Load the first component
    await act(async () => {
      await result.current.loadComponent({ id: '01p000000000001', name: 'AccountHandler', type: 'Class' });
    });

    await waitFor(() => {
      expect(useExplorerStore.getState().graph.nodes.length).toBeGreaterThan(0);
    });

    // Navigation stack is still empty after the first load
    expect(useExplorerStore.getState().navigationStack).toEqual([]);

    // Now load a second component (simulating clicking a dependency)
    vi.mocked(getApexClass).mockResolvedValue({
      id: '01p000000000002',
      name: 'OrderProcessor',
      type: 'Class',
      body: SAMPLE_SOURCE,
      isHidden: false,
    });

    await act(async () => {
      await result.current.loadComponent({ id: '01p000000000002', name: 'OrderProcessor', type: 'Class' });
    });

    await waitFor(() => {
      // Wait for the second load to complete
      const state = useExplorerStore.getState();
      return state.navigationStack.length > 0;
    });

    // After loading the second component, the first one should be on the stack
    const stack = useExplorerStore.getState().navigationStack;
    expect(stack).toHaveLength(1);
    expect(stack[0]).toEqual({
      id: '01p000000000001',
      name: 'AccountHandler',
      type: 'Class',
    });
  });

  it('maintains the navigation stack with multiple component navigations', async () => {
    vi.mocked(getComponentDependencies).mockResolvedValue({
      edges: [],
      available: false,
    });

    const { result } = renderHook(() => useApexComponentLoader());

    // Load components in sequence, simulating drill-down navigation
    const components = [
      { id: '01p000000000001', name: 'ClassA', type: 'Class' as const },
      { id: '01p000000000002', name: 'ClassB', type: 'Class' as const },
      { id: '01p000000000003', name: 'TriggerC', type: 'Trigger' as const },
    ];

    for (const component of components) {
      vi.mocked(getApexClass).mockResolvedValue({
        id: component.id,
        name: component.name,
        type: component.type === 'Trigger' ? 'Trigger' : 'Class',
        body: SAMPLE_SOURCE,
        isHidden: false,
      });

      await act(async () => {
        await result.current.loadComponent(component);
      });

      await waitFor(() => {
        expect(useExplorerStore.getState().graph.nodes.length).toBeGreaterThan(0);
      });
    }

    // After loading 3 components, the stack should contain the first 2
    // (we don't push on the first load, and we're currently viewing the 3rd)
    const stack = useExplorerStore.getState().navigationStack;
    expect(stack).toHaveLength(2);
    expect(stack).toEqual([
      { id: '01p000000000001', name: 'ClassA', type: 'Class' },
      { id: '01p000000000002', name: 'ClassB', type: 'Class' },
    ]);
  });
});
