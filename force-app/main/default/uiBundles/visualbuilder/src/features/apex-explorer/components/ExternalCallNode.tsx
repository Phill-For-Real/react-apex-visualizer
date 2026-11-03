import { ArrowUpRight, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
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
 *
 * Phase 5 addition: a dependency target tagged isTriggerHandlerLink (see
 * mergeDependencyGraph.ts) gets a distinct accent color/border plus a
 * "Handler" badge, so an admin immediately sees "this is the trigger's
 * handler class" vs. an arbitrary cross-class reference. This is purely
 * additive styling/semantics - the click-through navigation behavior below
 * is unchanged for these nodes.
 */
export function ExternalCallNode({ data }: ApexNodeProps) {
  const { loadComponent, loading } = useApexComponentLoader();

  const dependencyData = data.graphNode.data as Partial<DependencyTargetData> | undefined;
  const componentId = dependencyData?.dependencyComponentId;
  const componentType = dependencyData?.dependencyComponentType;
  const isTriggerHandlerLink = dependencyData?.isTriggerHandlerLink === true;
  const loaderType = componentType ? NAVIGABLE_TYPE_TO_LOADER_TYPE[componentType] : undefined;
  const isNavigable = Boolean(componentId && loaderType);

  const handleClick = (e: React.MouseEvent) => {
    if (!componentId || !loaderType) return;
    // Stop this click from also bubbling up to ApexFlowCanvas.tsx's
    // onNodeClick (the Phase 5 node-detail-dialog trigger) - for a
    // navigable dependency node, a click should navigate into that
    // component's own diagram (this node's pre-existing Phase 2 behavior),
    // not pop open a detail dialog for the node being left behind.
    e.stopPropagation();
    void loadComponent({ id: componentId, name: data.graphNode.label, type: loaderType });
  };

  return (
    <div
      onClick={isNavigable ? handleClick : undefined}
      className={isNavigable ? 'cursor-pointer' : undefined}
      role={isNavigable ? 'button' : undefined}
      title={isNavigable ? `Open ${data.graphNode.label}` : undefined}
    >
      <ApexNodeShell
        graphNode={data.graphNode}
        accentClassName={
          isTriggerHandlerLink ? 'border-indigo-500 border-2 border-dashed' : 'border-teal-400 border-dashed'
        }
      >
        {isTriggerHandlerLink && (
          <div className="mt-1">
            <Badge className="gap-1 bg-indigo-600 text-white hover:bg-indigo-600">
              <Zap className="h-3 w-3" />
              Handler
            </Badge>
          </div>
        )}
        {isNavigable && (
          <div
            className={`mt-1 flex items-center gap-1 text-[10px] font-semibold ${
              isTriggerHandlerLink ? 'text-indigo-700' : 'text-teal-700'
            }`}
          >
            <ArrowUpRight className="h-3 w-3" />
            {loading ? 'Opening…' : 'Click to open'}
          </div>
        )}
      </ApexNodeShell>
    </div>
  );
}
