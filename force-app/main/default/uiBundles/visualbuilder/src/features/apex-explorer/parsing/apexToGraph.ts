import { ApexErrorListener, ApexParserFactory } from '@apexdevtools/apex-parser';
import { ApexGraphVisitor } from './ApexGraphVisitor';
import { flagGovernorLimitSmells } from './flagGovernorLimitSmells';
import { trackVariableUsages } from './trackVariableUsages';
import type { ParseError, ParseResult } from './types';

class CollectingErrorListener extends ApexErrorListener {
  readonly errors: ParseError[] = [];

  apexSyntaxError(line: number, column: number, msg: string): void {
    this.errors.push({ line, column, message: msg });
  }
}

/**
 * Parses Apex source (a class or trigger body) into the generic Graph schema.
 * Never throws on malformed input - syntax errors are collected and returned
 * alongside whatever graph could still be built.
 */
export function parseApexToGraph(source: string, fileName: string): ParseResult {
  const errorListener = new CollectingErrorListener();
  const { parser } = ApexParserFactory.createLexerAndParser(source, errorListener);

  const visitor = new ApexGraphVisitor(source, fileName);

  const trimmed = source.trimStart();
  const isLikelyTrigger = /^trigger\b/i.test(trimmed);

  try {
    if (isLikelyTrigger) {
      visitor.visit(parser.triggerUnit());
    } else {
      visitor.visit(parser.compilationUnit());
    }
  } catch {
    // Parser already reported syntax errors via the listener; fall through
    // with whatever partial graph was built before the failure.
  }

  const graphWithSmells = flagGovernorLimitSmells(visitor.result);
  const graph = trackVariableUsages(graphWithSmells, source);

  return { graph, errors: errorListener.errors };
}
