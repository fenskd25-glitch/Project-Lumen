# Architecture

An event creates an opportunity to act. It does not create permission to execute work or a requirement to speak.

The intended host composition is:

```text
native event or schedule
    -> source verification and explicit task scope
    -> existing AgentLoop and ToolRuntime
    -> verified result and artifact
    -> lifecycle update and eligible episode
    -> optional expression intent
    -> attention admission
    -> desktop presentation
```

Session identity, source provenance, task authorization, model selection, and renderer delivery are distinct contracts. Reuse the host's existing services rather than creating another scheduler, agent, or memory database.

Memory content and runtime state belong outside the source distribution. Episode code links evidence to an outcome; it must not turn an unsupported model statement into a completed task.

Observability code records metadata and actual usage. A completed model span alone does not establish that a desktop message was visible. Presentation requires its own delivery evidence.
