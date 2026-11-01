import type { Graph, GraphNode } from '../model/graph';
import type {
  ApexLogEvent,
  CodeUnitStartedEvent,
  ParsedApexLog,
  SoqlExecuteBeginEvent,
  DmlBeginEvent,
} from './parseApexLog';
import { elapsedMillisBetween, eventsOfType } from './parseApexLog';

/**
 * Augments a parsed Graph with runtime data extracted from a parsed
 * ApexLog, following the same pattern as flagGovernorLimitSmells.ts and
 * mergeDependencyGraph.ts: a pure post-processing step over an
 * already-parsed Graph, run after parseApexToGraph (and, if present,
 * mergeDependencyGraph) rather than folded into the log parser or the
 * Apex-AST visitor.
 *
 * What this attaches:
 * - `runtimeStat` annotations on `dataOperation` nodes: { rows, elapsedMs }
 *   aggregated across every time that source line executed (a SOQL/DML
 *   statement inside a loop runs once per iteration; the node shows the
 *   totals, which is also what a governor-limit reviewer actually cares
 *   about).
 * - `runtimeStat` annotations on `loop` nodes: { iterations } - a proxy
 *   computed by counting how many times a child dataOperation's line
 *   number recurs within the loop's own sourceRef range, since ApexLog has
 *   no single "LOOP_ITERATION" event type.
 * - `exception` annotations on whichever node's sourceRef range contains an
 *   EXCEPTION_THROWN event's line.
 * - Async-boundary stitching: when the log's CODE_UNIT_STARTED events show
 *   execution continuing into a different class/trigger than the one
 *   currently being viewed (e.g. a trigger enqueueing a Queueable that then
 *   runs), either connects to the matching externalCall node already in the
 *   graph (typically added by Phase 2's mergeDependencyGraph) or synthesizes
 *   one - plus a connecting edge - so the diagram renders as one stitched
 *   sequence instead of leaving the handoff implicit.
 */
export function applyRuntimeOverlay(graph: Graph, parsedLog: ParsedApexLog): Graph {
  let nodes: GraphNode[] = graph.nodes.map((node) => ({
    ...node,
    annotations: [...(node.annotations ?? [])],
  }));
  let edges = [...graph.edges];

  applyDataOperationStats(nodes, parsedLog);
  applyLoopIterationCounts(nodes, parsedLog);
  applyExceptionAnnotations(nodes, parsedLog);

  const stitchResult = applyAsyncStitching(nodes, edges, parsedLog);
  nodes = stitchResult.nodes;
  edges = stitchResult.edges;

  return { nodes, edges };
}

interface AggregatedStat {
  occurrences: number;
  rows: number;
  elapsedMs: number;
}

/**
 * Pairs BEGIN/END events of the matching kind in log order (FIFO: Apex
 * executes SOQL/DML statements sequentially within one thread, so the Nth
 * BEGIN always completes before/at the Nth subsequent END of the same
 * type), and aggregates rows + elapsed time per source line number.
 */
function aggregateSoqlStatsByLine(events: ApexLogEvent[]): Map<number, AggregatedStat> {
  const begins = eventsOfType({ events }, 'SOQL_EXECUTE_BEGIN');
  const ends = eventsOfType({ events }, 'SOQL_EXECUTE_END');
  const byLine = new Map<number, AggregatedStat>();

  const pending: SoqlExecuteBeginEvent[] = [...begins];
  for (const end of ends) {
    const beginIndex = pending.findIndex((b) => b.line === end.line);
    const begin = beginIndex >= 0 ? pending.splice(beginIndex, 1)[0] : undefined;
    if (!begin) continue;

    const existing = byLine.get(end.line) ?? { occurrences: 0, rows: 0, elapsedMs: 0 };
    existing.occurrences += 1;
    existing.rows += end.rows;
    existing.elapsedMs += elapsedMillisBetween(begin.timestampNanos, end.timestampNanos);
    byLine.set(end.line, existing);
  }

  return byLine;
}

/**
 * DML_BEGIN already carries the row count; DML_END carries no fields at
 * all, so elapsed time comes purely from the timestamp delta between the
 * two. Same FIFO pairing strategy as SOQL.
 */
function aggregateDmlStatsByLine(events: ApexLogEvent[]): Map<number, AggregatedStat> {
  const begins = eventsOfType({ events }, 'DML_BEGIN');
  const ends = eventsOfType({ events }, 'DML_END');
  const byLine = new Map<number, AggregatedStat>();

  const pending: DmlBeginEvent[] = [...begins];
  for (const end of ends) {
    const beginIndex = pending.findIndex((b) => b.line === end.line);
    const begin = beginIndex >= 0 ? pending.splice(beginIndex, 1)[0] : undefined;
    if (!begin) continue;

    const existing = byLine.get(end.line) ?? { occurrences: 0, rows: 0, elapsedMs: 0 };
    existing.occurrences += 1;
    existing.rows += begin.rows;
    existing.elapsedMs += elapsedMillisBetween(begin.timestampNanos, end.timestampNanos);
    byLine.set(end.line, existing);
  }

  return byLine;
}

