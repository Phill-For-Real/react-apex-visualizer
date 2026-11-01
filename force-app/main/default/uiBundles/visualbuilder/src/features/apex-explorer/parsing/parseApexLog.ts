/**
 * Pure parser for raw Salesforce ApexLog (debug log) text into structured
 * events. This is a parsing concern distinct from the Apex-AST parsing in
 * ApexGraphVisitor.ts (which reads Apex *source*, not a *log*), so it lives
 * as its own module rather than being folded into the visitor.
 *
 * Debug log line format (per Salesforce's own Apex Debugging documentation):
 *   TIMESTAMP (NANOSECONDS)|EVENT_TYPE|...pipe-delimited fields...
 *
 * Example:
 *   09:33:12.1 (1234567)|SOQL_EXECUTE_BEGIN|[5]|Aggregations:0|SELECT Id FROM Account
 *   09:33:12.1 (2345678)|SOQL_EXECUTE_END|[5]|Rows:3
 *
 * Only the event types this overlay actually uses are modeled; anything
 * else is skipped (returned as `unknown` events are intentionally dropped,
 * not surfaced as parse errors - a log is never "invalid", it just may not
 * contain the events we care about).
 */

export type ApexLogEventType =
  | 'METHOD_ENTRY'
  | 'METHOD_EXIT'
  | 'SOQL_EXECUTE_BEGIN'
  | 'SOQL_EXECUTE_END'
  | 'DML_BEGIN'
  | 'DML_END'
  | 'EXCEPTION_THROWN'
  | 'CODE_UNIT_STARTED'
  | 'CODE_UNIT_FINISHED';

export interface BaseLogEvent {
  type: ApexLogEventType;
  line: number;
  /** 0-based index of this event in the overall event stream, for ordering. */
  sequence: number;
  /**
   * The nanosecond value from the line's leading "TIMESTAMP (NANOS)"
   * field, used to compute elapsed time between a BEGIN/END pair (e.g.
   * SOQL_EXECUTE_BEGIN -> SOQL_EXECUTE_END) since SOQL_EXECUTE_END's own
   * fields only carry a row count, not a duration.
   */
  timestampNanos: number;
}

export interface MethodEntryEvent extends BaseLogEvent {
  type: 'METHOD_ENTRY';
  signature: string;
}

export interface MethodExitEvent extends BaseLogEvent {
  type: 'METHOD_EXIT';
  signature: string;
}

export interface SoqlExecuteBeginEvent extends BaseLogEvent {
  type: 'SOQL_EXECUTE_BEGIN';
  aggregations: number;
  query: string;
}

export interface SoqlExecuteEndEvent extends BaseLogEvent {
  type: 'SOQL_EXECUTE_END';
  rows: number;
}

export interface DmlBeginEvent extends BaseLogEvent {
  type: 'DML_BEGIN';
  operation: string;
  objectType: string;
  rows: number;
}

export interface DmlEndEvent extends BaseLogEvent {
  type: 'DML_END';
}

export interface ExceptionThrownEvent extends BaseLogEvent {
  type: 'EXCEPTION_THROWN';
  exceptionType: string;
  message: string;
}

export interface CodeUnitStartedEvent extends BaseLogEvent {
  type: 'CODE_UNIT_STARTED';
  /** Human-readable code unit name, e.g. "MyTrigger on Account trigger event BeforeInsert for [new]". */
  name: string;
  /** Component reference after the last pipe, e.g. "__sfdc_trigger/MyTrigger" or "MyClass" or "MyClass$Inner". */
  typeRef?: string;
}

export interface CodeUnitFinishedEvent extends BaseLogEvent {
  type: 'CODE_UNIT_FINISHED';
  name: string;
}

export type ApexLogEvent =
  | MethodEntryEvent
  | MethodExitEvent
  | SoqlExecuteBeginEvent
  | SoqlExecuteEndEvent
  | DmlBeginEvent
  | DmlEndEvent
  | ExceptionThrownEvent
  | CodeUnitStartedEvent
  | CodeUnitFinishedEvent;

export interface ParsedApexLog {
  events: ApexLogEvent[];
}

