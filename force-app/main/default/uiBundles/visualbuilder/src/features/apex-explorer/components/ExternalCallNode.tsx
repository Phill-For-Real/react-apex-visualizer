import { ArrowUpRight } from 'lucide-react';
import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';
import { useApexComponentLoader } from '../hooks/useApexComponentLoader';
import type { DependencyTargetData } from '../parsing/mergeDependencyGraph';

const NAVIGABLE_TYPE_TO_LOADER_TYPE: Record<string, 'Class' | 'Trigger'> = {
  ApexClass: 'Class',
  ApexTrigger: 'Trigger',
};

/**
 * Renders both Phase 1's async-dispatch markers (e.g. "@future", "implements
 * Queueable") and Phase 2's cross-component dependency nodes. Only the
 * latter - identified by DependencyTargetData.dependencyComponentId on
 * GraphNode.data - are click-through-navigable: clicking one re-runs the
 * same load-and-render pipeline the org browser uses (useApexComponentLoader),
 * replacing the model slice's graph via setGraph so this "jumps into" the
 * target component's own Phase 1 diagram without leaving the page.
 */
export function ExternalCallNode({ data }: ApexNodeProps) {
  const { loadComponent, loading } = useApexComponentLoader();

  const dependencyData = data.graphNode.data as Partial<DependencyTargetData> | undefined;
  const componentId = dependencyData?.dependencyComponentId;
  const componentType = dependencyData?.dependencyComponentType;
  const loaderType = componentType ? NAVIGABLE_TYPE_TO_LOADER_TYPE[componentType] : undefined;
  const isNavigable = Boolean(componentId && loaderType);

  const handleClick = () => {
    if (!componentId || !loaderType) return;
    void loadComponent({ id: componentId, name: data.graphNode.label, type: loaderType });
  };

  return (
    <div
      onClick={isNavigable ? handleClick : undefined}
      className={isNavigable ? 'cursor-pointer' : undefined}
      role={isNavigable ? 'button' : undefined}
      title={isNavigable ? `Open ${data.graphNode.label}` : undefined}
    >
      <ApexNodeShell graphNode={data.graphNode} accentClassName="border-teal-400 border-dashed">
        {isNavigable && (
          <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-teal-700">
            <ArrowUpRight className="h-3 w-3" />
            {loading ? 'Opening…' : 'Click to open'}
          </div>
        )}
      </ApexNodeShell>
    </div>
  );
}