function applyDataOperationStats(nodes: GraphNode[], parsedLog: ParsedApexLog): void {
  const soqlStatsByLine = aggregateSoqlStatsByLine(parsedLog.events);
  const dmlStatsByLine = aggregateDmlStatsByLine(parsedLog.events);

  for (const node of nodes) {
    if (node.kind !== 'dataOperation' || !node.sourceRef) continue;

    const operation = node.data?.operation;
    const stats =
      operation === 'SOQL'
        ? soqlStatsByLine.get(node.sourceRef.startLine)
        : operation === 'DML'
          ? dmlStatsByLine.get(node.sourceRef.startLine)
          : undefined;

    if (!stats || stats.occurrences === 0) continue;

    node.annotations = [
      ...(node.annotations ?? []).filter((a) => a.type !== 'runtimeStat'),
      {
        type: 'runtimeStat',
        severity: 'info',
        data: { rows: stats.rows, elapsedMs: stats.elapsedMs, occurrences: stats.occurrences },
      },
    ];
  }
}

/** Mirrors flagGovernorLimitSmells.ts's descendant-closure helper. */
function descendantIds(nodesById: Map<string, GraphNode>, nodeId: string): Set<string> {
  const visited = new Set<string>();
  const stack = [...(nodesById.get(nodeId)?.children ?? [])];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || visited.has(id)) continue;
    visited.add(id);
    const node = nodesById.get(id);
    if (node?.children) {
      stack.push(...node.children);
    }
  }
  return visited;
}

function applyLoopIterationCounts(nodes: GraphNode[], parsedLog: ParsedApexLog): void {
  const nodesById = new Map(nodes.map((n) => [n.id, n]));
  const loopNodes = nodes.filter((n) => n.kind === 'loop');

  const soqlLineCounts = countEventsByLine(eventsOfType(parsedLog, 'SOQL_EXECUTE_BEGIN').map((e) => e.line));
  const dmlLineCounts = countEventsByLine(eventsOfType(parsedLog, 'DML_BEGIN').map((e) => e.line));

  for (const loop of loopNodes) {
    const descendants = descendantIds(nodesById, loop.id);
    let maxIterations = 0;

    for (const id of descendants) {
      const node = nodesById.get(id);
      if (!node || node.kind !== 'dataOperation' || !node.sourceRef) continue;

      const lineCounts = node.data?.operation === 'SOQL' ? soqlLineCounts : dmlLineCounts;
      const count = lineCounts.get(node.sourceRef.startLine) ?? 0;
      maxIterations = Math.max(maxIterations, count);
    }

    if (maxIterations > 0) {
      loop.annotations = [
        ...(loop.annotations ?? []).filter((a) => a.type !== 'runtimeStat'),
        { type: 'runtimeStat', severity: 'info', data: { iterations: maxIterations } },
      ];
    }
  }
}

function countEventsByLine(lines: number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const line of lines) {
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return counts;
}

function applyExceptionAnnotations(nodes: GraphNode[], parsedLog: ParsedApexLog): void {
  const exceptions = eventsOfType(parsedLog, 'EXCEPTION_THROWN');
  if (exceptions.length === 0) return;

  for (const exception of exceptions) {
    // Attach to the innermost (smallest range) node whose sourceRef
    // contains the exception's line, so a nested dataOperation/step is
    // preferred over an enclosing loop/process container.
    let bestMatch: GraphNode | undefined;
    let bestRangeSize = Infinity;

    for (const node of nodes) {
      if (!node.sourceRef) continue;
      const { startLine, endLine } = node.sourceRef;
      if (exception.line < startLine || exception.line > endLine) continue;
      const rangeSize = endLine - startLine;
      if (rangeSize < bestRangeSize) {
        bestRangeSize = rangeSize;
        bestMatch = node;
      }
    }

    if (!bestMatch) continue;

    bestMatch.annotations = [
      ...(bestMatch.annotations ?? []),
      {
        type: 'exception',
        severity: 'critical',
        data: { exceptionType: exception.exceptionType, message: exception.message },
      },
    ];
  }
}

/**
 * Normalizes a CODE_UNIT_STARTED typeRef (e.g. "__sfdc_trigger/AccountTrigger",
 * "MyNamespace.MyQueueable", "MyClass$InnerClass") down to the outer
 * component's simple name, so it can be compared against graph node labels
 * (which use simple names - see ApexGraphVisitor.ts / mergeDependencyGraph.ts).
 */