function parseIntSafe(value: string | undefined): number {
  if (!value) return 0;
  const match = value.match(/-?\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

/** Extracts the line number from a bracketed field like "[5]" -> 5, or "[EXTERNAL]" -> -1 (non-numeric). */
function parseLineNumber(field: string | undefined): number {
  if (!field) return -1;
  const match = field.match(/\[(\d+)\]/);
  return match ? parseInt(match[1], 10) : -1;
}

/**
 * Extracts the nanosecond value from a line's leading "HH:MM:SS.sss
 * (NANOS)" timestamp field, e.g. "09:33:12.1 (1234567)" -> 1234567. Returns
 * 0 if the line doesn't carry a parseable timestamp (never throws - this
 * value is only used for elapsed-time math, which degrades to 0ms rather
 * than failing the parse).
 */
function parseTimestampNanos(firstField: string): number {
  const match = firstField.match(/\((\d+)\)/);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Parses one raw ApexLog body into a flat, ordered list of structured
 * events. Never throws - a line that doesn't match a known event type (or
 * doesn't match the expected field count for its type) is skipped rather
 * than failing the whole parse, since real logs contain many event types
 * this overlay doesn't need (USER_DEBUG, STATEMENT_EXECUTE, LIMIT_USAGE_FOR_NS,
 * HEAP_ALLOCATE, VARIABLE_ASSIGNMENT, etc.).
 */
export function parseApexLog(rawBody: string): ParsedApexLog {
  const events: ApexLogEvent[] = [];
  const lines = rawBody.split(/\r?\n/);
  let sequence = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const fields = line.split('|');
    if (fields.length < 2) continue;

    const eventType = fields[1];
    const timestampNanos = parseTimestampNanos(fields[0]);

    switch (eventType) {
      case 'METHOD_ENTRY': {
        // TIMESTAMP|METHOD_ENTRY|[line]|hash|signature
        const lineNumber = parseLineNumber(fields[2]);
        const signature = fields[4] ?? fields[3] ?? '';
        events.push({ type: 'METHOD_ENTRY', line: lineNumber, sequence: sequence++, timestampNanos, signature });
        break;
      }
      case 'METHOD_EXIT': {
        const lineNumber = parseLineNumber(fields[2]);
        const signature = fields[4] ?? fields[3] ?? '';
        events.push({ type: 'METHOD_EXIT', line: lineNumber, sequence: sequence++, timestampNanos, signature });
        break;
      }
      case 'SOQL_EXECUTE_BEGIN': {
        // TIMESTAMP|SOQL_EXECUTE_BEGIN|[line]|Aggregations:N|query text
        const lineNumber = parseLineNumber(fields[2]);
        const aggregations = parseIntSafe(fields[3]);
        const query = fields[4] ?? '';
        events.push({
          type: 'SOQL_EXECUTE_BEGIN',
          line: lineNumber,
          sequence: sequence++,
          timestampNanos,
          aggregations,
          query,
        });
        break;
      }
      case 'SOQL_EXECUTE_END': {
        // TIMESTAMP|SOQL_EXECUTE_END|[line]|Rows:N
        const lineNumber = parseLineNumber(fields[2]);
        const rows = parseIntSafe(fields[3]);
        events.push({ type: 'SOQL_EXECUTE_END', line: lineNumber, sequence: sequence++, timestampNanos, rows });
        break;
      }
      case 'DML_BEGIN': {
        // TIMESTAMP|DML_BEGIN|[line]|Op:Insert|Type:Account|Rows:1
        const lineNumber = parseLineNumber(fields[2]);
        const operation = (fields[3] ?? '').replace(/^Op:/, '');
        const objectType = (fields[4] ?? '').replace(/^Type:/, '');
        const rows = parseIntSafe(fields[5]);
        events.push({
          type: 'DML_BEGIN',
          line: lineNumber,
          sequence: sequence++,
          timestampNanos,
          operation,
          objectType,
          rows,
        });
        break;
      }
      case 'DML_END': {
        const lineNumber = parseLineNumber(fields[2]);
        events.push({ type: 'DML_END', line: lineNumber, sequence: sequence++, timestampNanos });
        break;
      }
      case 'EXCEPTION_THROWN': {
        // TIMESTAMP|EXCEPTION_THROWN|[line]|ExceptionType: message
        const lineNumber = parseLineNumber(fields[2]);
        const detail = fields[3] ?? '';
        const colonIndex = detail.indexOf(':');
        const exceptionType = colonIndex >= 0 ? detail.slice(0, colonIndex).trim() : detail.trim();
        const message = colonIndex >= 0 ? detail.slice(colonIndex + 1).trim() : '';
        events.push({
          type: 'EXCEPTION_THROWN',
          line: lineNumber,
          sequence: sequence++,
          timestampNanos,
          exceptionType,
          message,
        });
        break;
      }
      case 'CODE_UNIT_STARTED': {
        // TIMESTAMP|CODE_UNIT_STARTED|[EXTERNAL]|01p000000000001|name
        // or TIMESTAMP|CODE_UNIT_STARTED|[EXTERNAL]|name|typeRef
        // The exact field layout varies (trigger vs class vs EXTERNAL entry
        // point); take the last field as the typeRef when there are 5+
        // fields, and the last field as the name otherwise.
        const name = fields.length >= 5 ? fields[4] : fields[fields.length - 1];
        const typeRef = fields.length >= 5 ? fields[fields.length - 1] : undefined;
        events.push({
          type: 'CODE_UNIT_STARTED',
          line: -1,
          sequence: sequence++,
          timestampNanos,
          name: name ?? '',
          typeRef: typeRef !== name ? typeRef : undefined,
        });
        break;
      }
      case 'CODE_UNIT_FINISHED': {
        const name = fields[fields.length - 1] ?? '';
        events.push({ type: 'CODE_UNIT_FINISHED', line: -1, sequence: sequence++, timestampNanos, name });
        break;
      }
      default:
        // Not an event type this overlay needs - skip silently.
        break;
    }
  }

  return { events };
}

/**
 * Finds the SOQL_EXECUTE_BEGIN or DML_BEGIN event immediately preceding a
 * given END event (by sequence) at the same line number, and returns the
 * elapsed time between them in milliseconds. Returns 0 if no matching BEGIN
 * is found - this is a best-effort pairing (logs don't nest overlapping
 * operations on the same line in practice), not a guarantee.
 */
export function elapsedMillisBetween(beginTimestampNanos: number, endTimestampNanos: number): number {
  const deltaNanos = endTimestampNanos - beginTimestampNanos;
  return deltaNanos > 0 ? Math.round(deltaNanos / 1_000_000) : 0;
}

/** Extracts just the events of a given type, preserving log order. */
export function eventsOfType<T extends ApexLogEvent['type']>(
  parsed: ParsedApexLog,
  type: T
): Array<Extract<ApexLogEvent, { type: T }>> {
  return parsed.events.filter((e): e is Extract<ApexLogEvent, { type: T }> => e.type === type);
}
