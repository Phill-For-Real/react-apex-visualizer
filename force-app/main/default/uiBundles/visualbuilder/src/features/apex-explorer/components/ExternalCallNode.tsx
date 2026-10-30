import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';

export function ExternalCallNode({ data }: ApexNodeProps) {
  return <ApexNodeShell graphNode={data.graphNode} accentClassName="border-teal-400 border-dashed" />;
}
