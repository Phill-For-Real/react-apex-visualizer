# Apex Visual Flow Explorer — Design Doc (Phase 0)

## 1. What this is

A visual explorer that turns Apex classes/triggers into interactive flowcharts for Salesforce admins, with an optional overlay of real execution data (debug logs) on top of the static diagram. Built as a Salesforce **UI Bundle** — a native, session-authenticated React SPA deployed as a `CustomApplication`.

Two audiences: internal admins/architects doing governance, onboarding, and incident review; and a possible future client-facing demo/packaged offering. Branding stays neutral.

## 2. Architecture

Three layers, kept decoupled and independently testable:

1. **Parsing/modeling layer** — Apex source + org metadata → generic graph.
2. **Runtime overlay layer** — debug logs / event monitoring → stats keyed onto the same graph.
3. **Visualization layer** — React Flow canvas rendering nodes/edges/annotations from the generic schema, with an Apex-specific adapter sitting in front of it. The canvas itself stays Apex-agnostic.

## 3. Graph schema

```ts
type NodeKind =
  | "process"       // top-level container: a class, trigger, or flow
  | "step"           // generic executable statement
  | "decision"       // if/switch branch
  | "loop"           // for/while/do-while — rendered as a React Flow group/subflow
  | "tryCatch"       // try/catch/finally — rendered as a group
  | "dataOperation"  // SOQL/SOSL/DML
  | "externalCall"   // callout, @future, Queueable, Batchable, Schedulable, Platform Event publish
  | "group";         // generic container, for extensibility beyond Apex

interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  sourceRef?: { file: string; startLine: number; endLine: number };
  annotations?: Annotation[];
  children?: string[]; // for group/loop/tryCatch containers
}

interface Annotation {
  type: "soqlInLoop" | "dmlInLoop" | "runtimeStat" | "exception" | "note";
  severity: "info" | "warning" | "critical";
  data: Record<string, unknown>;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: "control" | "dataDependency" | "invokes";
  label?: string;
}
```

Governor-limit smells (SOQL-in-loop, DML-in-loop, etc.) are first-class annotations rendered directly on the offending node as a visible badge — not a side-panel lint report. This in-diagram visibility is the main differentiator versus existing static-analysis tools.

This schema is designed generically — Apex is the first consumer, not the only one. A Phase 5 stretch goal is proving this by rendering one non-Apex example (e.g. an approval-process definition) through the same schema.

## 4. Parsing data sources

### Static parsing: `@apexdevtools/apex-parser`

The build spec's original preference was to drive PMD's Apex module headlessly and serialize its AST to JSON. **That approach does not work here**: PMD is a JVM tool, and the UI Bundle is a pure client-side SPA with no server-side execution model of its own to host a JVM process.

Decision: use **`@apexdevtools/apex-parser`** instead — a TypeScript/ANTLR4-based Apex parser (BSD-3-Clause license, same permissive terms PMD would have offered) that ships a browser ESM bundle and runs entirely client-side, in the UI Bundle itself. No external service, no additional hosting surface.

Required node coverage for Phase 1–2: method/trigger entry context, branches, loops, SOQL/SOSL, DML, try/catch, async dispatch (`@future`, Queueable, Batchable, Schedulable, Platform Event publish/subscribe). Where the parser can't fully resolve something (dynamic Apex, heavy reflection, dynamic SOQL built from strings), degrade gracefully — render an "opaque" step node rather than failing or guessing.

### Cross-component call graph (Phase 2): Tooling API

`MetadataComponentDependency` (supplemented by `SymbolTable` for compile-time method/field signatures) drives the cross-component graph. **Risk accepted, not a blocker**: `MetadataComponentDependency` is officially Beta and explicitly not guaranteed by Salesforce ("for evaluation purposes only, not for production use," no SLA, can be discontinued). It remains the only practical API for this; Phase 2 planning should note this as a known fragility to watch, not re-litigate the choice.

**Access path**: the UI Bundle's data-access convention (`AGENT.md`) only permits GraphQL (`uiapi`), UI API REST, Apex REST, Connect REST, and Einstein LLM from the client. Tooling API isn't in that list. Resolution: add a custom **Apex REST proxy class** (new Apex code, Phase 2 work) that the React app calls via `sdk.fetch` (permitted), which internally performs the Tooling API callout/query. This keeps every client network call within the project's existing permitted-API convention rather than carving out a one-off exception.

