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

## 9. Phase 2 implementation notes

Phase 2 adds a cross-component dependency graph: a new Apex REST proxy
(`ApexDependencyController`) that queries `MetadataComponentDependency` via
the Tooling API and returns a clean edge list, a client service
(`apexDependencyService.ts`) that calls it through `sdk.fetch`, and a pure
post-processing step (`mergeDependencyGraph.ts`, modeled on
`flagGovernorLimitSmells.ts`) that attaches the resulting `externalCall`
nodes and `invokes` edges onto a graph already produced by Phase 1's parser.
Clicking a dependency-backed `externalCall` node (see `ExternalCallNode.tsx`)
re-runs the same load-and-render pipeline used by the org browser
(`useApexComponentLoader.ts`) against the target component, replacing the
model slice's graph - this is the "jump into that class's own view"
click-through behavior the acceptance criteria calls for.

### Why this needs a real HTTP callout, unlike Phase 1's org browser

`ApexSourceBrowserController` (Phase 1/org-browse) queries `ApexClass`/
`ApexTrigger` directly via plain SOQL inside Apex - no callout, because
`Body` is reachable from Apex's own database layer even though it's Tooling
API-only from the *external* REST surface. `MetadataComponentDependency` is
different: it has no plain-SOQL path from Apex at all. The only way to read
it is the external Tooling API query endpoint
(`/services/data/v{ver}/tooling/query`), so `ApexDependencyController`
necessarily makes a same-org HTTP callout to reach it, authenticated with
the running admin's own session (`UserInfo.getSessionId()`) - no new
privilege or separate auth flow, just the logged-in admin's existing access
reached over HTTP instead of SOQL.

The same investigation applies to `ApexClass.SymbolTable`: it's a Tooling
API-documented complex type with no plain-SOQL path either, so a future
pass that wants finer-grained method/variable-level references would need
this same callout pattern. The current `ApexDependencyController` doesn't
query it yet - `MetadataComponentDependency` alone is sufficient to
demonstrate the required trigger-to-class and class-to-class edges - but
the callout helper is structured so a `SymbolTable` query can reuse it later.

### Remote Site Setting decision: not needed, by design

