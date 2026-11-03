import { describe, expect, it } from 'vitest';
import { collapseGroups } from './collapseGroups';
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
});
