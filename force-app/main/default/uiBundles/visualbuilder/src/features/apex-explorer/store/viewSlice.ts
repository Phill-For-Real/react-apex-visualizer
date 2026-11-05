export interface NodePosition {
  x: number;
  y: number;
}

/**
 * Status of the Phase 2 cross-component dependency fetch for the
 * currently-viewed class/trigger. This is transient UI state about an
 * in-flight/completed network call, not data derived from code - it
 * belongs in the view slice rather than the model slice, which holds only
 * the graph itself (see store/modelSlice.ts and docs/design.md section 6).
 */
export type DependencyFetchStatus = 'idle' | 'loading' | 'loaded' | 'unavailable';

/**
 * Status of the Phase 3 runtime-overlay (ApexLog) fetch + apply for the
 * currently-selected trace (`activeTraceId`). Transient UI state about an
 * in-flight/completed operation, not data derived from code or logs - it
 * belongs in the view slice, same reasoning as dependencyStatus above.
 */
export type RuntimeOverlayStatus = 'idle' | 'loading' | 'loaded' | 'unavailable';

export interface RecentlyViewedComponent {
  id: string;
  name: string;
  type: 'Class' | 'Trigger';
}

export interface NavigationStackEntry {
  id: string;
  name: string;
  type: 'Class' | 'Trigger';
}

/**
 * A navigation history entry representing a component that was loaded.
 * Used by NavigationBreadcrumb.tsx to render the breadcrumb trail.
 */
export interface NavigationHistoryEntry {
  id: string;
  name: string;
  type: 'Class' | 'Trigger';
}

export type MethodSortMode = 'declaration' | 'visibility' | 'alphabetical';

export interface ViewSlice {
  positions: Record<string, NodePosition>;
  collapsedGroups: string[];
  activeFilters: string[];
  activeTraceId: string | null;
  notes: Record<string, string>;
  dependencyStatus: DependencyFetchStatus;
  dependencyMessage: string | null;
  runtimeOverlayStatus: RuntimeOverlayStatus;
  runtimeOverlayMessage: string | null;
  /**
   * The node currently shown in the Phase 5 detail dialog (NodeDetailDialog.tsx),
   * set by ApexFlowCanvas.tsx's onNodeClick handler. Which node is
   * "selected" for this transient, UI-only purpose belongs in the view
   * slice, not the model slice - it's not data derived from code (see
   * docs/design.md section 6's model/view split).
   */
  selectedNodeId: string | null;
  /** Current text in the Phase 5 find-by-name search bar - view-only, like selectedNodeId above. */
  searchQuery: string;
  /** In-memory list of recently viewed classes/triggers - session-only, resets on page reload. */
  recentlyViewed: RecentlyViewedComponent[];
  /**
   * Navigation history stack for cross-component drill-down. Stores the
   * identity of previously-viewed components so they can be re-loaded when
   * the Back button is clicked. Stores just { id, name, type } and re-fetches
   * via the normal load pipeline, avoiding Graph caching duplication.
   */
  navigationStack: NavigationStackEntry[];
  /**
   * Navigation history stack for breadcrumb trail. Each successful component
   * load (from Browse Org or click-through navigation) pushes an entry.
   */
  navigationHistory: NavigationHistoryEntry[];
  /** Current method sort mode for reordering method nodes in the visualization. */
  methodSortMode: MethodSortMode;
  setPosition: (nodeId: string, position: NodePosition) => void;
  toggleGroupCollapsed: (groupId: string) => void;
  collapseAllGroups: (nodeIds: string[]) => void;
  expandAllGroups: () => void;
  setDependencyStatus: (status: DependencyFetchStatus, message?: string | null) => void;
  setActiveTraceId: (traceId: string | null) => void;
  setRuntimeOverlayStatus: (status: RuntimeOverlayStatus, message?: string | null) => void;
  setSelectedNodeId: (nodeId: string | null) => void;
  setSearchQuery: (query: string) => void;
  addToRecentlyViewed: (component: RecentlyViewedComponent) => void;
  pushToNavigationStack: (entry: NavigationStackEntry) => void;
  popFromNavigationStack: () => NavigationStackEntry | undefined;
  /**
   * Push a component onto the navigation history stack. Called after
   * successfully loading a component to record the navigation.
   */
  pushNavigationHistory: (entry: NavigationHistoryEntry) => void;
  /**
   * Truncate the navigation history to a specific index (used when clicking
   * a breadcrumb to go back). The history array is cut back to the given
   * index (inclusive).
   */
  truncateNavigationHistory: (index: number) => void;
  setMethodSortMode: (mode: MethodSortMode) => void;
}