function simpleNameFromTypeRef(typeRef: string): string {
  const withoutTriggerPrefix = typeRef.replace(/^__sfdc_trigger\//, '');
  const lastSegment = withoutTriggerPrefix.split('.').pop() ?? withoutTriggerPrefix;
  return lastSegment.split('$')[0];
}

function rootComponentSimpleName(nodes: GraphNode[]): string | undefined {
  const rootNode = nodes.find((n) => n.kind === 'process');
  if (!rootNode) return undefined;
  return rootNode.label.replace(/^trigger\s+/i, '').trim();
}

const ASYNC_DISPATCH_LABEL_PATTERN = /enqueuejob|@future|publish|implements (queueable|batchable|schedulable)/i;

/**
 * The highest-value feature in this layer (per docs/design.md section 4):
 * stitches an async handoff - e.g. a trigger enqueueing a Queueable - into
 * one connected diagram instead of leaving it implicit. Scope: demonstrates
 * ONE such stitched sequence per log, driven by the first CODE_UNIT_STARTED
 * whose component differs from the one currently being viewed; exhaustive
 * multi-hop async chains are not required (see docs/design.md section 10).
 */
function applyAsyncStitching(
  nodes: GraphNode[],
  edges: Graph['edges'],
  parsedLog: ParsedApexLog
): { nodes: GraphNode[]; edges: Graph['edges'] } {
  const rootName = rootComponentSimpleName(nodes);
  if (!rootName) return { nodes, edges };

  const codeUnits = eventsOfType(parsedLog, 'CODE_UNIT_STARTED');
  const continuation = findAsyncContinuation(codeUnits, rootName);
  if (!continuation) return { nodes, edges };

  const continuationName = simpleNameFromTypeRef(continuation.typeRef ?? continuation.name);

  const newNodes = [...nodes];
  const newEdges = [...edges];

  // Prefer connecting to a node Phase 2's dependency merge already added
  // for this component, so the async target and the static dependency
  // target are visually the same node rather than a duplicate. Exclude
  // nodes that look like the *dispatch* marker itself (e.g.
  // "enqueueJob(new SyncAccountsQueueable())") - those also happen to
  // contain the continuation's name as a substring, but they represent the
  // call site, not the target component.
  let targetNode = newNodes.find(
    (n) =>
      n.kind === 'externalCall' &&
      !ASYNC_DISPATCH_LABEL_PATTERN.test(n.label) &&
      n.label.toLowerCase().includes(continuationName.toLowerCase())
  );

  if (!targetNode) {
    targetNode = {
      id: `runtime-continuation-${continuationName}`,
      kind: 'externalCall',
      label: `${continuationName} (async continuation, from log)`,
      data: { isRuntimeContinuation: true },
    };
    newNodes.push(targetNode);
  }

  // Mark the target so the UI can distinguish "this is where the log shows
  // execution actually continuing" from a purely static dependency guess.
  targetNode.annotations = [
    ...(targetNode.annotations ?? []).filter((a) => a.type !== 'note' || a.data?.asyncContinuation !== true),
    {
      type: 'note',
      severity: 'info',
      data: { asyncContinuation: true, codeUnit: continuation.name },
    },
  ];

  // The dispatch point: an existing externalCall/async-marker node (e.g.
  // "enqueueJob(...)" or "implements Queueable") if one was already
  // produced by the Phase 1 parser, otherwise fall back to the root process
  // node itself so the edge always has somewhere valid to originate from.
  const dispatchNode =
    newNodes.find((n) => n.kind === 'externalCall' && ASYNC_DISPATCH_LABEL_PATTERN.test(n.label)) ??
    newNodes.find((n) => n.kind === 'process');

  if (dispatchNode && dispatchNode.id !== targetNode.id) {
    const edgeAlreadyExists = newEdges.some(
      (e) => e.source === dispatchNode.id && e.target === targetNode?.id
    );
    if (!edgeAlreadyExists) {
      newEdges.push({
        id: `runtime-continuation-edge-${continuationName}`,
        source: dispatchNode.id,
        target: targetNode.id,
        kind: 'invokes',
        label: 'continues (from log)',
      });
    }
  }

  return { nodes: newNodes, edges: newEdges };
}

function findAsyncContinuation(
  codeUnits: CodeUnitStartedEvent[],
  rootName: string
): CodeUnitStartedEvent | undefined {
  return codeUnits.find((unit) => {
    const simpleName = simpleNameFromTypeRef(unit.typeRef ?? unit.name);
    return simpleName.length > 0 && simpleName.toLowerCase() !== rootName.toLowerCase();
  });
}
