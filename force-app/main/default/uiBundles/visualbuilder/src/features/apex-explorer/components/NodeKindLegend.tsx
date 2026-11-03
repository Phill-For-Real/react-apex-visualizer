import type { NodeKind } from '../model/graph';

/**
 * Swatch colors mirror each node component's own accentClassName/border
 * color (see ProcessNode.tsx/StepNode.tsx/DecisionNode.tsx/
 * DataOperationNode.tsx/ExternalCallNode.tsx/LoopGroupNode.tsx/
 * TryCatchGroupNode.tsx/GenericGroupNode.tsx) so the legend stays visually
 * consistent with the actual node borders on the canvas rather than
 * introducing a second, unrelated color scheme.
 */
const NODE_KIND_SWATCH: Record<NodeKind, string> = {
  process: 'bg-white border-2 border-blue-400',
  step: 'bg-white border border-gray-300',
  decision: 'bg-white border border-amber-400',
  loop: 'border-2 border-dashed border-orange-400 bg-orange-50',
  tryCatch: 'border-2 border-dashed border-rose-400 bg-rose-50',
  dataOperation: 'bg-white border border-purple-400',
  externalCall: 'border border-dashed border-teal-400 bg-white',
  group: 'border-2 border-dashed border-slate-400 bg-slate-50',
};

const NODE_KIND_LABEL: Record<NodeKind, string> = {
  process: 'Class / Trigger',
  step: 'Step / Method',
  decision: 'Decision (if)',
  loop: 'Loop',
  tryCatch: 'Try / Catch',
  dataOperation: 'SOQL / DML',
  externalCall: 'External call',
  group: 'Group',
};

const ALL_KINDS: NodeKind[] = [
  'process',
  'step',
  'decision',
  'loop',
  'tryCatch',
  'dataOperation',
  'externalCall',
  'group',
];

/**
 * Small static legend mapping each NodeKind to the accent color/border
 * style already used by its node component, rendered as a corner overlay
 * on ApexFlowCanvas.tsx (same pattern as the existing dependency/runtime
 * overlay status notices there) so an admin unfamiliar with the diagram's
 * color coding has a reference without leaving the canvas.
 */
export function NodeKindLegend() {
  return (
    <div className="rounded bg-white/95 px-2 py-1.5 text-[10px] text-gray-700 shadow">
      <div className="mb-1 font-semibold text-gray-500">Node types</div>
      <ul className="space-y-0.5">
        {ALL_KINDS.map((kind) => (
          <li key={kind} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm ${NODE_KIND_SWATCH[kind]}`} />
            {NODE_KIND_LABEL[kind]}
          </li>
        ))}
      </ul>
    </div>
  );
}
