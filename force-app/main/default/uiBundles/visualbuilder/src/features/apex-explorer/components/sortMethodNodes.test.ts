import { describe, expect, it } from 'vitest';
import { sortMethodNodes } from './sortMethodNodes';
import type { Graph } from '../model/graph';

function sampleClassGraph(): Graph {
  return {
    nodes: [
      {
        id: 'process-1',
        kind: 'process',
        label: 'MyClass',
        children: ['step-1', 'step-2', 'step-3', 'step-4'],
      },
      // Declared in order: public, private, protected, global (mixed)
      { id: 'step-1', kind: 'step', label: 'method publicMethod()', data: { visibility: 'public' } },
      { id: 'step-2', kind: 'step', label: 'method privateHelper()', data: { visibility: 'private' } },
      { id: 'step-3', kind: 'step', label: 'method protectedSetup()', data: { visibility: 'protected' } },
      { id: 'step-4', kind: 'step', label: 'method globalEntry()', data: { visibility: 'global' } },
    ],
    edges: [
      { id: 'e1', source: 'process-1', target: 'step-1', kind: 'control' },
      { id: 'e2', source: 'process-1', target: 'step-2', kind: 'control' },
      { id: 'e3', source: 'process-1', target: 'step-3', kind: 'control' },
      { id: 'e4', source: 'process-1', target: 'step-4', kind: 'control' },
    ],
  };
}

describe('sortMethodNodes', () => {
  it('returns the graph unchanged when sortMode is "declaration"', () => {
    const graph = sampleClassGraph();
    const result = sortMethodNodes(graph, 'declaration');
    const processNode = result.nodes.find((n) => n.id === 'process-1');
    expect(processNode?.children).toEqual(['step-1', 'step-2', 'step-3', 'step-4']);
  });

  it('reorders methods by visibility (global > public > protected > private)', () => {
    const graph = sampleClassGraph();
    const result = sortMethodNodes(graph, 'visibility');
    const processNode = result.nodes.find((n) => n.id === 'process-1');
    // Expected order: step-4 (global), step-1 (public), step-3 (protected), step-2 (private)
    expect(processNode?.children).toEqual(['step-4', 'step-1', 'step-3', 'step-2']);
  });

  it('reorders methods alphabetically by label', () => {
    const graph = sampleClassGraph();
    const result = sortMethodNodes(graph, 'alphabetical');
    const processNode = result.nodes.find((n) => n.id === 'process-1');
    // Expected order: globalEntry, privateHelper, protectedSetup, publicMethod
    expect(processNode?.children).toEqual(['step-4', 'step-2', 'step-3', 'step-1']);
  });

  it('preserves non-method children in their original position', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'process-1',
          kind: 'process',
          label: 'MyClass',
          children: ['init', 'step-2', 'step-1', 'cleanup'],
        },
        { id: 'init', kind: 'externalCall', label: 'init', children: [] },
        { id: 'step-1', kind: 'step', label: 'method a()', data: { visibility: 'private' } },
        { id: 'step-2', kind: 'step', label: 'method b()', data: { visibility: 'public' } },
        { id: 'cleanup', kind: 'externalCall', label: 'cleanup', children: [] },
      ],
      edges: [],
    };
    const result = sortMethodNodes(graph, 'visibility');
    const processNode = result.nodes.find((n) => n.id === 'process-1');
    // Non-methods (init, cleanup) should stay first, then sorted methods
    expect(processNode?.children).toEqual(['init', 'cleanup', 'step-2', 'step-1']);
  });

  it('uses declaration order as a tie-breaker for same visibility', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'process-1',
          kind: 'process',
          label: 'MyClass',
          children: ['step-1', 'step-2', 'step-3'],
        },
        { id: 'step-1', kind: 'step', label: 'method zed()', data: { visibility: 'public' } },
        { id: 'step-2', kind: 'step', label: 'method apple()', data: { visibility: 'public' } },
        { id: 'step-3', kind: 'step', label: 'method monkey()', data: { visibility: 'public' } },
      ],
      edges: [],
    };
    const result = sortMethodNodes(graph, 'visibility');
    const processNode = result.nodes.find((n) => n.id === 'process-1');
    // Same visibility (all public), so declaration order is preserved
    expect(processNode?.children).toEqual(['step-1', 'step-2', 'step-3']);
  });

  it('handles methods with no visibility data (defaults to public)', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'process-1',
          kind: 'process',
          label: 'MyClass',
          children: ['step-1', 'step-2'],
        },
        { id: 'step-1', kind: 'step', label: 'method withoutVisibility()' },
        { id: 'step-2', kind: 'step', label: 'method privateOne()', data: { visibility: 'private' } },
      ],
      edges: [],
    };
    const result = sortMethodNodes(graph, 'visibility');
    const processNode = result.nodes.find((n) => n.id === 'process-1');
    // step-1 defaults to public, step-2 is private; public comes before private
    expect(processNode?.children).toEqual(['step-1', 'step-2']);
  });

  it('leaves processes with no children unchanged', () => {
    const graph: Graph = {
      nodes: [{ id: 'process-1', kind: 'process', label: 'Empty', children: [] }],
      edges: [],
    };
    const result = sortMethodNodes(graph, 'alphabetical');
    expect(result.nodes[0].children).toEqual([]);
  });

  it('processes multiple classes independently', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'process-1',
          kind: 'process',
          label: 'Class1',
          children: ['step-1', 'step-2'],
        },
        {
          id: 'process-2',
          kind: 'process',
          label: 'Class2',
          children: ['step-3', 'step-4'],
        },
        { id: 'step-1', kind: 'step', label: 'method b()', data: { visibility: 'private' } },
        { id: 'step-2', kind: 'step', label: 'method a()', data: { visibility: 'public' } },
        { id: 'step-3', kind: 'step', label: 'method y()', data: { visibility: 'protected' } },
        { id: 'step-4', kind: 'step', label: 'method x()', data: { visibility: 'global' } },
      ],
      edges: [],
    };
    const result = sortMethodNodes(graph, 'visibility');
    const proc1 = result.nodes.find((n) => n.id === 'process-1');
    const proc2 = result.nodes.find((n) => n.id === 'process-2');
    expect(proc1?.children).toEqual(['step-2', 'step-1']); // public, private
    expect(proc2?.children).toEqual(['step-4', 'step-3']); // global, protected
  });
});
