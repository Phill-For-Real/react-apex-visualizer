# Apex Visualizer (UI Bundle)

The React single-page app that renders Apex classes and triggers as interactive flowcharts. Built with React, Vite, TypeScript, React Flow, and Tailwind/shadcn.

For project-level details (metadata, deploy), see the [project README](../../../../../README.md).

## Prerequisites

Node.js 22 or later and the Salesforce CLI. Authenticate your own org before running the Salesforce dev server.

```bash
npm ci
```

## Run (development)

```bash
npm run dev
```

Starts the Vite dev server (default: http://localhost:5173).

## Build

```bash
npm run build
```

Writes the production bundle to `dist/` inside the UI Bundle folder.

## Test

```bash
npm test
```

Runs the unit test suite (Vitest).

## Local GraphQL schema

`npm run graphql:schema` writes `schema.graphql` at the project root. It can contain
private org metadata and is ignored by Git. Production builds use the committed,
portable Account operation types and never regenerate them automatically.
Run `npm run graphql:codegen` explicitly when updating an operation, then retain
only the standard fields and helper types the app uses before committing.
