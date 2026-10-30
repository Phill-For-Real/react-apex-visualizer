import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';

export function DecisionNode({ data }: ApexNodeProps) {
  return <ApexNodeShell graphNode={data.graphNode} accentClassName="border-amber-400 rounded-xl" />;
}
