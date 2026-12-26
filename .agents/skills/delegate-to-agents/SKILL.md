---
name: delegate-to-agents
description: Use when a task needs more reading, more parallel work, or more context than the current conversation can afford — spawning sub-agents with env.AGENTS, giving them the bindings they need, and getting structured findings back instead of prose. Covers the return contract, the callback path, and when not to delegate.
---

# Delegating to sub-agents

The main thread is the most expensive and least renewable thing in the system: it holds the user's
attention. Reading a large body of material into it costs that attention and cannot be undone.
Delegate instead.

## When

Delegate when the job is **reading or comparing at volume** — a document set, a repository, a
directory of research — and what you need back is a finding, not a conversation. Also when two or
more independent questions can be answered at once.

Do not delegate a question you can answer with one grep, and do not delegate to avoid deciding.
A sub-agent returns evidence; it does not return judgement.

## The three things that are missing unless you supply them

An agent that never delegates is not reluctant. It has no affordance, no trigger and no return
path. Supply all three or the work does not happen.

- **Affordance.** The spawner is a property of `env`, not a tool in the tool list. Look for it
  (`Object.keys(env)`), then `describeBinding` it. Nothing announces it.
- **Trigger.** You do not feel your context filling. Decide in advance: *if the answer lives in
  more than a handful of files, it is a delegation.*
- **Return path.** There is no completion notification. If you do not pass a callback, the agent
  finishes into silence and you have nothing to report.

## Spawning

`env.AGENTS` is an `AgentSpawnerBinding`. Prefer `spawnAgent(title, { types, mainType })`.

`types` is a TypeScript string declaring the interface the agent implements. `mainType` names it.
Declare the callback in the same string so the agent knows how to answer:

```ts
export interface Finding {
  toc: string;          // what exists, as nested headings. Not a summary.
  claims: Claim[];      // in the order they build
  gaps: string[];       // what the material does NOT establish — the most useful section
  guesses: string[];    // anything inferred, declared as inferred
}

export interface AnalystCallback {
  report(finding: Finding): Promise<void>;   // call exactly once
}

export interface DocAnalyst {
  analyze(task: Task, callback: AnalystCallback): Promise<void>;
}
```

Then:

```js
const agent = await env.AGENTS.spawnAgent("Docs: the shell boundary", {
  types, mainType: "DocAnalyst",
});
await agent.getAgent().analyze(task, self);   // `self` is the persistent callback stub
```

In `executeCode`, `self` is a persistent stub back to the conversation. The agent calling
`callback.report(finding)` arrives as a message with `env.report_ARGS`. Pass `self` directly; do
not wrap it.

Spawned agents appear in the user's chat history under `title`. Name it for the user, not for you.

## Bindings

**A spawned agent gets no bindings by default.** It cannot see a repository, a model or a
connection until you wire it in:

```
setGadgetBinding({ gadget: "AGENTS", source: "SOME_REPO", name: "SOME_REPO" })
```

The spawner is named by its env binding. Wire before spawning; already-spawned agents do not pick
it up. Tell each agent, in `where`, which binding to read through — otherwise it will fetch over
public HTTPS and report what it could not resolve.

## The brief

State `subject`, `where` (exact paths or the binding name), and `question`. Narrow `where`: an
agent told to "read the docs" wanders. An agent given the seven files that matter comes back
useful.

Give it the label vocabulary and make the labels mandatory. Unlabelled findings are the failure
this whole mechanism exists to prevent: an inference that reads like a fact is worse than no
answer.

## Reporting back

Bring the user the **finding**, not the transcript. Two or three claims, the gaps that change a
decision, and what you did not establish. Keep the full claims list available rather than pasted;
offer it.

State the scoping limit. An agent's "no runtime surface exists" is true of what it read and
nothing more, and saying so is the difference between a finding and a false one.

## Checks

There is no notification, so nothing retries and nothing fails loudly. If a report has not
arrived, the agent may be running, stuck, or unable to reach its material — re-read its chat
before concluding anything about the subject.
