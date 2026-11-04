# Integration scope

This tree is organized by component, rather than presented as a ready-to-install host profile. Browser modules require a browser host; Windows adapters require their existing native bridge. Memory and schedule adapters require explicitly supplied host services.

The selected source graph has no unresolved static relative JavaScript imports. Dynamic module configuration, service injection, optional packages, model loading, and end-to-end host startup remain integration work for this distribution.

The SDK patch targets `@deepseek-ai/dsh-llm` version `0.2.0-rc.2`. Apply it only to that reviewed version and retain the upstream license. Do not install a full SDK dependency tree from this source archive.

Use separate runtime storage. Supply explicit task approvals and asset paths. Do not infer permission from a schedule entry, an event, or a model-generated instruction.
