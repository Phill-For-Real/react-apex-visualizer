import {
  ApexParserBaseVisitor,
  type ClassDeclarationContext,
  type TriggerUnitContext,
  type MethodDeclarationContext,
  type IfStatementContext,
  type ForStatementContext,
  type WhileStatementContext,
  type DoWhileStatementContext,
  type TryStatementContext,
  type CatchClauseContext,
  type InsertStatementContext,
  type UpdateStatementContext,
  type DeleteStatementContext,
  type UpsertStatementContext,
  type UndeleteStatementContext,
  type MergeStatementContext,
  type SoqlPrimaryContext,
  type DotExpressionContext,
  type MethodCallExpressionContext,
  type ModifierContext,
  type ApexParserRuleContext,
  type FieldDeclarationContext,
  type LocalVariableDeclarationContext,
  type FormalParameterContext,
  type VariableDeclaratorContext,
  type ClassBodyDeclarationContext,
} from '@apexdevtools/apex-parser';
import type { GraphNode, GraphEdge, NodeKind, SourceRef } from '../model/graph';
import type { VariableInfo } from './variableInfo';

interface Accumulator {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/** Method names (case-insensitive) that indicate dynamic SOQL we flag as an opaque dataOperation. */
const DYNAMIC_SOQL_METHODS = new Set(['query', 'getquerylocator', 'countquery']);

/** Interface names (case-insensitive, last segment) that mark a class as async dispatch infrastructure. */
const ASYNC_INTERFACES = new Set(['queueable', 'batchable', 'schedulable']);

const MAX_LABEL_LENGTH = 80;

export type Visibility = 'public' | 'private' | 'protected' | 'global';

export class ApexGraphVisitor extends ApexParserBaseVisitor<void> {
  private readonly fileName: string;
  private readonly source: string;
  private readonly acc: Accumulator = { nodes: [], edges: [] };
  private nextId = 0;
  // Stack of container node ids; new nodes are appended as children of the top of the stack.
  private readonly containerStack: string[] = [];
  // Track the visibility of the current method being visited (set by visitClassBodyDeclaration).
  private currentMethodVisibility: Visibility | null = null;

  constructor(source: string, fileName: string) {
    super();
    this.source = source;
    this.fileName = fileName;
  }

  get result(): Accumulator {
    return this.acc;
  }

  private newId(prefix: string): string {
    this.nextId += 1;
    return `${prefix}-${this.nextId}`;
  }

  private sourceRef(ctx: ApexParserRuleContext): SourceRef {
    return {
      file: this.fileName,
      startLine: ctx.start.line,
      endLine: ctx.stop?.line ?? ctx.start.line,
    };
  }

  /**
   * Returns the original source text for a rule context, preserving
   * whitespace - unlike ctx.getText(), which concatenates token text with
   * no separators and produces unreadable labels (e.g. "insertnewTask").
   * Collapses internal newlines/runs of whitespace to single spaces and
   * truncates long snippets so labels stay single-line and bounded.
   */
  private originalText(ctx: ApexParserRuleContext): string {
    const stop = ctx.stop ?? ctx.start;
    const raw = this.source.slice(ctx.start.start, stop.stop + 1);
    const normalized = raw.replace(/\s+/g, ' ').trim();
    return normalized.length > MAX_LABEL_LENGTH
      ? `${normalized.slice(0, MAX_LABEL_LENGTH - 1)}…`
      : normalized;
  }

  private currentContainer(): string | undefined {
    return this.containerStack[this.containerStack.length - 1];
  }

  /**
   * Nearest open container whose kind is 'step' (a method) or 'process' (a
   * class/trigger body, for locals declared directly in a static
   * initializer-like position) - used for local variable declarations so
   * they attach to the owning method/class rather than to a nested
   * if/loop/try block that merely happens to be the innermost container at
   * the declaration site. Falls back to the innermost container if no
   * step/process ancestor is on the stack (shouldn't normally happen, but
   * degrades gracefully rather than dropping the variable).
   */
  private currentMethodOrProcessContainer(): string | undefined {
    for (let i = this.containerStack.length - 1; i >= 0; i -= 1) {
      const id = this.containerStack[i];
      const node = this.acc.nodes.find((n) => n.id === id);
      if (node && (node.kind === 'step' || node.kind === 'process')) {
        return id;
      }
    }
    return this.currentContainer();
  }

