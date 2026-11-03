import type { Graph } from '../model/graph';
import type { VariableInfo } from './variableInfo';

/**
 * Augments a parsed Graph's `data.variables` (attached by
 * ApexGraphVisitor.ts - see variableInfo.ts) with `usages`: the line
 * numbers where each variable's name appears to be read or written,
 * following the same pattern as flagGovernorLimitSmells.ts/
 * mergeDependencyGraph.ts - a pure post-processing step run over an
 * already-parsed Graph, invoked from apexToGraph.ts right after the
 * visitor produces its result.
 *
 * IMPORTANT - this is a best-effort, textual, NOT scope-aware pass:
 * - It finds every whole-word occurrence of a variable's name anywhere in
 *   the source text, line by line. It does NOT know about scoping,
 *   shadowing, or whether a line with the same identifier text is actually
 *   referring to this declaration or an unrelated variable/field/method of
 *   the same name declared elsewhere (e.g. a parameter named `id` on one
 *   method and a local also named `id` in a different method will each
 *   report every `id` occurrence in the whole file, not just their own).
 * - It does not distinguish "this identifier is this variable" from "this
 *   identifier happens to match, e.g. as part of a different type's field
 *   access" (`foo.bar` where `bar` is also some other variable's name) -
 *   a dotted member access after `.` is excluded on a best-effort basis
 *   (see DOT_ACCESS_EXCLUSION below) but this is not a full resolver.
 * - Building a precise version would require a real symbol table/scope
 *   resolver, which is explicitly out of scope for this project (see
 *   docs/design.md section 7's non-goals: "not a full Apex compiler or
 *   type-checker"). This is deliberately "looks like this identifier
 *   appears on these lines," not a guarantee.
 * - The declaration line itself is included in `usages` if the name
 *   textually recurs there (e.g. `Integer total = total + 1;` would be
 *   unusual Apex, but the regex doesn't special-case the declaration
 *   statement) - callers that want "usages other than the declaration"
 *   should filter out the known declaration line themselves.
 */
export function trackVariableUsages(graph: Graph, source: string): Graph {
  const sourceLines = source.split('\n');

  const nodes = graph.nodes.map((node) => {
    const variables = node.data?.variables as VariableInfo[] | undefined;
    if (!variables || variables.length === 0) {
      return node;
    }

    const updatedVariables = variables.map((variable) => ({
      ...variable,
      usages: findUsageLines(variable.name, sourceLines),
    }));

    return { ...node, data: { ...node.data, variables: updatedVariables } };
  });

  return { nodes, edges: graph.edges };
}

/**
 * Scans every source line for a whole-word match of `name`, skipping
 * identifiers that immediately follow a `.` (a best-effort filter for
 * member-access expressions like `someObject.name` referring to a
 * different `name` than the variable being tracked - not a complete
 * exclusion, just a cheap heuristic to cut down obvious false positives).
 */
function findUsageLines(name: string, sourceLines: string[]): number[] {
  // No `g` flag: each call below is a fresh match attempt against one
  // line, so there's no risk of a stateful `lastIndex` carrying over
  // (incorrectly) from a previous line's search, which a shared `g`-flagged
  // RegExp's repeated .test() calls would otherwise do.
  const wordBoundaryPattern = new RegExp(`(?<![.\\w])${escapeRegExp(name)}(?!\\w)`);
  const lines: number[] = [];

  sourceLines.forEach((lineText, index) => {
    if (wordBoundaryPattern.test(lineText)) {
      lines.push(index + 1); // 1-indexed, matching SourceRef/VariableInfo.line convention
    }
  });

  return lines;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
