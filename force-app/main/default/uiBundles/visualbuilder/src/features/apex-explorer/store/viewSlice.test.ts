import { describe, expect, it } from 'vitest';
import { createViewSlice, type RecentlyViewedComponent, type ViewSlice } from './viewSlice';
import { useExplorerStore } from './explorerStore';
import type { NavigationStackEntry } from './viewSlice';


describe('viewSlice', () => {
  /**
   * Test helper that properly tracks state updates through the Zustand set callback.
   * Returns a state reference that stays in sync with all mutations.
   */
  function createTestSlice() {
    let currentState: ViewSlice = {} as ViewSlice;
    const set = (fn: (state: ViewSlice) => Partial<ViewSlice>) => {
      const updates = fn(currentState);
      currentState = { ...currentState, ...updates };
    };
    currentState = createViewSlice(set);

    // Return a proxy that always gives the latest state
    return new Proxy({}, {
      get: (_target, prop) => (currentState as unknown as Record<string, unknown>)[prop as string],
    }) as ViewSlice;
  }

  describe('collapseAllGroups', () => {
    it('sets collapsedGroups to the provided node ids', () => {
      const state = createTestSlice();
      const nodeIds = ['loop-1', 'tryCatch-1', 'group-1'];

      state.collapseAllGroups(nodeIds);

      expect(state.collapsedGroups).toEqual(nodeIds);
    });

    it('replaces existing collapsed groups', () => {
      const state = createTestSlice();
      // collapseAllGroups replaces any previous collapsed groups
      state.collapseAllGroups(['old-id']);
      expect(state.collapsedGroups).toEqual(['old-id']);

      state.collapseAllGroups(['loop-1', 'tryCatch-1']);

      expect(state.collapsedGroups).toEqual(['loop-1', 'tryCatch-1']);
    });

    it('handles empty array to collapse nothing', () => {
      const state = createTestSlice();
      state.collapseAllGroups(['loop-1']);

      state.collapseAllGroups([]);

      expect(state.collapsedGroups).toEqual([]);
    });
  });

  describe('expandAllGroups', () => {
    it('clears collapsedGroups to empty array', () => {
      const state = createTestSlice();
      state.collapseAllGroups(['loop-1', 'tryCatch-1', 'group-1']);
      expect(state.collapsedGroups).toEqual(['loop-1', 'tryCatch-1', 'group-1']);

      state.expandAllGroups();

      expect(state.collapsedGroups).toEqual([]);
    });

    it('handles already-empty collapsedGroups', () => {
      const state = createTestSlice();

      state.expandAllGroups();

      expect(state.collapsedGroups).toEqual([]);
    });
  });

  describe('toggleGroupCollapsed', () => {
    it('adds a group id to collapsedGroups when not already collapsed', () => {
      const state = createTestSlice();

      state.toggleGroupCollapsed('loop-1');

      expect(state.collapsedGroups).toContain('loop-1');
    });

    it('removes a group id from collapsedGroups when already collapsed', () => {
      const state = createTestSlice();
      state.toggleGroupCollapsed('loop-1');
      expect(state.collapsedGroups).toContain('loop-1');

      state.toggleGroupCollapsed('loop-1');

      expect(state.collapsedGroups).not.toContain('loop-1');
    });

    it('toggles multiple different groups independently', () => {
      const state = createTestSlice();

      state.toggleGroupCollapsed('loop-1');
      expect(state.collapsedGroups).toContain('loop-1');

      state.toggleGroupCollapsed('tryCatch-1');
      expect(state.collapsedGroups).toContain('loop-1');
      expect(state.collapsedGroups).toContain('tryCatch-1');

      state.toggleGroupCollapsed('loop-1');
      expect(state.collapsedGroups).not.toContain('loop-1');
      expect(state.collapsedGroups).toContain('tryCatch-1');
    });
  });

  describe('addToRecentlyViewed', () => {
    it('adds a component to the front of the recently viewed list', () => {
      const state = createTestSlice();

      const component: RecentlyViewedComponent = {
        id: '01p000000000001',
        name: 'AccountHandler',
        type: 'Class',
      };

      state.addToRecentlyViewed(component);
      expect(state.recentlyViewed).toEqual([component]);
    });

    it('removes duplicate entries and moves them to the front', () => {
      const state = createTestSlice();
      state.addToRecentlyViewed({ id: '01p000000000002', name: 'OrderHandler', type: 'Class' });
      state.addToRecentlyViewed({ id: '01p000000000001', name: 'AccountHandler', type: 'Class' });
      state.addToRecentlyViewed({ id: '01p000000000003', name: 'InvoiceTrigger', type: 'Trigger' });

      const component: RecentlyViewedComponent = {
        id: '01p000000000001',
        name: 'AccountHandler',
        type: 'Class',
      };

      state.addToRecentlyViewed(component);
      expect(state.recentlyViewed).toEqual([
        { id: '01p000000000001', name: 'AccountHandler', type: 'Class' },
        { id: '01p000000000003', name: 'InvoiceTrigger', type: 'Trigger' },
        { id: '01p000000000002', name: 'OrderHandler', type: 'Class' },
      ]);
    });

    it('caps the list at MAX_RECENTLY_VIEWED (8)', () => {
      const state = createTestSlice();

      const initialList: RecentlyViewedComponent[] = Array.from({ length: 8 }, (_, i) => ({
        id: `01p${String(i).padStart(15, '0')}`,
        name: `Component${i}`,
        type: i % 2 === 0 ? 'Class' : 'Trigger',
      }));

      for (const entry of initialList.slice().reverse()) {
        state.addToRecentlyViewed(entry);
      }

      const newComponent: RecentlyViewedComponent = {
        id: '01p000000000099',
        name: 'NewComponent',
        type: 'Class',
      };

      state.addToRecentlyViewed(newComponent);
      expect(state.recentlyViewed.length).toBe(8);
      expect(state.recentlyViewed[0]).toEqual(newComponent);
    });

    it('handles empty initial list', () => {
      const state = createTestSlice();

      const component: RecentlyViewedComponent = {
        id: '01p000000000001',
        name: 'AccountHandler',
        type: 'Class',
      };

      state.addToRecentlyViewed(component);
      expect(state.recentlyViewed).toEqual([component]);
    });

    it('preserves the type when re-adding a component', () => {
      const state = createTestSlice();
      state.addToRecentlyViewed({ id: '01p000000000001', name: 'MyTrigger', type: 'Trigger' });

      const sameComponent: RecentlyViewedComponent = {
        id: '01p000000000001',
        name: 'MyTrigger',
        type: 'Trigger',
      };

      state.addToRecentlyViewed(sameComponent);
      expect(state.recentlyViewed).toEqual([sameComponent]);
      expect(state.recentlyViewed[0].type).toBe('Trigger');
    });
  });
});

