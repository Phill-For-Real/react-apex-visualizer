import { ApexNodeShell, type ApexNodeProps } from './ApexNodeShell';

export function DataOperationNode({ data }: ApexNodeProps) {
  const operation = data.graphNode.data?.operation;
  return (
    <ApexNodeShell graphNode={data.graphNode} accentClassName="border-purple-400">
      {typeof operation === 'string' && (
        <div className="mt-1 inline-block rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
          {operation}
        </div>
      )}
    </ApexNodeShell>
  );
}
