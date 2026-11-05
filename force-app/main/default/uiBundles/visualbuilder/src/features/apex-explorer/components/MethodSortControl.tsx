import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../../components/ui/select';
import { useExplorerStore } from '../store/explorerStore';
import type { MethodSortMode } from '../store/viewSlice';

const SORT_OPTIONS: Array<{ value: MethodSortMode; label: string; description: string }> = [
  { value: 'declaration', label: 'Declaration order', description: 'As declared in the source' },
  { value: 'visibility', label: 'By visibility', description: 'Global → Public → Protected → Private' },
  { value: 'alphabetical', label: 'Alphabetical', description: 'A–Z by method name' },
];

/**
 * Dropdown control to change the method sort mode, letting admins reorganize
 * method nodes in the visualization without re-parsing. The selected mode is
 * stored in the view slice and applied during graph layout (see ApexFlowCanvas.tsx).
 */
export function MethodSortControl() {
  const methodSortMode = useExplorerStore((state) => state.methodSortMode);
  const setMethodSortMode = useExplorerStore((state) => state.setMethodSortMode);

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3 shadow-sm">
      <div className="mb-2 text-xs font-semibold text-gray-700">Method sort</div>
      <Select value={methodSortMode} onValueChange={(val) => setMethodSortMode(val as MethodSortMode)}>
        <SelectTrigger size="sm" className="w-full text-xs">
          <SelectValue placeholder="Select sort mode" />
        </SelectTrigger>
        <SelectContent>
          {SORT_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <div className="flex flex-col">
                <div className="font-medium">{option.label}</div>
                <div className="text-xs text-gray-500">{option.description}</div>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