describe('viewSlice - navigation stack', () => {
  it('starts with an empty navigation stack', () => {
    useExplorerStore.setState({ navigationStack: [] });
    expect(useExplorerStore.getState().navigationStack).toEqual([]);
  });

  it('pushes entries onto the navigation stack', () => {
    useExplorerStore.setState({ navigationStack: [] });
    const entry: NavigationStackEntry = { id: '123', name: 'TestClass', type: 'Class' };

    useExplorerStore.getState().pushToNavigationStack(entry);

    expect(useExplorerStore.getState().navigationStack).toEqual([entry]);
  });

  it('pushes multiple entries onto the stack in order', () => {
    useExplorerStore.setState({ navigationStack: [] });
    const entry1: NavigationStackEntry = { id: '123', name: 'ClassA', type: 'Class' };
    const entry2: NavigationStackEntry = { id: '456', name: 'TriggerB', type: 'Trigger' };

    useExplorerStore.getState().pushToNavigationStack(entry1);
    useExplorerStore.getState().pushToNavigationStack(entry2);

    expect(useExplorerStore.getState().navigationStack).toEqual([entry1, entry2]);
  });

  it('pops entries from the top of the stack', () => {
    const entry1: NavigationStackEntry = { id: '123', name: 'ClassA', type: 'Class' };
    const entry2: NavigationStackEntry = { id: '456', name: 'TriggerB', type: 'Trigger' };

    useExplorerStore.setState({ navigationStack: [entry1, entry2] });

    const popped = useExplorerStore.getState().popFromNavigationStack();

    expect(popped).toEqual(entry2);
    expect(useExplorerStore.getState().navigationStack).toEqual([entry1]);
  });

  it('returns undefined when popping from an empty stack', () => {
    useExplorerStore.setState({ navigationStack: [] });

    const popped = useExplorerStore.getState().popFromNavigationStack();

    expect(popped).toBeUndefined();
    expect(useExplorerStore.getState().navigationStack).toEqual([]);
  });

  it('maintains LIFO (Last-In-First-Out) order on multiple pops', () => {
    const entry1: NavigationStackEntry = { id: '111', name: 'Class1', type: 'Class' };
    const entry2: NavigationStackEntry = { id: '222', name: 'Class2', type: 'Class' };
    const entry3: NavigationStackEntry = { id: '333', name: 'Trigger3', type: 'Trigger' };

    useExplorerStore.setState({ navigationStack: [entry1, entry2, entry3] });

    const first = useExplorerStore.getState().popFromNavigationStack();
    const second = useExplorerStore.getState().popFromNavigationStack();
    const third = useExplorerStore.getState().popFromNavigationStack();

    expect(first).toEqual(entry3);
    expect(second).toEqual(entry2);
    expect(third).toEqual(entry1);
    expect(useExplorerStore.getState().navigationStack).toEqual([]);
  });
});

