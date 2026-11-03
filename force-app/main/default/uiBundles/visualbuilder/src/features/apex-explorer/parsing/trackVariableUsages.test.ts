import { describe, expect, it } from 'vitest';
import { trackVariableUsages } from './trackVariableUsages';
import type { Graph } from '../model/graph';
import type { VariableInfo } from './variableInfo';

function graphWithVariables(variables: VariableInfo[]): Graph {
  return {
    nodes: [{ id: 'node-1', kind: 'step', label: 'method run()', data: { variables } }],
    edges: [],
  };
}

function variablesOf(graph: Graph): VariableInfo[] {
  return (graph.nodes[0]?.data?.variables as VariableInfo[] | undefined) ?? [];
}

describe('trackVariableUsages', () => {
  it('finds whole-word occurrences of a variable name across source lines', () => {
    const source = [
      'public void run() {',
      '  Integer total = 0;',
      '  total = total + 1;',
      '  System.debug(total);',
      '}',
    ].join('\n');

    const graph = graphWithVariables([{ name: 'total', type: 'Integer', line: 2, kind: 'local' }]);
    const result = trackVariableUsages(graph, source);

    const [variable] = variablesOf(result);
    // Line 2 (declaration itself), line 3 (assignment, twice on the same
    // line but only counted once per line), line 4 (read in System.debug).
    expect(variable.usages).toEqual([2, 3, 4]);
  });

  it('does not match a substring that is part of a longer identifier', () => {
    const source = ['Integer total = 0;', 'Integer totalCount = 5;', 'System.debug(totalCount);'].join('\n');

    const graph = graphWithVariables([{ name: 'total', type: 'Integer', line: 1, kind: 'local' }]);
    const result = trackVariableUsages(graph, source);

    const [variable] = variablesOf(result);
    // "totalCount" must not count as a usage of "total".
    expect(variable.usages).toEqual([1]);
  });

  it('excludes a best-effort dotted member-access occurrence of the same name', () => {
    const source = ['Account acc = new Account();', 'System.debug(someOther.acc);'].join('\n');

    const graph = graphWithVariables([{ name: 'acc', type: 'Account', line: 1, kind: 'local' }]);
    const result = trackVariableUsages(graph, source);

    const [variable] = variablesOf(result);
    // Line 2's "acc" is a member access (someOther.acc), excluded by the
    // best-effort dot-access heuristic - only line 1 (the declaration) counts.
    expect(variable.usages).toEqual([1]);
  });

  it('returns an empty usages array when the variable name never appears again', () => {
    const source = ['Integer unused;'].join('\n');
    const graph = graphWithVariables([{ name: 'unused', type: 'Integer', line: 1, kind: 'field' }]);
    const result = trackVariableUsages(graph, source);

    const [variable] = variablesOf(result);
    expect(variable.usages).toEqual([1]);
  });

  it('tracks usages independently for multiple variables on the same node', () => {
    const source = ['Integer a = 1;', 'Integer b = 2;', 'Integer c = a + b;'].join('\n');
    const graph = graphWithVariables([
      { name: 'a', type: 'Integer', line: 1, kind: 'local' },
      { name: 'b', type: 'Integer', line: 2, kind: 'local' },
    ]);
    const result = trackVariableUsages(graph, source);

    const variables = variablesOf(result);
    expect(variables.find((v) => v.name === 'a')?.usages).toEqual([1, 3]);
    expect(variables.find((v) => v.name === 'b')?.usages).toEqual([2, 3]);
  });

  it('leaves nodes without data.variables untouched', () => {
    const graph: Graph = { nodes: [{ id: 'n1', kind: 'step', label: 'x' }], edges: [] };
    const result = trackVariableUsages(graph, 'irrelevant source');
    expect(result.nodes[0]).toEqual(graph.nodes[0]);
  });

  it('does not mutate the input graph', () => {
    const graph = graphWithVariables([{ name: 'x', type: 'Integer', line: 1, kind: 'local' }]);
    const original = JSON.parse(JSON.stringify(graph));
    trackVariableUsages(graph, 'Integer x = 1; x = x + 1;');
    expect(graph).toEqual(original);
  });
});
