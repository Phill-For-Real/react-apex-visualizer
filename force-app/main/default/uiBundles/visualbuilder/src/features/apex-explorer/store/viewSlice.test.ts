import { describe, expect, it } from 'vitest';
import { createViewSlice, type ViewSlice } from './viewSlice';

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
});