const MAX_RECENTLY_VIEWED = 8;

export const createViewSlice = (
  set: (fn: (state: ViewSlice) => Partial<ViewSlice>) => void
): ViewSlice => ({
  positions: {},
  collapsedGroups: [],
  activeFilters: [],
  activeTraceId: null,
  notes: {},
  dependencyStatus: 'idle',
  dependencyMessage: null,
  runtimeOverlayStatus: 'idle',
  runtimeOverlayMessage: null,
  selectedNodeId: null,
  searchQuery: '',
  recentlyViewed: [],
  navigationStack: [],
  navigationHistory: [],
  methodSortMode: 'declaration',
  setPosition: (nodeId, position) =>
    set((state) => ({ positions: { ...state.positions, [nodeId]: position } })),
  toggleGroupCollapsed: (groupId) =>
    set((state) => ({
      collapsedGroups: state.collapsedGroups.includes(groupId)
        ? state.collapsedGroups.filter((id) => id !== groupId)
        : [...state.collapsedGroups, groupId],
    })),
  collapseAllGroups: (nodeIds) =>
    set(() => ({
      collapsedGroups: nodeIds,
    })),
  expandAllGroups: () =>
    set(() => ({
      collapsedGroups: [],
    })),
  setDependencyStatus: (dependencyStatus, dependencyMessage = null) =>
    set(() => ({ dependencyStatus, dependencyMessage })),
  setActiveTraceId: (activeTraceId) => set(() => ({ activeTraceId })),
  setRuntimeOverlayStatus: (runtimeOverlayStatus, runtimeOverlayMessage = null) =>
    set(() => ({ runtimeOverlayStatus, runtimeOverlayMessage })),
  setSelectedNodeId: (selectedNodeId) => set(() => ({ selectedNodeId })),
  setSearchQuery: (searchQuery) => set(() => ({ searchQuery })),
  addToRecentlyViewed: (component) =>
    set((state) => {
      // Remove any existing entry with the same id (to avoid duplicates)
      const filtered = state.recentlyViewed.filter((item) => item.id !== component.id);
      // Add the component to the front of the list
      const updated = [component, ...filtered];
      // Cap the list at MAX_RECENTLY_VIEWED
      return { recentlyViewed: updated.slice(0, MAX_RECENTLY_VIEWED) };
    }),
  pushToNavigationStack: (entry) =>
    set((state) => ({
      navigationStack: [...state.navigationStack, entry],
    })),
  popFromNavigationStack: () => {
    let poppedEntry: NavigationStackEntry | undefined;
    set((state) => {
      if (state.navigationStack.length > 0) {
        poppedEntry = state.navigationStack[state.navigationStack.length - 1];
        return {
          navigationStack: state.navigationStack.slice(0, -1),
        };
      }
      return {};
    });
    return poppedEntry;
  },
  pushNavigationHistory: (entry) =>
    set((state) => {
      // Avoid duplicate consecutive entries (same id and type)
      const last = state.navigationHistory[state.navigationHistory.length - 1];
      if (last && last.id === entry.id && last.type === entry.type) {
        return {};
      }
      return { navigationHistory: [...state.navigationHistory, entry] };
    }),
  truncateNavigationHistory: (index) =>
    set((state) => ({
      navigationHistory: state.navigationHistory.slice(0, index + 1),
    })),
  setMethodSortMode: (methodSortMode) => set(() => ({ methodSortMode })),
});
