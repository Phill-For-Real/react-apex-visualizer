import { describe, expect, it } from 'vitest';
import { collapseGroups, getCollapsibleNodeIds } from './collapseGroups';
import type { Graph } from '../model/graph';

function sampleGraph(): Graph {
  return {
    nodes: [
      { id: 'process-1', kind: 'process', label: 'Foo', children: ['loop-1'] },
      { id: 'loop-1', kind: 'loop', label: 'for (...)', children: ['step-1'] },
      { id: 'step-1', kind: 'dataOperation', label: '[SELECT ...]', children: [] },
    ],
    edges: [
      { id: 'e1', source: 'process-1', target: 'loop-1', kind: 'control' },
      { id: 'e2', source: 'loop-1', target: 'step-1', kind: 'control' },
    ],
  };
}

describe('collapseGroups', () => {
  it('returns the graph unchanged when nothing is collapsed', () => {
    const graph = sampleGraph();
    expect(collapseGroups(graph, [])).toBe(graph);
  });

  it('hides descendants of a collapsed group node but keeps the group itself', () => {
    const graph = sampleGraph();
    const result = collapseGroups(graph, ['loop-1']);

    expect(result.nodes.map((n) => n.id).sort()).toEqual(['loop-1', 'process-1']);
    const loopNode = result.nodes.find((n) => n.id === 'loop-1');
    expect(loopNode?.children).toEqual([]);
  });

  it('drops edges whose endpoint was hidden', () => {
    const graph = sampleGraph();
    const result = collapseGroups(graph, ['loop-1']);
    expect(result.edges).toEqual([{ id: 'e1', source: 'process-1', target: 'loop-1', kind: 'control' }]);
  });

  it('hides transitively nested descendants for a multi-level collapse', () => {
    const graph: Graph = {
      nodes: [
        { id: 'root', kind: 'process', label: 'Foo', children: ['outer'] },
        { id: 'outer', kind: 'loop', label: 'outer loop', children: ['inner'] },
        { id: 'inner', kind: 'loop', label: 'inner loop', children: ['leaf'] },
        { id: 'leaf', kind: 'dataOperation', label: 'leaf', children: [] },
      ],
      edges: [],
    };
    const result = collapseGroups(graph, ['outer']);
    expect(result.nodes.map((n) => n.id).sort()).toEqual(['outer', 'root']);
  });

  it('ignores a collapsedGroups id that does not match any node', () => {
    const graph = sampleGraph();
    const result = collapseGroups(graph, ['nonexistent']);
    expect(result).toBe(graph);
  });

  it('leaves an expanded group with no children unaffected', () => {
    const graph: Graph = {
      nodes: [{ id: 'process-1', kind: 'process', label: 'Foo', children: [] }],
      edges: [],
    };
    const result = collapseGroups(graph, ['process-1']);
    expect(result.nodes).toHaveLength(1);
  });

  it('hides descendants of a collapsed step node, same as loop/tryCatch', () => {
    const graph: Graph = {
      nodes: [
        { id: 'process-1', kind: 'process', label: 'Foo', children: ['step-1'] },
        { id: 'step-1', kind: 'step', label: 'myMethod()', children: ['decision-1', 'loop-1'] },
        { id: 'decision-1', kind: 'decision', label: 'if (...)', children: ['leaf-1'] },
        { id: 'loop-1', kind: 'loop', label: 'for (...)', children: ['leaf-2'] },
        { id: 'leaf-1', kind: 'dataOperation', label: '[SELECT ...]', children: [] },
        { id: 'leaf-2', kind: 'dataOperation', label: '[INSERT ...]', children: [] },
      ],
      edges: [
        { id: 'e1', source: 'process-1', target: 'step-1', kind: 'control' },
        { id: 'e2', source: 'step-1', target: 'decision-1', kind: 'control' },
        { id: 'e3', source: 'step-1', target: 'loop-1', kind: 'control' },
        { id: 'e4', source: 'decision-1', target: 'leaf-1', kind: 'control' },
        { id: 'e5', source: 'loop-1', target: 'leaf-2', kind: 'control' },
      ],
    };
    const result = collapseGroups(graph, ['step-1']);

    expect(result.nodes.map((n) => n.id).sort()).toEqual(['process-1', 'step-1']);
    const stepNode = result.nodes.find((n) => n.id === 'step-1');
    expect(stepNode?.children).toEqual([]);
    // Only the edge from process to step should remain
    expect(result.edges).toEqual([{ id: 'e1', source: 'process-1', target: 'step-1', kind: 'control' }]);
  });
});

describe('getCollapsibleNodeIds', () => {
  it('identifies collapsible nodes (loop, tryCatch, group) with children', () => {
    const graph: Graph = {
      nodes: [
        { id: 'loop-1', kind: 'loop', label: 'for', children: ['step-1'] },
        { id: 'tryCatch-1', kind: 'tryCatch', label: 'try/catch', children: ['step-2'] },
        { id: 'group-1', kind: 'group', label: 'group', children: ['step-3'] },
        { id: 'step-1', kind: 'step', label: 'step', children: [] },
        { id: 'step-2', kind: 'step', label: 'step', children: [] },
        { id: 'step-3', kind: 'step', label: 'step', children: [] },
      ],
      edges: [],
    };
    const result = getCollapsibleNodeIds(graph);
    expect(result.sort()).toEqual(['group-1', 'loop-1', 'tryCatch-1']);
  });

  it('also identifies step (method) nodes with children, since they have their own collapse toggle too', () => {
    const graph: Graph = {
      nodes: [
        { id: 'step-1', kind: 'step', label: 'method foo()', children: ['soql-1'] },
        { id: 'soql-1', kind: 'dataOperation', label: 'SOQL', children: [] },
      ],
      edges: [],
    };
    const result = getCollapsibleNodeIds(graph);
    expect(result).toEqual(['step-1']);
  });

  it('excludes non-container nodes', () => {
    const graph: Graph = {
      nodes: [
        { id: 'process-1', kind: 'process', label: 'Foo', children: [] },
        { id: 'step-1', kind: 'step', label: 'bar', children: [] },
        { id: 'decision-1', kind: 'decision', label: 'if', children: [] },
        { id: 'loop-1', kind: 'loop', label: 'for', children: ['step-1'] },
      ],
      edges: [],
    };
    const result = getCollapsibleNodeIds(graph);
    expect(result).toEqual(['loop-1']);
  });

  it('excludes container nodes with no children', () => {
    const graph: Graph = {
      nodes: [
        { id: 'loop-1', kind: 'loop', label: 'for', children: [] },
        { id: 'tryCatch-1', kind: 'tryCatch', label: 'try/catch', children: [] },
        { id: 'group-1', kind: 'group', label: 'group' },
      ],
      edges: [],
    };
    const result = getCollapsibleNodeIds(graph);
    expect(result).toEqual([]);
  });

  it('returns empty array when no collapsible nodes exist', () => {
    const graph: Graph = {
      nodes: [
        { id: 'process-1', kind: 'process', label: 'Foo', children: [] },
        { id: 'step-1', kind: 'step', label: 'bar', children: [] },
      ],
      edges: [],
    };
    const result = getCollapsibleNodeIds(graph);
    expect(result).toEqual([]);
  });
});