Normally, every Apex HTTP callout requires a Remote Site Setting (or Named
Credential) authorizing the target domain, and Salesforce does **not**
exempt same-org/self callouts from that rule as a general matter. A naive
implementation of this feature would therefore need a `RemoteSiteSetting`
metadata component - and since the org's exact My Domain URL isn't known
until deploy time, that would normally mean either a wildcard pattern
(Remote Site Settings don't support wildcard URLs) or a manual post-deploy
step to fill in the real domain.

`ApexDependencyController` avoids all of that by building its callout
endpoint from `Url.getOrgDomainUrl()` rather than a hardcoded or
configured URL. Salesforce's own Apex reference documentation for this
method states explicitly:

> "You don't need a RemoteSiteSetting for your org to interact with the
> Salesforce APIs using domain URLs retrieved with this method."

This is a documented, built-in exemption - not a workaround - and it's why
no `RemoteSiteSetting` metadata component is deployed for this feature.
There is consequently **no manual post-deploy step** required for this
callout to work: the endpoint resolves to the deploying org's own domain
automatically at runtime, for whichever org the UI Bundle is deployed into
(including the future client-facing demo scenario from section 5).

### Beta risk handling

`MetadataComponentDependency` is officially Beta ("for evaluation purposes
only, not for production use," per Salesforce's own docs - see section 4).
`ApexDependencyController` treats every failure mode (callout error,
non-200 Tooling API response, malformed/empty JSON) as a graceful empty
result (`available: false`) rather than a thrown exception, so the proxy
always returns HTTP 200. The client mirrors this: `apexDependencyService.ts`
never throws for "no dependency data," and the UI
(`ApexFlowCanvas.tsx`/`viewSlice.dependencyStatus`) shows a small
non-blocking "no dependency data available" notice instead of an error
state or a crash. The Phase 1 diagram for the viewed component always
renders regardless of whether the dependency fetch succeeds.

## 10. Phase 3 implementation notes

Phase 3 adds the runtime overlay: a new Apex REST proxy
(`ApexLogController`) that reaches `ApexLog` via the Tooling API, a log
line parser (`parseApexLog.ts`) that turns raw debug-log text into
structured events, and a pure post-processing step (`applyRuntimeOverlay.ts`,
modeled on `flagGovernorLimitSmells.ts`/`mergeDependencyGraph.ts`) that
attaches `runtimeStat`/`exception` annotations onto a graph already
produced by Phase 1's parser (and, if present, Phase 2's dependency merge).
A new `ApexLogPicker` component lets the user pick a recent log and
overlay it onto whatever diagram is currently rendered; selection is
tracked in `viewSlice.activeTraceId` and a new `runtimeOverlayStatus`
field, following the same model/view split and status-flag pattern Phase 2
established for `dependencyStatus`.

### API facts relied on

- **`ApexLog` is Tooling API-only**, exactly like `MetadataComponentDependency`
  in Phase 2 - there is no plain-SOQL path for it from Apex's own database
  layer (unlike `ApexClass.Body`/`ApexTrigger.Body` in Phase 1). Listing logs
  requires a Tooling API query (`/services/data/v{ver}/tooling/query`)
  against `ApexLog` (`Id`, `Operation`, `Status`, `LogUserId`, `LogLength`,
  `StartTime`, `DurationMilliseconds`); fetching one log's actual content
  requires a second, separate call to the REST sub-resource
  `/services/data/v{ver}/tooling/sobjects/ApexLog/{id}/Body`, which returns
  the raw log text directly (not JSON). `ApexLogController` exposes both as
  two routes under one Apex REST proxy (`/apex-log-reader/logs` and
  `/apex-log-reader/logs/{id}/body`), following `ApexSourceBrowserController`'s
  precedent of one controller with several `resourcePath`-branched routes
  rather than one class per route.
- **Same Remote Site Setting exemption as Phase 2**: both of
  `ApexLogController`'s callouts build their endpoint from
  `Url.getOrgDomainUrl()`, so no `RemoteSiteSetting` metadata component is
  needed here either - see section 9's writeup of this decision, which
  applies unchanged.
- **Debug log line format**: each line is
  `TIMESTAMP (NANOSECONDS)|EVENT_TYPE|...pipe-delimited fields...`, per
  Salesforce's own Apex Debugging documentation. `parseApexLog.ts` models
  the subset of event types this overlay needs - `SOQL_EXECUTE_BEGIN`/`_END`,
  `DML_BEGIN`/`_END`, `EXCEPTION_THROWN`, `CODE_UNIT_STARTED`/`_FINISHED`,
  `METHOD_ENTRY`/`_EXIT` - and silently skips everything else
  (`USER_DEBUG`, `STATEMENT_EXECUTE`, `LIMIT_USAGE_FOR_NS`,
  `HEAP_ALLOCATE`, etc.) rather than treating an unrecognized line as a
  parse error; a log is never "invalid," it just may not carry the events
  this layer cares about. `SOQL_EXECUTE_END`/`DML_END` carry no duration
  field of their own, so elapsed time comes from the nanosecond timestamp
  delta between each statement's `_BEGIN` and `_END` line, paired up
  FIFO-by-line-number (Apex executes statements sequentially within one
  thread, so this pairing is reliable).

### Scope decision: reading existing logs only, no trace-flag provisioning

`ApexLogController` only **reads** `ApexLog` records that already exist in
the org (via `LogUserId = UserInfo.getUserId()`, or `?scope=all` for every
user's logs) - it does not create or manage `TraceFlag`/`DebugLevel`
records to provision a *new* capture. Provisioning would mean: finding or
creating a `DebugLevel`, creating a `TraceFlag` row referencing it with a
`TracedEntityId`, `StartDate`, and an `ExpirationDate` that **must** be
less than 24 hours after `StartDate` (a hard platform constraint), then
polling for the resulting `ApexLog` to actually appear after the traced
transaction runs - meaningfully more surface area (more Tooling-API writes,
more failure modes, a time-bounded capture window to manage) for a feature
whose acceptance bar is demonstrating the overlay concept, not building a
trace-capture console. Reading logs an admin already has (from Apex Replay
Debugger usage, an existing personal trace flag, or any other normal
debugging activity) is sufficient to exercise every acceptance criterion:
loop iteration counts, SOQL/DML row counts and elapsed time, and one
stitched async boundary. If a future phase needs guaranteed on-demand
capture (e.g. "trace this exact click, right now"), provisioning is the
natural next step and `ApexLogController`'s callout helper
(`toolingQuery`/`fetchLogBody`) is structured so it can be reused for the
`TraceFlag`/`DebugLevel` writes a provisioning flow would need.

### How async-boundary stitching works

The design doc (section 4) calls stitching correlated transactions across
async boundaries "the highest-value feature in this layer" - a real gap in
Salesforce's native log tooling, which shows a trigger's transaction and a
Queueable's subsequent transaction as two separate, disconnected logs even
when one directly caused the other.

`applyRuntimeOverlay.ts`'s `applyAsyncStitching` step finds this boundary
by comparing the graph's root `process` node's name against every
`CODE_UNIT_STARTED` event's `typeRef` field in the parsed log (normalized
via `simpleNameFromTypeRef`, which strips the `__sfdc_trigger/` prefix,
namespace/outer-class qualification, and inner-class `$` suffix down to a
bare simple name). The **first** `CODE_UNIT_STARTED` whose normalized name
differs from the root component's name is treated as the async
continuation - deliberately a single-hop heuristic, not an exhaustive
multi-hop async-chain resolver, matching the acceptance bar of "at least
one stitched async sequence," not full coverage of arbitrarily deep async
chains.

Once found, the continuation is wired into the graph in two steps:

1. **Reuse before synthesis.** If Phase 2's `mergeDependencyGraph` already
   added an `externalCall` node for that component (because
   `MetadataComponentDependency` reported a static dependency edge to it),
   the overlay connects to that *same* node rather than creating a
   duplicate - the diagram ends up with one node that is both "statically
   depended on" and "actually ran, per this log," rather than two
   look-alike boxes. Only if no such node exists does the overlay
   synthesize a new `externalCall` node (id `runtime-continuation-{name}`).
2. **Connect it.** An `invokes` edge is added from the async-dispatch call
   site already in the graph (an `externalCall`/async-marker node whose
   label matches `enqueueJob(...)`, `@future`, `publish(...)`, or
   `implements Queueable/Batchable/Schedulable` - all produced by Phase 1's
   `ApexGraphVisitor`) to the continuation node, labeled "continues (from
   log)". If no such dispatch node exists in the graph, the edge falls
   back to originating from the root `process` node, so the continuation
   is never left floating with no inbound edge.

The continuation node also gets a `note` annotation
(`{ asyncContinuation: true, codeUnit: <name> }`) so the UI can
distinguish "the log actually continued here" from a purely static
dependency guess, though the current UI doesn't yet render that
distinction visually - a natural follow-up for a future pass.