  /**
   * Appends variable declarations onto a container node's
   * `data.variables` (GraphNode's existing kind-specific metadata escape
   * hatch - see model/graph.ts). Looked up by id rather than captured by
   * reference because emitContainerNode/addNode push onto this.acc.nodes
   * directly, so the node already exists in the accumulator by the time
   * this is called from within withContainer's callback.
   */
  private attachVariables(containerId: string | undefined, variables: VariableInfo[]): void {
    if (!containerId || variables.length === 0) return;
    const container = this.acc.nodes.find((n) => n.id === containerId);
    if (!container) return;
    const existing = (container.data?.variables as VariableInfo[] | undefined) ?? [];
    container.data = { ...container.data, variables: [...existing, ...variables] };
  }

  /**
   * Shared shape extraction for field/local variable declarations - both
   * FieldDeclarationContext and LocalVariableDeclarationContext expose the
   * same typeRef()/variableDeclarators() shape.
   */
  private extractVariableDeclarations(
    ctx: FieldDeclarationContext | LocalVariableDeclarationContext,
    kind: 'field' | 'local'
  ): VariableInfo[] {
    const type = this.originalText(ctx.typeRef());
    return ctx
      .variableDeclarators()
      .variableDeclarator_list()
      .map((declarator: VariableDeclaratorContext) => ({
        name: declarator.id().getText(),
        type,
        line: declarator.start.line,
        kind,
      }));
  }

  /**
   * Extracts the visibility modifier from a ClassBodyDeclarationContext's
   * modifier list. Returns the first access-level modifier found
   * ('public', 'private', 'protected', 'global'), or 'public' as a default
   * if none is specified (Apex's implicit default).
   */
  private extractVisibility(ctx: ClassBodyDeclarationContext): Visibility {
    for (const modifier of ctx.modifier_list()) {
      if (modifier.GLOBAL()) return 'global';
      if (modifier.PUBLIC()) return 'public';
      if (modifier.PROTECTED()) return 'protected';
      if (modifier.PRIVATE()) return 'private';
    }
    return 'public'; // Default in Apex
  }

  private addNode(node: GraphNode): void {
    this.acc.nodes.push(node);
    const parentId = this.currentContainer();
    if (parentId) {
      const parent = this.acc.nodes.find((n) => n.id === parentId);
      if (parent) {
        parent.children = [...(parent.children ?? []), node.id];
      }
      this.acc.edges.push({
        id: this.newId('edge'),
        source: parentId,
        target: node.id,
        kind: 'control',
      });
    }
  }

  private withContainer<T>(containerId: string, fn: () => T): T {
    this.containerStack.push(containerId);
    try {
      return fn();
    } finally {
      this.containerStack.pop();
    }
  }

  private emitContainerNode(kind: NodeKind, label: string, ctx: ApexParserRuleContext): string {
    const id = this.newId(kind);
    this.addNode({ id, kind, label, sourceRef: this.sourceRef(ctx), children: [] });
    return id;
  }

  visitClassDeclaration = (ctx: ClassDeclarationContext): void => {
    const name = ctx.id().getText();
    const implementsTypes = ctx.typeList()?.typeRef_list().map((t) => t.getText().toLowerCase()) ?? [];
    const asyncInterface = implementsTypes.find((t) => ASYNC_INTERFACES.has(t.split('.').pop() ?? t));

    const id = this.emitContainerNode('process', name, ctx);
    this.withContainer(id, () => {
      if (asyncInterface) {
        this.emitExternalCall(`implements ${asyncInterface}`, ctx);
      }
      this.visitChildren(ctx);
    });
  };

  visitTriggerUnit = (ctx: TriggerUnitContext): void => {
    const names = ctx.id_list().map((i) => i.getText());
    const label = names.length > 0 ? `trigger ${names[0]}` : 'trigger';
    const id = this.emitContainerNode('process', label, ctx);
    this.withContainer(id, () => this.visitChildren(ctx));
  };