describe('viewSlice - navigation history', () => {
  it('initializes with an empty navigation history', () => {
    useExplorerStore.setState({ navigationHistory: [] });
    const state = useExplorerStore.getState();
    expect(state.navigationHistory).toEqual([]);
  });

  it('pushes a navigation history entry', () => {
    useExplorerStore.setState({ navigationHistory: [] });
    const { pushNavigationHistory } = useExplorerStore.getState();

    pushNavigationHistory({ id: '001', name: 'TestClass', type: 'Class' });

    const state = useExplorerStore.getState();
    expect(state.navigationHistory).toEqual([{ id: '001', name: 'TestClass', type: 'Class' }]);
  });

  it('deduplicates consecutive identical entries', () => {
    useExplorerStore.setState({
      navigationHistory: [{ id: '001', name: 'TestClass', type: 'Class' }],
    });

    const { pushNavigationHistory } = useExplorerStore.getState();

    // Try to push the same entry again
    pushNavigationHistory({ id: '001', name: 'TestClass', type: 'Class' });

    // Should not duplicate
    const state = useExplorerStore.getState();
    expect(state.navigationHistory).toEqual([{ id: '001', name: 'TestClass', type: 'Class' }]);
  });

  it('allows different entries in sequence', () => {
    useExplorerStore.setState({
      navigationHistory: [{ id: '001', name: 'TestClass', type: 'Class' }],
    });

    const { pushNavigationHistory } = useExplorerStore.getState();

    // Push a different entry
    pushNavigationHistory({ id: '002', name: 'AnotherClass', type: 'Class' });

    const state = useExplorerStore.getState();
    expect(state.navigationHistory).toEqual([
      { id: '001', name: 'TestClass', type: 'Class' },
      { id: '002', name: 'AnotherClass', type: 'Class' },
    ]);
  });

  it('truncates navigation history to a specified index', () => {
    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'First', type: 'Class' },
        { id: '002', name: 'Second', type: 'Class' },
        { id: '003', name: 'Third', type: 'Trigger' },
        { id: '004', name: 'Fourth', type: 'Class' },
      ],
    });

    const { truncateNavigationHistory } = useExplorerStore.getState();

    // Truncate to index 1 (inclusive)
    truncateNavigationHistory(1);

    const state = useExplorerStore.getState();
    expect(state.navigationHistory).toEqual([
      { id: '001', name: 'First', type: 'Class' },
      { id: '002', name: 'Second', type: 'Class' },
    ]);
  });

  it('truncates to index 0 (keeping only first entry)', () => {
    useExplorerStore.setState({
      navigationHistory: [
        { id: '001', name: 'First', type: 'Class' },
        { id: '002', name: 'Second', type: 'Class' },
      ],
    });

    const { truncateNavigationHistory } = useExplorerStore.getState();

    truncateNavigationHistory(0);

    const state = useExplorerStore.getState();
    expect(state.navigationHistory).toEqual([{ id: '001', name: 'First', type: 'Class' }]);
  });
});
