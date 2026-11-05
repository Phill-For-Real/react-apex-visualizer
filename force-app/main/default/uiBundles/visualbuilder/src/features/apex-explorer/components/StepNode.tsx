import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';
import { GroupCollapseToggle } from './GroupCollapseToggle';

export function StepNode({ data }: ApexNodeProps) {
  const hasChildren = data.graphNode.children && data.graphNode.children.length > 0;

  return (
    <div className="relative">
      {hasChildren && (
        <div className="absolute -top-2 -left-3 z-10">
          <GroupCollapseToggle nodeId={data.graphNode.id} />
        </div>
      )}
      <ApexNodeShell graphNode={data.graphNode} accentClassName="border-gray-300" />
    </div>
  );
}
