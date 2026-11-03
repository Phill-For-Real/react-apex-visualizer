import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useExplorerStore } from '../store/explorerStore';
import type { GraphNode } from '../model/graph';
import type { VariableInfo } from '../parsing/variableInfo';
import type { DependencyTargetData } from '../parsing/mergeDependencyGraph';

const KIND_LABEL: Record<GraphNode['kind'], string> = {
  process: 'Class / Trigger',
  step: 'Step',
  decision: 'Decision',
  loop: 'Loop',
  tryCatch: 'Try / Catch',
  dataOperation: 'Data operation',
  externalCall: 'External call',
  group: 'Group',
};

/**
 * Slices the exact original source text for a node's sourceRef line range
 * out of the full source string held in the model slice - this is the
 * "full source" the detail view shows, as opposed to the single-line
 * truncated label every node already shows inline (see
 * ApexGraphVisitor.ts's originalText(), which deliberately truncates/
 * collapses whitespace for node labels).
 */
function sliceSourceLines(sourceText: string, startLine: number, endLine: number): string {
  if (!sourceText) return '';
  const lines = sourceText.split('\n');
  // sourceRef lines are 1-indexed; guard against an out-of-range ref (e.g.
  // a synthesized node with no real source, which shouldn't reach here
  // since callers only invoke this when sourceRef is present, but a
  // mismatched source/graph pairing after a reparse is still possible).
  return lines.slice(Math.max(0, startLine - 1), endLine).join('\n');
}

function VariableList({ variables }: { variables: VariableInfo[] }) {
  if (variables.length === 0) {
    return <p className="text-sm text-gray-500">No variables declared here.</p>;
  }

  return (
    <ul className="space-y-2">
      {variables.map((variable) => (
        <li key={`${variable.kind}-${variable.name}-${variable.line}`} className="rounded border p-2 text-sm">
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold">{variable.name}</span>
            <Badge variant="outline">{variable.kind}</Badge>
            <span className="font-mono text-xs text-gray-500">{variable.type}</span>
          </div>
          <div className="mt-1 text-xs text-gray-500">
            declared line {variable.line}
            {variable.usages && variable.usages.length > 0 && (
              <>
                {' · used on line'}
                {variable.usages.length > 1 ? 's ' : ' '}
                {variable.usages.join(', ')}
              </>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Phase 5 click-for-detail view: shows a clicked node's full original
 * source text (sliced from the model slice's sourceText by
 * sourceRef.startLine/endLine, not just the one-line truncated label every
 * node already shows inline) plus the variables in scope at/under that
 * node (data.variables, from ApexGraphVisitor.ts + trackVariableUsages.ts).
 * For the top-level `process` node, also surfaces class/trigger-level
 * metadata already present on the graph.
 *
 * Uses the shadcn Dialog (modal) rather than Popover: a node's full source
 * text plus its variable list can be a lot of content, and a Popover's
 * fixed ~288px width (see popover.tsx) would be cramped for a multi-line
 * code block - a centered modal gives room to breathe and is the more
 * conventional pattern for "inspect this item in detail" in this app
 * (ApexLogPicker/ApexSourceBrowser already use full-width Card layouts for
 * comparable amounts of content).
 *
 * `selectedNodeId` lives in the view slice (see viewSlice.ts) - which node
 * is open in this dialog is transient UI state, not data derived from code.
 */
export function NodeDetailDialog() {
  const selectedNodeId = useExplorerStore((state) => state.selectedNodeId);
  const setSelectedNodeId = useExplorerStore((state) => state.setSelectedNodeId);
  const graph = useExplorerStore((state) => state.graph);
  const sourceText = useExplorerStore((state) => state.sourceText);

  const node = selectedNodeId ? graph.nodes.find((n) => n.id === selectedNodeId) : undefined;
  const isOpen = Boolean(node);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSelectedNodeId(null);
    }
  };

  if (!node) {
    // Still render the Dialog shell (closed) so it doesn't unmount/remount
    // on every selection change - harmless either way since Radix handles
    // a null/undefined open target fine, but keeps this component's own
    // logic simple: one early return, no separate "nothing selected" branch
    // inside the JSX below.
    return <Dialog open={false} onOpenChange={handleOpenChange} />;
  }

  const variables = (node.data?.variables as VariableInfo[] | undefined) ?? [];
  const dependencyData = node.data as Partial<DependencyTargetData> | undefined;
  const sourceSnippet = node.sourceRef
    ? sliceSourceLines(sourceText, node.sourceRef.startLine, node.sourceRef.endLine)
    : '';

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono break-words">{node.label}</DialogTitle>
          <DialogDescription>
            {KIND_LABEL[node.kind]}
            {node.sourceRef && ` · lines ${node.sourceRef.startLine}-${node.sourceRef.endLine}`}
          </DialogDescription>
        </DialogHeader>

        {node.kind === 'process' && (
          <div className="rounded border bg-gray-50 p-3 text-sm">
            <div className="font-semibold">Class / Trigger metadata</div>
            <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
              <dt className="text-gray-500">Name</dt>
              <dd className="font-mono">{node.label}</dd>
              <dt className="text-gray-500">Kind</dt>
              <dd>{/^trigger\s/i.test(node.label) ? 'Trigger' : 'Class'}</dd>
              {dependencyData?.dependencyComponentType && (
                <>
                  <dt className="text-gray-500">Dependency type</dt>
                  <dd>{String(dependencyData.dependencyComponentType)}</dd>
                </>
              )}
              {dependencyData?.isTriggerHandlerLink && (
                <>
                  <dt className="text-gray-500">Role</dt>
                  <dd>Trigger handler class</dd>
                </>
              )}
              <dt className="text-gray-500">Direct children</dt>
              <dd>{node.children?.length ?? 0}</dd>
            </dl>
          </div>
        )}

        <div>
          <div className="mb-1 text-sm font-semibold">Source</div>
          {sourceSnippet ? (
            <pre className="max-h-64 overflow-auto rounded border bg-gray-900 p-3 text-xs text-gray-100">
              <code>{sourceSnippet}</code>
            </pre>
          ) : (
            <p className="text-sm text-gray-500">No source available for this node.</p>
          )}
        </div>

        <div>
          <div className="mb-1 text-sm font-semibold">Variables in scope</div>
          <VariableList variables={variables} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