### Runtime overlay (Phase 3): ApexLog + Event Monitoring

`ApexLog` lines map almost one-to-one onto the node vocabulary (`METHOD_ENTRY`/`EXIT`, `SOQL_EXECUTE_BEGIN`/`END`, `DML_BEGIN`/`END`, `LIMIT_USAGE_FOR_NS`, `EXCEPTION_THROWN`). `TraceFlag`/`DebugLevel` provision capture; `ApexLog` retrieves it — sufficient for low-volume/dev use, but capped (~20MB), short-lived, and limited concurrent trace flags. For anything beyond ad hoc debugging, `EventLogFile` (Event Monitoring) is the production-scale alternative; this tradeoff should be surfaced to the user if/when Phase 3 planning reaches production-scale requirements. Same Apex REST proxy pattern applies for any of this that isn't reachable through the client's permitted API list.

The highest-value feature in this layer: stitching correlated transactions across async boundaries (trigger → handler → Queueable → platform event → downstream trigger) into one connected view instead of leaving them as disconnected per-transaction graphs.

Apex Interactive Debugger checkpoint/heap-dump objects (`ApexExecutionOverlayAction`/`Result`) are a Phase 5 stretch addition, not required for the core overlay.

## 5. Hosting and auth

**Decision: Salesforce UI Bundle**, session-authenticated — already scaffolded in this repo (`force-app/main/default/uiBundles/visualbuider/`).

This supersedes the build spec's original standalone-OAuth-vs-embedded-LWC framing. A UI Bundle is Salesforce's native mechanism for deploying a Vite/React SPA directly as a `CustomApplication`: no Connected App, no OAuth flow, no LWC shadow/light-DOM seam to manage — the admin logs into Salesforce as themselves and clicks into the app like any other tab. Existing field-level security and sharing rules apply automatically because the app runs in the viewing admin's own session (matches build-spec section 7's default security posture).

For the future client-facing demo scenario: a UI Bundle deploys like any other metadata component, so the same app can be deployed into a prospect's org for a demo without a separate build or hosting model.

## 6. State management: model/view store split

Zustand store, split into two slices that must never be merged:

- **`model` slice** — nodes/edges/annotations derived from code or logs. Replaced wholesale on reparse/re-ingest. The UI never mutates this directly.
- **`view` slice** — node positions, collapsed groups, active filters, active trace overlay, admin-authored notes. Persisted independently of the model.

This is the single most important architectural decision in the spec. It must be correct starting in Phase 1 — retrofitting it later means touching every consumer of the store. Phase 1 scaffolding reflects this split as two separate files under `store/` from the start, even before either slice has real logic.

## 7. Non-goals

- Not a full Apex compiler or type-checker. Degrade gracefully on anything unresolvable.
- Not aiming for exhaustive async/integration coverage on day one. Required set: `@future`, Queueable, Batchable, Schedulable, Platform Events. Continuation callouts and middleware/integration-hub patterns are out of scope unless specifically requested.
- Not a round-trip authoring tool. Apex → diagram only; no "generate Apex from the diagram."
- Hosting model is decided (section 5) — not an open question for later phases.

## 8. Phase roadmap (restated from build spec, unchanged)

Work through phases in order; each phase's closeout plans the next in detail.

- **Phase 1** — Static single-class/trigger viewer (MVP): paste/upload one Apex class/trigger with a loop, branch, SOQL, and DML; render a DAG with nested loop/try-catch groups, SOQL/DML-in-loop badges, elkjs layout.
- **Phase 2** — Cross-component graph via `MetadataComponentDependency` (Apex REST proxy), click-through navigation between classes.
- **Phase 3** — Runtime overlay from `ApexLog`, including at least one stitched async-boundary sequence.
- **Phase 4** — Dual-shell: this UI Bundle already covers "embedded in Salesforce"; re-evaluate whether a separate standalone deployment target is still needed once Phase 1–3 are live, since the UI Bundle model may make that distinction moot. Admin-authored view-state persistence; FLS-aware log redaction by default.
- **Phase 5** — Stretch: non-Apex schema proof, Interactive Debugger heap-dump overlays.
