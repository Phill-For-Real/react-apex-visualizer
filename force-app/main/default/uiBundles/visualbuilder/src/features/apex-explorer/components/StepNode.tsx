import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';

export function StepNode({ data }: ApexNodeProps) {
  return <ApexNodeShell graphNode={data.graphNode} accentClassName="border-gray-300" />;
}
