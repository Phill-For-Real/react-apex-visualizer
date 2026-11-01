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
  setPosition: (nodeId: string, position: NodePosition) => void;
  toggleGroupCollapsed: (groupId: string) => void;
  setDependencyStatus: (status: DependencyFetchStatus, message?: string | null) => void;
  setActiveTraceId: (traceId: string | null) => void;
  setRuntimeOverlayStatus: (status: RuntimeOverlayStatus, message?: string | null) => void;
}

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
  setPosition: (nodeId, position) =>
    set((state) => ({ positions: { ...state.positions, [nodeId]: position } })),
  toggleGroupCollapsed: (groupId) =>
    set((state) => ({
      collapsedGroups: state.collapsedGroups.includes(groupId)
        ? state.collapsedGroups.filter((id) => id !== groupId)
        : [...state.collapsedGroups, groupId],
    })),
  setDependencyStatus: (dependencyStatus, dependencyMessage = null) =>
    set(() => ({ dependencyStatus, dependencyMessage })),
  setActiveTraceId: (activeTraceId) => set(() => ({ activeTraceId })),
  setRuntimeOverlayStatus: (runtimeOverlayStatus, runtimeOverlayMessage = null) =>
    set(() => ({ runtimeOverlayStatus, runtimeOverlayMessage })),
});
