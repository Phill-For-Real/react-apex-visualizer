# Apex Visualizer

A Salesforce admin tool that turns Apex classes and triggers into interactive flowcharts — built for admins and architects who can read automation logic but don't write code fluently, not just developers.

Paste, upload, or browse any Apex class or trigger already deployed in your org and see it rendered as a diagram: branches, loops, SOQL/DML operations, and async dispatch (`@future`, Queueable, Batchable, Schedulable, Platform Events) all shown as distinct node types. Governor-limit smells — a SOQL or DML statement sitting inside a loop — are flagged with a visible badge directly on the diagram, not buried in a separate lint report.

Click any node to see its full source text plus every variable in scope at that point — name, type, declaration line, and every line where it's read or written. A node-kind color legend and a "find node by name" search bar (which pans and highlights matches) help orient a large diagram, and loop/try-catch groups can be collapsed to hide their contents when you just need the shape of the flow.

Beyond a single class, the explorer follows cross-component dependencies — which classes/triggers call or are called by the one you're viewing — with click-through navigation into any of them. When the component you're viewing is a trigger, its handler class is visually called out as "the handler" rather than looking like just another cross-class reference. On top of that static diagram, a captured debug log can be overlaid to show real execution data — actual loop iteration counts, actual SOQL/DML row counts and elapsed time, and exceptions — including stitching an async handoff (e.g. a trigger enqueueing a Queueable) into one connected view.

It runs as a **Salesforce UI Bundle**: a native React single-page app deployed as a `CustomApplication`, authenticated with the viewing admin's own session — no Connected App, no OAuth flow, no separate login screen. Click into it from the App Launcher like any other app.

## How it works

Three decoupled layers:

1. **Parsing** — Apex source is parsed client-side (via [`@apexdevtools/apex-parser`](https://github.com/apex-dev-tools/apex-parser), no server round-trip) into a generic graph of nodes (process, step, decision, loop, try/catch, data operation, external call) and edges. Field, local variable, and parameter declarations are extracted alongside the control flow and attached to their owning node, along with a best-effort scan of where each one is subsequently referenced.
2. **Runtime overlay** — a captured `ApexLog` is parsed and merged onto that same graph, attaching actual row counts, elapsed time, and iteration counts as annotations.
3. **Visualization** — a [React Flow](https://reactflow.dev/) canvas with [elkjs](https://github.com/kieler/elkjs) automatic layered layout renders the graph; this layer only ever consumes the generic node/edge schema, with no Apex-specific logic of its own. A click-for-detail dialog, node-kind legend, name search, and collapsible groups sit on top of the canvas as presentation-only additions — none of them change the underlying graph.

Reaching Tooling API-only data (cross-component dependencies, debug logs) from a client-side UI Bundle means routing those calls through small Apex REST proxy classes (see `force-app/main/default/classes/`) that make a same-org HTTP callout authenticated with the viewing admin's own session — no Remote Site Setting needed, since the callout endpoint is built from `Url.getOrgDomainUrl()`.

See [docs/design.md](docs/design.md) for the full architecture writeup, including why each data source needed its own access pattern.

## Project layout

```
force-app/main/default/
├── applications/            # Apex_Visualizer CustomApplication
├── classes/                 # Apex REST proxies for Tooling API-only data
├── permissionsets/          # Apex_Visualizer_Access — grants access to the app and its Apex classes
└── uiBundles/
    └── visualbuilder/       # React UI Bundle (source, config, tests)
```

## Getting started

Use Node.js 22 or later, npm, and the [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli). Authenticate your own org before starting the dev server:

```bash
sf org login web --alias myorg
sf config set target-org myorg
```

Install project dependencies and start the local dev server:

```bash
npm install
npm run sf-project-setup
```

This installs the UI Bundle dependencies, builds the app, and opens the dev server at http://localhost:5173. For manual build and test instructions, see the [UI Bundle README](force-app/main/default/uiBundles/visualbuilder/README.md).

## Deploy

### Deploy everything

```bash
cd force-app/main/default/uiBundles/visualbuilder && npm install && npm run build && cd -
sf project deploy start --source-dir force-app --target-org <alias>
```

### Deploy the UI Bundle only

```bash
cd force-app/main/default/uiBundles/visualbuilder && npm install && npm run build && cd -
sf project deploy start --source-dir force-app/main/default/uiBundles --target-org <alias>
```

Replace `<alias>` with your target org alias. After deploying, assign the `Apex_Visualizer_Access` permission set to any user who should see the app:

```bash
sf org assign permset --name Apex_Visualizer_Access --target-org <alias>
```

## Setup scripts

Two npm scripts at the project root streamline getting started and deployment.

**`npm run sf-project-setup`** — installs the UI Bundle dependencies, builds the app, and starts the dev server (see [Getting started](#getting-started)).

**`npm run setup`** — runs the full deployment setup in one command: org login (if needed), UI Bundle build, deploy, assign permission sets, and optionally start the dev server. GraphQL introspection and codegen require an explicit `--with-graphql` opt-in:

```bash
npm run setup -- --target-org <alias>
```

Running without flags presents an interactive step picker. Pass `--yes` to skip it and run all steps immediately:

```bash
npm run setup -- --target-org <alias> --yes
```

Common options:

| Option                    | Description                                    |
| ------------------------- | ----------------------------------------------- |
| `--skip-login`            | Skip browser login (org already authenticated) |
| `--skip-deploy`           | Do not deploy metadata                         |
| `--with-graphql`          | Opt in to local GraphQL schema fetch and codegen |
| `--skip-ui-bundle-build`  | Skip `npm install` and UI Bundle build         |
| `--skip-dev`              | Do not start the dev server at the end         |
| `--ui-bundle-name <name>` | UI Bundle folder name when multiple exist      |
| `-y, --yes`               | Skip interactive step picker; run all steps    |

For all options: `npm run setup -- --help`.

## Configure your Salesforce DX project

The `sfdx-project.json` file contains useful configuration information for your project. See [Salesforce DX Project Configuration](https://developer.salesforce.com/docs/atlas.en-us.sfdx_dev.meta/sfdx_dev/sfdx_dev_ws_config.htm) in the _Salesforce DX Developer Guide_ for details about this file.

## Read all about it

- [docs/design.md](docs/design.md) — architecture and design decisions for this project
- [MARKETING.md](MARKETING.md) — feature pitch, written for presenting this project (e.g. at TDX)
- [Salesforce Extensions Documentation](https://developer.salesforce.com/tools/vscode/)
- [Salesforce CLI Setup Guide](https://developer.salesforce.com/docs/atlas.en-us.sfdx_setup.meta/sfdx_setup/sfdx_setup_intro.htm)
- [Salesforce DX Developer Guide](https://developer.salesforce.com/docs/atlas.en-us.sfdx_dev.meta/sfdx_dev/sfdx_dev_intro.htm)
- [Salesforce CLI Command Reference](https://developer.salesforce.com/docs/atlas.en-us.sfdx_cli_reference.meta/sfdx_cli_reference/cli_reference.htm)

## Security and contributions

Keep Salesforce authentication files, environment files, org-derived schemas,
customer exports, and real debug logs out of Git. See [SECURITY.md](SECURITY.md)
for local configuration and private vulnerability reporting, and
[CONTRIBUTING.md](CONTRIBUTING.md) for the checks to run before a pull request.
Use `scripts/org-setup.local.config.json` for personal permission-set assignment
settings; the committed `scripts/org-setup.config.json` is an example only.

## License

This project is available under the [MIT license](LICENSE). Dependencies retain
their own licenses. Salesforce names and character artwork remain the property
of their respective owners.
