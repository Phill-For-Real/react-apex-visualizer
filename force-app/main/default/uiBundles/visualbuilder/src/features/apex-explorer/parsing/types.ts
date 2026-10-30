import type { Graph } from '../model/graph';

export interface ParseError {
  line: number;
  column: number;
  message: string;
}

export interface ParseResult {
  graph: Graph;
  errors: ParseError[];
}
