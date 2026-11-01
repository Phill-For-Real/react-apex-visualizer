import { describe, expect, it } from 'vitest';
import { parseApexLog, eventsOfType } from './parseApexLog';

describe('parseApexLog', () => {
  it('parses a SOQL_EXECUTE_BEGIN/END pair with row count', () => {
    const log = [
      '09:33:12.1 (1000000)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account',
      '09:33:12.1 (2000000)|SOQL_EXECUTE_END|[5]|Rows:3',
    ].join('\n');

    const parsed = parseApexLog(log);
    const begin = eventsOfType(parsed, 'SOQL_EXECUTE_BEGIN');
    const end = eventsOfType(parsed, 'SOQL_EXECUTE_END');

    expect(begin).toHaveLength(1);
    expect(begin[0].line).toBe(5);
    expect(begin[0].query).toContain('SELECT Id FROM Account');

    expect(end).toHaveLength(1);
    expect(end[0].line).toBe(5);
    expect(end[0].rows).toBe(3);
  });

  it('parses a DML_BEGIN event with operation, object type, and row count', () => {
    const log = '09:33:12.1 (3000000)|DML_BEGIN|[10]|Op:Insert|Type:Account|Rows:2';

    const parsed = parseApexLog(log);
    const dml = eventsOfType(parsed, 'DML_BEGIN');

    expect(dml).toHaveLength(1);
    expect(dml[0].line).toBe(10);
    expect(dml[0].operation).toBe('Insert');
    expect(dml[0].objectType).toBe('Account');
    expect(dml[0].rows).toBe(2);
  });

  it('parses an EXCEPTION_THROWN event with type and message', () => {
    const log = '09:33:12.1 (4000000)|EXCEPTION_THROWN|[42]|System.DmlException: Insert failed';

    const parsed = parseApexLog(log);
    const exceptions = eventsOfType(parsed, 'EXCEPTION_THROWN');

    expect(exceptions).toHaveLength(1);
    expect(exceptions[0].line).toBe(42);
    expect(exceptions[0].exceptionType).toBe('System.DmlException');
    expect(exceptions[0].message).toBe('Insert failed');
  });

  it('parses CODE_UNIT_STARTED/FINISHED for a class with a typeRef', () => {
    const log = [
      '09:33:12.1 (100)|CODE_UNIT_STARTED|[EXTERNAL]|01p000000000001|MyClass.runAsync()|MyClass',
      '09:33:12.1 (200)|CODE_UNIT_FINISHED|MyClass.runAsync()',
    ].join('\n');

    const parsed = parseApexLog(log);
    const started = eventsOfType(parsed, 'CODE_UNIT_STARTED');
    const finished = eventsOfType(parsed, 'CODE_UNIT_FINISHED');

    expect(started).toHaveLength(1);
    expect(started[0].typeRef).toBe('MyClass');

    expect(finished).toHaveLength(1);
  });

  it('parses CODE_UNIT_STARTED for a trigger with the __sfdc_trigger typeRef', () => {
    const log =
      '09:33:12.1 (100)|CODE_UNIT_STARTED|[EXTERNAL]|01q000000000001|AccountTrigger on Account trigger event BeforeInsert for [new]|__sfdc_trigger/AccountTrigger';

    const parsed = parseApexLog(log);
    const started = eventsOfType(parsed, 'CODE_UNIT_STARTED');

    expect(started).toHaveLength(1);
    expect(started[0].typeRef).toBe('__sfdc_trigger/AccountTrigger');
    expect(started[0].name).toContain('AccountTrigger on Account');
  });

  it('parses METHOD_ENTRY/EXIT with a line number and signature', () => {
    const log = [
      '09:33:12.1 (100)|METHOD_ENTRY|[8]|01p000000000001|MyClass.doWork()',
      '09:33:12.1 (200)|METHOD_EXIT|[8]|01p000000000001|MyClass.doWork()',
    ].join('\n');

    const parsed = parseApexLog(log);
    const entries = eventsOfType(parsed, 'METHOD_ENTRY');
    const exits = eventsOfType(parsed, 'METHOD_EXIT');

    expect(entries).toHaveLength(1);
    expect(entries[0].line).toBe(8);
    expect(entries[0].signature).toContain('doWork');
    expect(exits).toHaveLength(1);
  });

  it('skips event types that are not modeled, without throwing', () => {
    const log = [
      '09:33:12.1 (100)|USER_DEBUG|[1]|DEBUG|hello world',
      '09:33:12.1 (200)|STATEMENT_EXECUTE|[1]',
      '09:33:12.1 (300)|HEAP_ALLOCATE|[1]|Bytes:16',
      '09:33:12.1 (400)|SOQL_EXECUTE_BEGIN|[2]|Aggregations:0|SELECT Id FROM Contact',
    ].join('\n');

    expect(() => parseApexLog(log)).not.toThrow();
    const parsed = parseApexLog(log);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0].type).toBe('SOQL_EXECUTE_BEGIN');
  });

  it('handles blank lines, CRLF endings, and empty input without throwing', () => {
    expect(() => parseApexLog('')).not.toThrow();
    expect(parseApexLog('').events).toHaveLength(0);

    const crlfLog = '09:33:12.1 (100)|SOQL_EXECUTE_END|[1]|Rows:1\r\n\r\n09:33:12.1 (200)|DML_END|[2]\r\n';
    const parsed = parseApexLog(crlfLog);
    expect(parsed.events).toHaveLength(2);
  });

  it('preserves log order via the sequence field across mixed event types', () => {
    const log = [
      '09:33:12.1 (100)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account',
      '09:33:12.1 (200)|SOQL_EXECUTE_END|[5]|Rows:1',
      '09:33:12.1 (300)|DML_BEGIN|[6]|Op:Update|Type:Account|Rows:1',
      '09:33:12.1 (400)|DML_END|[6]',
    ].join('\n');

    const parsed = parseApexLog(log);
    expect(parsed.events.map((e) => e.type)).toEqual([
      'SOQL_EXECUTE_BEGIN',
      'SOQL_EXECUTE_END',
      'DML_BEGIN',
      'DML_END',
    ]);
    expect(parsed.events.map((e) => e.sequence)).toEqual([0, 1, 2, 3]);
  });

  it('counts repeated SOQL_EXECUTE_BEGIN occurrences at the same line number (loop-iteration proxy)', () => {
    // Simulates a SOQL query inside a loop body running 3 times - same
    // source line number, each iteration's own BEGIN/END pair.
    const log = [
      '09:33:12.1 (100)|SOQL_EXECUTE_BEGIN|[4]|Aggregations:0|SELECT Id FROM Contact WHERE AccountId = :accId',
      '09:33:12.1 (200)|SOQL_EXECUTE_END|[4]|Rows:2',
      '09:33:12.1 (300)|SOQL_EXECUTE_BEGIN|[4]|Aggregations:0|SELECT Id FROM Contact WHERE AccountId = :accId',
      '09:33:12.1 (400)|SOQL_EXECUTE_END|[4]|Rows:1',
      '09:33:12.1 (500)|SOQL_EXECUTE_BEGIN|[4]|Aggregations:0|SELECT Id FROM Contact WHERE AccountId = :accId',
      '09:33:12.1 (600)|SOQL_EXECUTE_END|[4]|Rows:0',
    ].join('\n');

    const parsed = parseApexLog(log);
    const beginsAtLine4 = eventsOfType(parsed, 'SOQL_EXECUTE_BEGIN').filter((e) => e.line === 4);
    expect(beginsAtLine4).toHaveLength(3);
  });
});