  /**
   * Intercepts class body declarations to extract and track the visibility
   * modifiers before delegating to the member declaration (which may be a
   * method, field, constructor, etc.). The visibility is stored in
   * currentMethodVisibility so visitMethodDeclaration can access it and
   * attach it to the method node's data.
   */
  visitClassBodyDeclaration = (ctx: ClassBodyDeclarationContext): void => {
    const visibility = this.extractVisibility(ctx);
    const prevVisibility = this.currentMethodVisibility;
    this.currentMethodVisibility = visibility;
    try {
      this.visitChildren(ctx);
    } finally {
      this.currentMethodVisibility = prevVisibility;
    }
  };

  visitMethodDeclaration = (ctx: MethodDeclarationContext): void => {
    const name = ctx.id().getText();
    const id = this.emitContainerNode('step', `method ${name}()`, ctx);
    // Attach the method's visibility modifier to its node data
    const node = this.acc.nodes.find((n) => n.id === id);
    if (node && this.currentMethodVisibility) {
      node.data = { ...node.data, visibility: this.currentMethodVisibility };
    }
    this.attachVariables(id, this.extractFormalParameters(ctx));
    this.withContainer(id, () => this.visitChildren(ctx));
  };

  private extractFormalParameters(ctx: MethodDeclarationContext): VariableInfo[] {
    const parameters = ctx.formalParameters()?.formalParameterList()?.formalParameter_list() ?? [];
    return parameters.map((p: FormalParameterContext) => ({
      name: p.id().getText(),
      type: this.originalText(p.typeRef()),
      line: p.start.line,
      kind: 'parameter' as const,
    }));
  }

  /**
   * Class-level field declarations (e.g. `private Integer counter;`).
   * Attached onto whichever container is currently open - for a field this
   * is always the enclosing class's own `process` node, since fields are
   * only legal as direct children of a class body. Still delegates to
   * visitChildren so an initializer expression (e.g. `Integer x =
   * [SELECT COUNT() FROM Account];`) is traversed exactly as it was before
   * this override existed.
   */
  visitFieldDeclaration = (ctx: FieldDeclarationContext): void => {
    this.attachVariables(this.currentContainer(), this.extractVariableDeclarations(ctx, 'field'));
    this.visitChildren(ctx);
  };

  /**
   * In-method local variable declarations (e.g. `Integer total = 0;`).
   * Attached onto the enclosing method's `step` node (or the class/trigger
   * `process` node as a fallback) rather than onto a nested if/loop/try
   * container, so "variables in scope under this method" stays a single,
   * stable list regardless of which branch a declaration happens to sit
   * in - a deliberate simplification per docs/design.md's non-goal of a
   * full symbol table/scope resolver.
   */
  visitLocalVariableDeclaration = (ctx: LocalVariableDeclarationContext): void => {
    this.attachVariables(this.currentMethodOrProcessContainer(), this.extractVariableDeclarations(ctx, 'local'));
    this.visitChildren(ctx);
  };

  visitIfStatement = (ctx: IfStatementContext): void => {
    const id = this.emitContainerNode('decision', `if ${this.originalText(ctx.parExpression())}`, ctx);
    this.withContainer(id, () => {
      for (const statement of ctx.statement_list()) {
        this.visit(statement);
      }
    });
  };

  visitForStatement = (ctx: ForStatementContext): void => {
    const id = this.emitContainerNode('loop', `for (${this.originalText(ctx.forControl())})`, ctx);
    this.withContainer(id, () => this.visit(ctx.statement()));
  };

  visitWhileStatement = (ctx: WhileStatementContext): void => {
    const id = this.emitContainerNode('loop', `while ${this.originalText(ctx.parExpression())}`, ctx);
    this.withContainer(id, () => this.visit(ctx.statement()));
  };

  visitDoWhileStatement = (ctx: DoWhileStatementContext): void => {
    const id = this.emitContainerNode('loop', `do...while ${this.originalText(ctx.parExpression())}`, ctx);
    this.withContainer(id, () => this.visit(ctx.block()));
  };

