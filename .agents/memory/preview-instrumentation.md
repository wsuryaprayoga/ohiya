---
name: Preview JSX instrumentation
description: Generic JSX type parameters can break the preview instrumentation despite passing TypeScript.
---

Avoid explicit generic type parameters on JSX elements in the instrumented Vite preview. Let props infer the type or use a typed callback instead.

**Why:** Preview instrumentation inserted metadata attributes before a JSX type argument, producing invalid JSX even though the original source passed TypeScript.

**How to apply:** When typecheck passes but the browser reports a parser error around inserted metadata and a generic component, remove the explicit JSX type argument and verify the transformed module through the shared proxy. Do not disable preview tooling.
