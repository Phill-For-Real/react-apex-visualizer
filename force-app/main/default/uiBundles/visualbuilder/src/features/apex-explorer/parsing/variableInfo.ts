/**
 * Describes one field/local-variable/parameter declaration discovered by
 * ApexGraphVisitor. Attached onto the owning container GraphNode via the
 * existing `GraphNode.data.variables` escape hatch (see model/graph.ts's
 * comment on `data`) - not a new top-level Graph schema field, consistent
 * with how `operation`/`dmlType` are already stored there.
 *
 * `usages` is populated by a later pure pass (trackVariableUsages.ts) that
 * does a best-effort textual scan of the original source for this
 * identifier - see that file for the precision caveats. It is left
 * undefined by the visitor itself.
 */
export interface VariableInfo {
  name: string;
  type: string;
  /** Source line of the declaration itself. */
  line: number;
  kind: 'field' | 'local' | 'parameter';
  /** Line numbers where this variable name appears to be read/written, best-effort - see trackVariableUsages.ts. */
  usages?: number[];
}
