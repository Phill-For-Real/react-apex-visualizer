export type NodeKind =
  | 'process'
  | 'step'
  | 'decision'
  | 'loop'
  | 'tryCatch'
  | 'dataOperation'
  | 'externalCall'
  | 'group';

export interface SourceRef {
  file: string;
  startLine: number;
  endLine: number;
}

export type AnnotationType = 'soqlInLoop' | 'dmlInLoop' | 'runtimeStat' | 'exception' | 'note';

export type AnnotationSeverity = 'info' | 'warning' | 'critical';

export interface Annotation {
  type: AnnotationType;
  severity: AnnotationSeverity;
  data: Record<string, unknown>;
}

export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  sourceRef?: SourceRef;
  annotations?: Annotation[];
  children?: string[];
  /** Kind-specific metadata, e.g. { operation: 'SOQL' } for a dataOperation node. */
  data?: Record<string, unknown>;
}

export type EdgeKind = 'control' | 'dataDependency' | 'invokes';

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  label?: string;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
