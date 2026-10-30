export interface NodePosition {
  x: number;
  y: number;
}

export interface ViewSlice {
  positions: Record<string, NodePosition>;
  collapsedGroups: string[];
  activeFilters: string[];
  activeTraceId: string | null;
  notes: Record<string, string>;
  setPosition: (nodeId: string, position: NodePosition) => void;
  toggleGroupCollapsed: (groupId: string) => void;
}

export const createViewSlice = (
  set: (fn: (state: ViewSlice) => Partial<ViewSlice>) => void
): ViewSlice => ({
  positions: {},
  collapsedGroups: [],
  activeFilters: [],
  activeTraceId: null,
  notes: {},
  setPosition: (nodeId, position) =>
    set((state) => ({ positions: { ...state.positions, [nodeId]: position } })),
  toggleGroupCollapsed: (groupId) =>
    set((state) => ({
      collapsedGroups: state.collapsedGroups.includes(groupId)
        ? state.collapsedGroups.filter((id) => id !== groupId)
        : [...state.collapsedGroups, groupId],
    })),
});
