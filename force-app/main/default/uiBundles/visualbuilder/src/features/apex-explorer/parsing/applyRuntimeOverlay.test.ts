import { describe, expect, it } from 'vitest';
import { applyRuntimeOverlay } from './applyRuntimeOverlay';
import { parseApexLog } from './parseApexLog';
import type { Graph } from '../model/graph';

describe('applyRuntimeOverlay', () => {
  it('attaches rows + elapsedMs runtimeStat to a SOQL dataOperation node matched by line number', () => {
    const graph: Graph = {
      nodes: [
        { id: 'process-1', kind: 'process', label: 'AccountHandler', children: ['soql-1'] },
        {
          id: 'soql-1',
          kind: 'dataOperation',
          label: '[SELECT Id FROM Account]',
          sourceRef: { file: 'AccountHandler.cls', startLine: 5, endLine: 5 },
          data: { operation: 'SOQL' },
        },
      ],
      edges: [],
    };

    const log = [
      '09:33:12.1 (1000000)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account',
      '09:33:12.1 (43000000)|SOQL_EXECUTE_END|[5]|Rows:214',
    ].join('\n');

    const merged = applyRuntimeOverlay(graph, parseApexLog(log));
    const soqlNode = merged.nodes.find((n) => n.id === 'soql-1');

    const runtimeAnnotation = soqlNode?.annotations?.find((a) => a.type === 'runtimeStat');
    expect(runtimeAnnotation).toBeDefined();
    expect(runtimeAnnotation?.data.rows).toBe(214);
    expect(runtimeAnnotation?.data.elapsedMs).toBe(42);
  });

  it('attaches rows + elapsedMs runtimeStat to a DML dataOperation node matched by line number', () => {
    const graph: Graph = {
      nodes: [
        { id: 'process-1', kind: 'process', label: 'AccountHandler', children: ['dml-1'] },
        {
          id: 'dml-1',
          kind: 'dataOperation',
          label: 'update acc',
          sourceRef: { file: 'AccountHandler.cls', startLine: 10, endLine: 10 },
          data: { operation: 'DML', dmlType: 'update' },
        },
      ],
      edges: [],
    };

    const log = [
      '09:33:12.1 (1000000)|DML_BEGIN|[10]|Op:Update|Type:Account|Rows:5',
      '09:33:12.1 (9000000)|DML_END|[10]',
    ].join('\n');

    const merged = applyRuntimeOverlay(graph, parseApexLog(log));
    const dmlNode = merged.nodes.find((n) => n.id === 'dml-1');

    const runtimeAnnotation = dmlNode?.annotations?.find((a) => a.type === 'runtimeStat');
    expect(runtimeAnnotation).toBeDefined();
    expect(runtimeAnnotation?.data.rows).toBe(5);
    expect(runtimeAnnotation?.data.elapsedMs).toBe(8);
  });

  it('aggregates rows/elapsedMs across multiple occurrences of the same line (statement ran once per loop iteration)', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'loop-1',
          kind: 'loop',
          label: 'for (Id id : ids)',
          sourceRef: { file: 'Foo.cls', startLine: 3, endLine: 7 },
          children: ['soql-1'],
        },
        {
          id: 'soql-1',
          kind: 'dataOperation',
          label: '[SELECT Id FROM Contact WHERE AccountId = :id]',
          sourceRef: { file: 'Foo.cls', startLine: 4, endLine: 4 },
          data: { operation: 'SOQL' },
        },
      ],
      edges: [],
    };

    const log = [
      '09:33:12.1 (0)|SOQL_EXECUTE_BEGIN|[4]|Aggregations:0|SELECT Id FROM Contact WHERE AccountId = :id',
      '09:33:12.1 (5000000)|SOQL_EXECUTE_END|[4]|Rows:2',
      '09:33:12.1 (5000000)|SOQL_EXECUTE_BEGIN|[4]|Aggregations:0|SELECT Id FROM Contact WHERE AccountId = :id',
      '09:33:12.1 (9000000)|SOQL_EXECUTE_END|[4]|Rows:1',
      '09:33:12.1 (9000000)|SOQL_EXECUTE_BEGIN|[4]|Aggregations:0|SELECT Id FROM Contact WHERE AccountId = :id',
      '09:33:12.1 (12000000)|SOQL_EXECUTE_END|[4]|Rows:0',
    ].join('\n');

    const merged = applyRuntimeOverlay(graph, parseApexLog(log));
    const soqlNode = merged.nodes.find((n) => n.id === 'soql-1');
    const runtimeAnnotation = soqlNode?.annotations?.find((a) => a.type === 'runtimeStat');

    expect(runtimeAnnotation?.data.rows).toBe(3);
    expect(runtimeAnnotation?.data.occurrences).toBe(3);

    // The enclosing loop node gets an iteration count proxy from the same
    // recurrence of line 4.
    const loopNode = merged.nodes.find((n) => n.id === 'loop-1');
    const loopStat = loopNode?.annotations?.find((a) => a.type === 'runtimeStat');
    expect(loopStat?.data.iterations).toBe(3);
  });

  it('does not attach a runtimeStat to a loop node when none of its children executed', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'loop-1',
          kind: 'loop',
          label: 'for (Id id : ids)',
          sourceRef: { file: 'Foo.cls', startLine: 3, endLine: 7 },
          children: ['soql-1'],
        },
        {
          id: 'soql-1',
          kind: 'dataOperation',
          label: '[SELECT Id FROM Contact]',
          sourceRef: { file: 'Foo.cls', startLine: 4, endLine: 4 },
          data: { operation: 'SOQL' },
        },
      ],
      edges: [],
    };

    // Log has no events at all relevant to this graph.
    const merged = applyRuntimeOverlay(graph, parseApexLog(''));
    const loopNode = merged.nodes.find((n) => n.id === 'loop-1');
    expect(loopNode?.annotations ?? []).toHaveLength(0);
  });

  it('attaches an exception annotation to the innermost node whose sourceRef contains the exception line', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'process-1',
          kind: 'process',
          label: 'AccountHandler',
          sourceRef: { file: 'AccountHandler.cls', startLine: 1, endLine: 20 },
          children: ['step-1'],
        },
        {
          id: 'step-1',
          kind: 'step',
          label: 'method run()',
          sourceRef: { file: 'AccountHandler.cls', startLine: 2, endLine: 15 },
          children: ['dml-1'],
        },
        {
          id: 'dml-1',
          kind: 'dataOperation',
          label: 'insert acc',
          sourceRef: { file: 'AccountHandler.cls', startLine: 8, endLine: 8 },
          data: { operation: 'DML' },
        },
      ],
      edges: [],
    };

    const log = '09:33:12.1 (0)|EXCEPTION_THROWN|[8]|System.DmlException: Insert failed';
    const merged = applyRuntimeOverlay(graph, parseApexLog(log));

    const dmlNode = merged.nodes.find((n) => n.id === 'dml-1');
    const stepNode = merged.nodes.find((n) => n.id === 'step-1');

    expect(dmlNode?.annotations?.some((a) => a.type === 'exception')).toBe(true);
    expect(stepNode?.annotations?.some((a) => a.type === 'exception')).toBe(false);

    const exceptionAnnotation = dmlNode?.annotations?.find((a) => a.type === 'exception');
    expect(exceptionAnnotation?.data.exceptionType).toBe('System.DmlException');
    expect(exceptionAnnotation?.data.message).toBe('Insert failed');
  });

  it('ignores an exception line that falls outside every node sourceRef', () => {
    const graph: Graph = {
      nodes: [
        {
          id: 'process-1',
          kind: 'process',
          label: 'AccountHandler',
          sourceRef: { file: 'AccountHandler.cls', startLine: 1, endLine: 5 },
        },
      ],
      edges: [],
    };

    const log = '09:33:12.1 (0)|EXCEPTION_THROWN|[99]|System.NullPointerException: Attempt to de-reference a null object';
    const merged = applyRuntimeOverlay(graph, parseApexLog(log));
    expect(merged.nodes[0].annotations ?? []).toHaveLength(0);
  });

  it('stitches an async boundary by connecting an existing dependency externalCall node when the log shows a Queueable continuation', () => {
    const graph: Graph = {
      nodes: [
        { id: 'process-1', kind: 'process', label: 'AccountTrigger', children: ['external-1'] },
        { id: 'external-1', kind: 'externalCall', label: 'enqueueJob(new SyncAccountsQueueable())' },
        // Simulates a node mergeDependencyGraph.ts (Phase 2) already added
        // for the Queueable target.
        {
          id: 'dependency-01p000000000099',
          kind: 'externalCall',
          label: 'ApexClass: SyncAccountsQueueable',
          data: { dependencyComponentId: '01p000000000099', dependencyComponentType: 'ApexClass' },
        },
      ],
      edges: [],
    };

    const log = [
      '09:33:12.1 (0)|CODE_UNIT_STARTED|[EXTERNAL]|01q000000000001|AccountTrigger on Account trigger event AfterInsert for [new]|__sfdc_trigger/AccountTrigger',
      '09:33:12.1 (1000000)|CODE_UNIT_FINISHED|AccountTrigger on Account trigger event AfterInsert for [new]',
      '09:33:12.1 (2000000)|CODE_UNIT_STARTED|[EXTERNAL]|01p000000000099|SyncAccountsQueueable.execute()|SyncAccountsQueueable',
      '09:33:12.1 (3000000)|CODE_UNIT_FINISHED|SyncAccountsQueueable.execute()',
    ].join('\n');

    const merged = applyRuntimeOverlay(graph, parseApexLog(log));

    // No duplicate "runtime-continuation-*" node created - the existing
    // Phase 2 dependency node is reused instead.
    const synthesizedNodes = merged.nodes.filter((n) => n.id.startsWith('runtime-continuation-'));
    expect(synthesizedNodes).toHaveLength(0);
    expect(merged.nodes).toHaveLength(graph.nodes.length);

    const dependencyNode = merged.nodes.find((n) => n.id === 'dependency-01p000000000099');
    expect(dependencyNode).toBeDefined();

    const continuationEdge = merged.edges.find((e) => e.target === 'dependency-01p000000000099');
    expect(continuationEdge).toBeDefined();
    expect(continuationEdge?.source).toBe('external-1');

    const noteAnnotation = dependencyNode?.annotations?.find(
      (a) => a.type === 'note' && a.data.asyncContinuation === true
    );
    expect(noteAnnotation).toBeDefined();
  });

  it('synthesizes a new externalCall node for the async continuation when no dependency node already exists', () => {
    const graph: Graph = {
      nodes: [{ id: 'process-1', kind: 'process', label: 'AccountTrigger' }],
      edges: [],
    };

    const log = [
      '09:33:12.1 (0)|CODE_UNIT_STARTED|[EXTERNAL]|01q000000000001|AccountTrigger on Account trigger event AfterInsert for [new]|__sfdc_trigger/AccountTrigger',
      '09:33:12.1 (2000000)|CODE_UNIT_STARTED|[EXTERNAL]|01p000000000099|SyncAccountsQueueable.execute()|SyncAccountsQueueable',
    ].join('\n');

    const merged = applyRuntimeOverlay(graph, parseApexLog(log));

    const synthesized = merged.nodes.find((n) => n.id === 'runtime-continuation-SyncAccountsQueueable');
    expect(synthesized).toBeDefined();
    expect(synthesized?.kind).toBe('externalCall');

    const edge = merged.edges.find((e) => e.target === synthesized?.id);
    expect(edge).toBeDefined();
    // Falls back to the root process node as the dispatch point when no
    // async-marker externalCall node exists in the graph.
    expect(edge?.source).toBe('process-1');
  });

  it('does not add a continuation when every CODE_UNIT_STARTED matches the root component (no async boundary present)', () => {
    const graph: Graph = {
      nodes: [{ id: 'process-1', kind: 'process', label: 'AccountHandler' }],
      edges: [],
    };

    const log =
      '09:33:12.1 (0)|CODE_UNIT_STARTED|[EXTERNAL]|01p000000000001|AccountHandler.run()|AccountHandler';
    const merged = applyRuntimeOverlay(graph, parseApexLog(log));

    expect(merged.nodes).toHaveLength(1);
    expect(merged.edges).toHaveLength(0);
  });

  it('is a no-op (returns an equivalent graph) when the log has no relevant events', () => {
    const graph: Graph = {
      nodes: [{ id: 'process-1', kind: 'process', label: 'AccountHandler' }],
      edges: [],
    };
    const merged = applyRuntimeOverlay(graph, parseApexLog(''));
    expect(merged.nodes).toHaveLength(1);
    expect(merged.edges).toHaveLength(0);
    expect(merged.nodes[0].annotations ?? []).toHaveLength(0);
  });
});
