import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';

export function ProcessNode({ data }: ApexNodeProps) {
  return <ApexNodeShell graphNode={data.graphNode} accentClassName="border-blue-400 border-2" />;
}