  visitTryStatement = (ctx: TryStatementContext): void => {
    const id = this.emitContainerNode('tryCatch', 'try', ctx);
    this.withContainer(id, () => {
      this.visit(ctx.block());
      for (const clause of ctx.catchClause_list()) {
        this.visit(clause);
      }
      const finallyBlock = ctx.finallyBlock();
      if (finallyBlock) {
        this.visit(finallyBlock);
      }
    });
  };

  visitCatchClause = (ctx: CatchClauseContext): void => {
    const typeName = ctx.qualifiedName().getText();
    const id = this.emitContainerNode('tryCatch', `catch (${typeName})`, ctx);
    this.withContainer(id, () => this.visit(ctx.block()));
  };

  private emitDmlNode(operation: string, ctx: ApexParserRuleContext): void {
    const id = this.newId('dml');
    this.addNode({
      id,
      kind: 'dataOperation',
      label: this.originalText(ctx),
      sourceRef: this.sourceRef(ctx),
      data: { operation: 'DML', dmlType: operation.toLowerCase() },
    });
  }

  visitInsertStatement = (ctx: InsertStatementContext): void => this.emitDmlNode('insert', ctx);
  visitUpdateStatement = (ctx: UpdateStatementContext): void => this.emitDmlNode('update', ctx);
  visitDeleteStatement = (ctx: DeleteStatementContext): void => this.emitDmlNode('delete', ctx);
  visitUpsertStatement = (ctx: UpsertStatementContext): void => this.emitDmlNode('upsert', ctx);
  visitUndeleteStatement = (ctx: UndeleteStatementContext): void => this.emitDmlNode('undelete', ctx);
  visitMergeStatement = (ctx: MergeStatementContext): void => this.emitDmlNode('merge', ctx);

  visitSoqlPrimary = (ctx: SoqlPrimaryContext): void => {
    const id = this.newId('soql');
    this.addNode({
      id,
      kind: 'dataOperation',
      label: this.originalText(ctx),
      sourceRef: this.sourceRef(ctx),
      data: { operation: 'SOQL' },
    });
  };

  visitMethodCallExpression = (ctx: MethodCallExpressionContext): void => {
    const methodName = ctx.methodCall().id()?.getText();
    if (methodName && /^(enqueuejob|publish)$/i.test(methodName)) {
      this.emitExternalCall(methodName, ctx);
      return;
    }
    this.visitChildren(ctx);
  };

  visitDotExpression = (ctx: DotExpressionContext): void => {
    const dotCall = ctx.dotMethodCall();
    const methodName = dotCall?.anyId()?.getText();
    if (methodName) {
      if (DYNAMIC_SOQL_METHODS.has(methodName.toLowerCase())) {
        this.emitOpaqueNode(`Database.${methodName}(...)`, ctx);
        return;
      }
      if (/^(enqueuejob|publish|execute)$/i.test(methodName)) {
        this.emitExternalCall(this.originalText(ctx), ctx);
        return;
      }
    }
    this.visitChildren(ctx);
  };

  private emitExternalCall(label: string, ctx: ApexParserRuleContext): void {
    const id = this.newId('external');
    this.addNode({
      id,
      kind: 'externalCall',
      label,
      sourceRef: this.sourceRef(ctx),
    });
  }

  /**
   * Dynamic Apex the parser can locate syntactically but can't resolve the
   * meaning of (e.g. Database.query(someStringVar)) - degrade gracefully to
   * an opaque step rather than failing or guessing at its behavior.
   */
  private emitOpaqueNode(label: string, ctx: ApexParserRuleContext): void {
    const id = this.newId('opaque');
    this.addNode({
      id,
      kind: 'dataOperation',
      label,
      sourceRef: this.sourceRef(ctx),
      data: { operation: 'SOQL', opaque: true },
    });
  }

  visitModifier = (ctx: ModifierContext): void => {
    const annotation = ctx.annotation();
    if (annotation) {
      const name = annotation.id().getText();
      if (/^future$/i.test(name)) {
        this.emitExternalCall('@future', ctx);
      }
    }
    this.visitChildren(ctx);
  };
}
