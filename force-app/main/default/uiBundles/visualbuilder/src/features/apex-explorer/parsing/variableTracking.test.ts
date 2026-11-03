import { describe, expect, it } from 'vitest';
import { parseApexToGraph } from './apexToGraph';
import type { VariableInfo } from './variableInfo';
import type { GraphNode } from '../model/graph';

function variablesOf(node: GraphNode | undefined): VariableInfo[] {
  return (node?.data?.variables as VariableInfo[] | undefined) ?? [];
}

describe('variable/field/parameter declaration tracking (ApexGraphVisitor)', () => {
  it('attaches class-level field declarations onto the process node', () => {
    const source = `
      public class Foo {
        private Integer counter;
        private String label = 'hi';
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');
    expect(errors).toHaveLength(0);

    const processNode = graph.nodes.find((n) => n.kind === 'process');
    const variables = variablesOf(processNode);

    expect(variables).toHaveLength(2);
    expect(variables.find((v) => v.name === 'counter')).toMatchObject({ type: 'Integer', kind: 'field' });
    expect(variables.find((v) => v.name === 'label')).toMatchObject({ type: 'String', kind: 'field' });
  });

  it('attaches method parameters onto the owning step node', () => {
    const source = `
      public class Foo {
        public void run(List<Id> accountIds, Boolean dryRun) {
          System.debug(dryRun);
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');
    expect(errors).toHaveLength(0);

    const methodNode = graph.nodes.find((n) => n.kind === 'step' && n.label.startsWith('method run'));
    const variables = variablesOf(methodNode);

    expect(variables).toHaveLength(2);
    expect(variables.find((v) => v.name === 'accountIds')).toMatchObject({
      type: 'List<Id>',
      kind: 'parameter',
    });
    expect(variables.find((v) => v.name === 'dryRun')).toMatchObject({ type: 'Boolean', kind: 'parameter' });
  });

  it('attaches local variable declarations onto the enclosing method node', () => {
    const source = `
      public class Foo {
        public void run() {
          Integer total = 0;
          for (Integer i = 0; i < 10; i++) {
            total += i;
          }
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');
    expect(errors).toHaveLength(0);

    const methodNode = graph.nodes.find((n) => n.kind === 'step' && n.label.startsWith('method run'));
    const variables = variablesOf(methodNode);

    // "total", declared directly in the method body, rolls up onto the
    // method node rather than the nested loop container, per the "attach
    // to owning method" design decision. Note: the classic for-loop's own
    // init clause ("Integer i = 0") is NOT captured here - ApexGraphVisitor's
    // pre-existing visitForStatement only visits ctx.statement() (the loop
    // body), never ctx.forControl(), so LocalVariableDeclaration inside a
    // for-loop header is never reached by any visitor method. This is a
    // pre-existing traversal gap, out of scope to change here (see scope
    // boundaries: don't alter how existing node kinds are detected).
    expect(variables.map((v) => v.name)).toEqual(['total']);
    expect(variables.every((v) => v.kind === 'local')).toBe(true);

    const loopNode = graph.nodes.find((n) => n.kind === 'loop');
    expect(variablesOf(loopNode)).toHaveLength(0);
  });

  it('records the declaration line number for each variable', () => {
    const source = `public class Foo {
  public void run() {
    Integer total = 0;
  }
}`;
    const { graph } = parseApexToGraph(source, 'Foo.cls');
    const methodNode = graph.nodes.find((n) => n.kind === 'step');
    const variables = variablesOf(methodNode);
    expect(variables.find((v) => v.name === 'total')?.line).toBe(3);
  });

  it('handles multiple declarators in one statement', () => {
    const source = `
      public class Foo {
        public void run() {
          Integer a, b, c;
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');
    expect(errors).toHaveLength(0);
    const methodNode = graph.nodes.find((n) => n.kind === 'step');
    const variables = variablesOf(methodNode);
    expect(variables.map((v) => v.name).sort()).toEqual(['a', 'b', 'c']);
    expect(variables.every((v) => v.type === 'Integer')).toBe(true);
  });

  it('does not crash and attaches no variables for a method with no params/locals', () => {
    const source = `
      public class Foo {
        public void run() {
          System.debug('hi');
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');
    expect(errors).toHaveLength(0);
    const methodNode = graph.nodes.find((n) => n.kind === 'step');
    expect(variablesOf(methodNode)).toHaveLength(0);
  });
});
