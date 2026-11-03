import { describe, expect, it } from 'vitest';
import { mergeDependencyGraph, type DependencyTargetData } from './mergeDependencyGraph';
import type { Graph } from '../model/graph';
import type { DependencyEdge } from '../api/apexDependencyService';

function baseGraph(processId = 'process-1'): Graph {
  return {
    nodes: [{ id: processId, kind: 'process', label: 'AccountTrigger', children: [] }],
    edges: [],
  };
}

describe('mergeDependencyGraph', () => {
  it('returns the graph unchanged when there are no dependency edges', () => {
    const graph = baseGraph();
    const merged = mergeDependencyGraph(graph, '01t000000000001', []);
    expect(merged).toBe(graph);
  });

  it('returns the graph unchanged when there is no process (root) node', () => {
    const graph: Graph = { nodes: [], edges: [] };
    const edges: DependencyEdge[] = [
      {
        sourceId: '01t000000000001',
        sourceName: 'AccountTrigger',
        sourceType: 'ApexTrigger',
        targetId: '01p000000000002',
        targetName: 'AccountHandler',
        targetType: 'ApexClass',
      },
    ];
    const merged = mergeDependencyGraph(graph, '01t000000000001', edges);
    expect(merged.nodes).toHaveLength(0);
  });

  it('adds an externalCall node + invokes edge for a trigger -> class dependency', () => {
    const graph = baseGraph();
    const edges: DependencyEdge[] = [
      {
        sourceId: 'process-root-id',
        sourceName: 'AccountTrigger',
        sourceType: 'ApexTrigger',
        targetId: '01p000000000002',
        targetName: 'AccountHandler',
        targetType: 'ApexClass',
      },
    ];
    const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

    const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
    expect(externalNode).toBeDefined();
    expect(externalNode?.label).toContain('AccountHandler');
    const data = externalNode?.data as Partial<DependencyTargetData>;
    expect(data.dependencyComponentId).toBe('01p000000000002');
    expect(data.dependencyComponentType).toBe('ApexClass');

    const invokesEdge = merged.edges.find((e) => e.kind === 'invokes');
    expect(invokesEdge).toBeDefined();
    expect(invokesEdge?.source).toBe('process-1');
    expect(invokesEdge?.target).toBe(externalNode?.id);
  });

  it('adds an externalCall node for a class -> class dependency where root is the target', () => {
    const graph = baseGraph();
    const edges: DependencyEdge[] = [
      {
        sourceId: '01p000000000099',
        sourceName: 'OrderProcessor',
        sourceType: 'ApexClass',
        targetId: 'process-root-id',
        targetName: 'AccountHandler',
        targetType: 'ApexClass',
      },
    ];
    const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

    const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
    expect(externalNode).toBeDefined();
    expect(externalNode?.label).toContain('OrderProcessor');

    // Caller (OrderProcessor) -> callee (root AccountHandler), regardless of
    // which side of the MetadataComponentDependency row the root was on.
    const invokesEdge = merged.edges.find((e) => e.kind === 'invokes');
    expect(invokesEdge?.source).toBe(externalNode?.id);
    expect(invokesEdge?.target).toBe('process-1');
  });

  it('does not attach navigation data for non-class/trigger dependency targets', () => {
    const graph = baseGraph();
    const edges: DependencyEdge[] = [
      {
        sourceId: 'process-root-id',
        sourceName: 'AccountTrigger',
        sourceType: 'ApexTrigger',
        targetId: '00N000000000003',
        targetName: 'Custom_Field__c',
        targetType: 'CustomField',
      },
    ];
    const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

    const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
    expect(externalNode).toBeDefined();
    expect((externalNode?.data as Partial<DependencyTargetData>).dependencyComponentId).toBeUndefined();
  });

  it('deduplicates when the same other component appears in multiple dependency rows', () => {
    const graph = baseGraph();
    const edges: DependencyEdge[] = [
      {
        sourceId: 'process-root-id',
        sourceName: 'AccountTrigger',
        sourceType: 'ApexTrigger',
        targetId: '01p000000000002',
        targetName: 'AccountHandler',
        targetType: 'ApexClass',
      },
      {
        sourceId: 'process-root-id',
        sourceName: 'AccountTrigger',
        sourceType: 'ApexTrigger',
        targetId: '01p000000000002',
        targetName: 'AccountHandler',
        targetType: 'ApexClass',
      },
    ];
    const merged = mergeDependencyGraph(graph, 'process-root-id', edges);
    const externalNodes = merged.nodes.filter((n) => n.kind === 'externalCall');
    expect(externalNodes).toHaveLength(1);
  });

  it('ignores dependency rows unrelated to the root component', () => {
    const graph = baseGraph();
    const edges: DependencyEdge[] = [
      {
        sourceId: 'unrelated-1',
        sourceName: 'Foo',
        sourceType: 'ApexClass',
        targetId: 'unrelated-2',
        targetName: 'Bar',
        targetType: 'ApexClass',
      },
    ];
    const merged = mergeDependencyGraph(graph, 'process-root-id', edges);
    expect(merged.nodes.filter((n) => n.kind === 'externalCall')).toHaveLength(0);
  });

  describe('trigger-handler-link tagging', () => {
    function triggerGraph(): Graph {
      return {
        nodes: [{ id: 'process-1', kind: 'process', label: 'trigger AccountTrigger', children: [] }],
        edges: [],
      };
    }

    it('tags the dependency target as isTriggerHandlerLink when root is a trigger calling a class', () => {
      const graph = triggerGraph();
      const edges: DependencyEdge[] = [
        {
          sourceId: 'process-root-id',
          sourceName: 'AccountTrigger',
          sourceType: 'ApexTrigger',
          targetId: '01p000000000002',
          targetName: 'AccountHandler',
          targetType: 'ApexClass',
        },
      ];
      const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

      const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
      const data = externalNode?.data as Partial<DependencyTargetData>;
      expect(data.isTriggerHandlerLink).toBe(true);
    });

    it('does not tag isTriggerHandlerLink when the root process node is a class, not a trigger', () => {
      const graph = baseGraph(); // label 'AccountTrigger' but kind process with no "trigger " prefix
      const edges: DependencyEdge[] = [
        {
          sourceId: 'process-root-id',
          sourceName: 'AccountTrigger',
          sourceType: 'ApexClass',
          targetId: '01p000000000002',
          targetName: 'AccountHandler',
          targetType: 'ApexClass',
        },
      ];
      const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

      const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
      const data = externalNode?.data as Partial<DependencyTargetData>;
      expect(data.isTriggerHandlerLink).toBeUndefined();
    });

    it('does not tag isTriggerHandlerLink when the trigger is the callee rather than the caller', () => {
      const graph = triggerGraph();
      const edges: DependencyEdge[] = [
        {
          sourceId: '01p000000000099',
          sourceName: 'SomeOtherClass',
          sourceType: 'ApexClass',
          targetId: 'process-root-id',
          targetName: 'AccountTrigger',
          targetType: 'ApexTrigger',
        },
      ];
      const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

      const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
      const data = externalNode?.data as Partial<DependencyTargetData>;
      expect(data.isTriggerHandlerLink).toBeUndefined();
    });

    it('does not tag isTriggerHandlerLink when the dependency target is not an ApexClass', () => {
      const graph = triggerGraph();
      const edges: DependencyEdge[] = [
        {
          sourceId: 'process-root-id',
          sourceName: 'AccountTrigger',
          sourceType: 'ApexTrigger',
          targetId: '00N000000000003',
          targetName: 'Custom_Field__c',
          targetType: 'CustomField',
        },
      ];
      const merged = mergeDependencyGraph(graph, 'process-root-id', edges);

      const externalNode = merged.nodes.find((n) => n.kind === 'externalCall');
      const data = externalNode?.data as Partial<DependencyTargetData>;
      expect(data.isTriggerHandlerLink).toBeUndefined();
    });
  });
});
