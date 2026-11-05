import { describe, expect, it } from 'vitest';
import { parseApexToGraph } from './apexToGraph';

describe('parseApexToGraph', () => {
  it('flags a SOQL query nested inside a loop with soqlInLoop', () => {
    const source = `
      public class Foo {
        public void run(List<Id> ids) {
          for (Id id : ids) {
            Account acc = [SELECT Id FROM Account WHERE Id = :id];
          }
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const loopNode = graph.nodes.find((n) => n.kind === 'loop');
    expect(loopNode).toBeDefined();

    const soqlNode = graph.nodes.find((n) => n.kind === 'dataOperation' && n.data?.operation === 'SOQL');
    expect(soqlNode).toBeDefined();
    expect(soqlNode?.annotations?.some((a) => a.type === 'soqlInLoop' && a.severity === 'critical')).toBe(true);
  });

  it('flags a DML statement nested inside a loop with dmlInLoop', () => {
    const source = `
      public class Foo {
        public void run(List<Account> accs) {
          for (Account acc : accs) {
            update acc;
          }
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const dmlNode = graph.nodes.find((n) => n.kind === 'dataOperation' && n.data?.operation === 'DML');
    expect(dmlNode).toBeDefined();
    expect(dmlNode?.annotations?.some((a) => a.type === 'dmlInLoop' && a.severity === 'critical')).toBe(true);
  });

  it('does not flag SOQL/DML that are outside any loop', () => {
    const source = `
      public class Foo {
        public void run() {
          Account acc = [SELECT Id FROM Account LIMIT 1];
          update acc;
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const dataOps = graph.nodes.filter((n) => n.kind === 'dataOperation');
    expect(dataOps).toHaveLength(2);
    for (const node of dataOps) {
      expect(node.annotations ?? []).toHaveLength(0);
    }
  });

  it('builds a tryCatch group with the catch clause as a child container', () => {
    const source = `
      public class Foo {
        public void run() {
          try {
            Integer x = 1 / 0;
          } catch (DmlException e) {
            System.debug(e);
          }
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const tryCatchNodes = graph.nodes.filter((n) => n.kind === 'tryCatch');
    // One for the try block, one for the catch clause.
    expect(tryCatchNodes).toHaveLength(2);
    const tryNode = tryCatchNodes.find((n) => n.label === 'try');
    expect(tryNode?.children?.length).toBeGreaterThan(0);
  });

  it('flags a class implementing Queueable with an externalCall node', () => {
    const source = `
      public class Foo implements Queueable {
        public void execute(QueueableContext context) {
          System.debug('run');
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const externalCallNode = graph.nodes.find((n) => n.kind === 'externalCall');
    expect(externalCallNode).toBeDefined();
    expect(externalCallNode?.label.toLowerCase()).toContain('queueable');
  });

  it('flags a @future method with an externalCall node', () => {
    const source = `
      public class Foo {
        @future
        public static void runAsync() {
          System.debug('async');
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const externalCallNode = graph.nodes.find((n) => n.kind === 'externalCall');
    expect(externalCallNode).toBeDefined();
    expect(externalCallNode?.label).toBe('@future');
  });

  it('builds a process node for a trigger', () => {
    const source = `
      trigger AccountTrigger on Account (before insert, before update) {
        for (Account acc : Trigger.new) {
          acc.Rating = 'Hot';
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'AccountTrigger.trigger');

    expect(errors).toHaveLength(0);
    const processNode = graph.nodes.find((n) => n.kind === 'process');
    expect(processNode?.label).toContain('AccountTrigger');
  });

  it('does not throw on syntactically invalid input and reports errors', () => {
    const source = `public class Foo { public void run( { incomplete`;

    expect(() => parseApexToGraph(source, 'Foo.cls')).not.toThrow();
    const { errors } = parseApexToGraph(source, 'Foo.cls');
    expect(errors.length).toBeGreaterThan(0);
  });

  it('degrades gracefully on dynamic SOQL via Database.query', () => {
    const source = `
      public class Foo {
        public void run(String q) {
          List<SObject> results = Database.query(q);
        }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const opaqueNode = graph.nodes.find((n) => n.data?.opaque === true);
    expect(opaqueNode).toBeDefined();
  });

  it('captures method visibility modifiers (public, private, protected, global)', () => {
    const source = `
      public class Foo {
        public void publicMethod() { }
        private void privateMethod() { }
        protected void protectedMethod() { }
        global void globalMethod() { }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const methods = graph.nodes.filter((n) => n.kind === 'step');
    expect(methods).toHaveLength(4);

    const publicMethod = methods.find((n) => n.label.includes('publicMethod'));
    expect(publicMethod?.data?.visibility).toBe('public');

    const privateMethod = methods.find((n) => n.label.includes('privateMethod'));
    expect(privateMethod?.data?.visibility).toBe('private');

    const protectedMethod = methods.find((n) => n.label.includes('protectedMethod'));
    expect(protectedMethod?.data?.visibility).toBe('protected');

    const globalMethod = methods.find((n) => n.label.includes('globalMethod'));
    expect(globalMethod?.data?.visibility).toBe('global');
  });

  it('defaults method visibility to public when not explicitly specified', () => {
    const source = `
      public class Foo {
        void implicitlyPublicMethod() { }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const methodNode = graph.nodes.find((n) => n.kind === 'step');
    expect(methodNode?.data?.visibility).toBe('public');
  });

  it('captures visibility for static methods', () => {
    const source = `
      public class Foo {
        public static void staticPublic() { }
        private static void staticPrivate() { }
      }
    `;
    const { graph, errors } = parseApexToGraph(source, 'Foo.cls');

    expect(errors).toHaveLength(0);
    const methods = graph.nodes.filter((n) => n.kind === 'step');
    const publicStatic = methods.find((n) => n.label.includes('staticPublic'));
    expect(publicStatic?.data?.visibility).toBe('public');

    const privateStatic = methods.find((n) => n.label.includes('staticPrivate'));
    expect(privateStatic?.data?.visibility).toBe('private');
  });
});
