# Apex Visualizer

### See what your automation actually does — and what it actually did.

---

## The problem

Every Salesforce org accumulates Apex. Triggers, handler classes, batch jobs, Queueables — built by different teams, over different years, with different conventions, and often with the person who wrote it long gone.

Admins and architects are expected to govern this code, onboard new team members onto it, and diagnose incidents in it — without necessarily being able to read 400 lines of nested Apex fluently under pressure. Today's options are:

- **Open the raw source and read it.** Works, but doesn't scale past a handful of methods, and tells you nothing about what actually happened in production.
- **Run a static analyzer.** Catches some issues, but reports them in a list disconnected from the code's actual shape — you still have to go find the line it's talking about.
- **Pull a debug log.** Gives you ground truth, but it's a wall of pipe-delimited text that takes real Apex fluency to parse by eye.

None of these give a non-developer admin a mental model of the automation they're responsible for.

## What Apex Visualizer does

**It turns Apex into a diagram — and then shows you what the diagram actually did.**

Paste a class, upload a file, or just browse everything already deployed in the org. Apex Visualizer renders it as an interactive flowchart: branches, loops, SOQL and DML operations, async dispatch — each one a distinct, color-coded node. No code-reading required to see the shape of the logic.

### Governor-limit risk, visible where it happens

SOQL inside a loop. DML inside a loop. These are the #1 cause of governor-limit failures in production Salesforce orgs — and they're usually invisible until they blow up. Apex Visualizer flags them with a badge **directly on the offending node**, in the diagram itself. Not a side-panel report you have to cross-reference back to the code. You see the loop, and you see the red flag sitting right on top of the statement inside it, on the same screen.

### Click through the whole automation, not just one class

Real automation is never one class. A trigger calls a handler. A handler enqueues a Queueable. A Queueable publishes a Platform Event. Apex Visualizer follows those relationships — click any cross-component reference and jump straight into that class's own diagram. When the class you're looking at is a trigger, its handler is called out visually as *the handler*, not just another line pointing somewhere else.

### Variables, in scope, with receipts

Click any node and see exactly what's declared there — every field, parameter, and local variable, its type, where it's declared, and every line where it's subsequently read or written. An admin can finally answer "what is this variable, and where does it get used?" without grepping through the class by hand.

### Replay production, overlaid on the diagram

This is where it stops being a static diagram and starts being a debugging tool. Overlay a captured debug log onto the diagram and watch it come alive with what actually happened:

- That loop you're looking at? It ran **214 times** last Tuesday.
- That SOQL query? **3 rows, 42ms.**
- An exception was thrown — and it's flagged on the exact node where it happened.

And the hardest problem in Salesforce log tooling, solved: when a trigger hands off to an async job, Salesforce's own tools show you two disconnected transaction logs with no obvious link between them. Apex Visualizer **stitches the async handoff into one connected view** — you see the trigger, the Queueable it enqueued, and the fact that they're the same story, in one diagram.

## Why this, why now

Apex Visualizer is a native **Salesforce UI Bundle** — it's not a side tool you have to stand up infrastructure for. It deploys directly into the org as a first-class app, runs in the viewing admin's own session, and respects every field-level security and sharing rule that already applies to them. No Connected App. No OAuth screen. No separate login. Click it from the App Launcher like anything else — and because it's just metadata, the same bundle deploys into a brand-new org in minutes, which means it's as easy to demo in a prospect's sandbox as it is to run in production.

## Who it's for

- **Admins and architects** doing governance reviews, who need to understand automation they didn't write.
- **Onboarding engineers**, new to a codebase, who want the shape of the logic before they read every line.
- **Incident responders**, who need to go from "something broke" to "here's the exact loop that blew the limit" in minutes, not hours of log archaeology.

## The elevator pitch

> *"You already know what a flowchart looks like. Now imagine your Apex trigger as one — with a red badge on the loop that's about to blow your governor limits, a link straight through to the class it calls, and a replay of last Tuesday's actual production run laid right on top. That's Apex Visualizer."*
