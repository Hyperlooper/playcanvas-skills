---
name: playcanvas-engine-dev
description: PlayCanvas engine extension. Use when adding components, asset parsers, materials, shaders or render passes, patching or contributing to the engine, running a custom engine build, or upgrading its version.
---

# Extending the PlayCanvas engine

Extend the installed `playcanvas` package from outside. A fork has to be merged with every release, so agree on it with the user first.

## Choose the smallest extension

| Need | Use |
|---|---|
| Behavior on an entity | A `Script`. The Editor can save and show it |
| A visual change to the standard material | Shader chunk overrides |
| A new surface | `ShaderMaterial`, with GLSL and WGSL |
| A full-screen effect | `CameraFrameEffect`, driven by a script |
| Drawing at a set moment | `prerender`, `postrender` and `framerender` events on the app |
| A new file format for an existing asset type | A parser: `app.loader.getHandler(type).addParser(parser)` |
| A new asset type | A `ResourceHandler`, passed in `AppOptions.resourceHandlers` |
| Thousands of objects updated together, in a code-only app | A `ComponentSystem` |
| A bug, or a missing hook | An upstream pull request, with a workaround in our code until it ships |

Properties and methods starting with `_` can change in any release. When one is unavoidable, keep it in a single adapter with a test that fails when it disappears.

## Component systems

The Editor cannot save or show an unknown component, so a custom system suits code-only apps. Extend `Component` and `ComponentSystem`, set `id` and `ComponentType`, and pass the class in `AppOptions.componentSystems`. Its position in that list sets its update order.

- Copy your fields in `initializeComponentData(component, data)`, then call `super`, which enables the component.
- Override `cloneComponent(entity, clone)`. The default copies none of your fields, so clones and templates lose them without a warning.
- Subscribe to `app.systems.on('update', ...)` in the constructor, and unsubscribe in `destroy`. Update all components in one loop.
- Release resources on the system's `'beforeremove'` event.

## Parsers

A parser has `canParse(context)`, `load(url, callback, asset)` and optionally `open(url, data, asset)`. Use `this.handler.fetch(...)` to load, which keeps retry settings. The newest parser that matches wins, so match narrowly. Register before loading starts. Parsers run in the game only and do not change the Editor's import.

## Shaders

- Support WebGL2 and WebGPU. Write GLSL and WGSL together, and test both.
- Chunk names and contents change between versions. Read them from the installed package, and test that the shader compiles in a browser. Headless tests do not compile shaders.

## Engine source changes

Work in a separate clone of `playcanvas/engine` and follow its `AGENTS.md`. The rules most often missed:

- Imports go one way: `core` ← `platform` ← `scene` ← `framework`.
- Modules have no side effects at the top level, or tree shaking breaks.
- `Debug.*` calls and `#if _DEBUG` blocks are removed from release builds. Never put needed work in them.
- Code that runs every frame allocates nothing.
- A new `GraphicsDevice` method needs WebGL, WebGPU and `NullGraphicsDevice` versions.
- A public API is deprecated with a working fallback before it is removed. Types come from JSDoc.

Check with `npm run lint`, `npm test`, `npm run build` and `npm run test:types`.

To try a local build in a launched game, run `npm run build` and `npm run serve` in the engine, then add `?use_local_engine=http://localhost:51000/playcanvas.mjs` to the launch URL. Use `.js` when the project has only classic scripts. To try a published version, use `?version=2.24.4`.

## Headless tests

The engine runs in Node with `NullGraphicsDevice`, which is enough for scripts, components, hierarchy and lifecycle. `scripts/check-engine.mjs` in the `playcanvas-scripts` skill shows the setup, including the system events that stand in for `app.start()`. Compare engine objects with `===`. A failing deep comparison tries to print the whole scene and hangs.

## Upgrade the engine

1. Read the release notes between the two versions, and `developer.playcanvas.com/user-manual/engine/migrations/`.
2. Run `check-engine.mjs`. Resolve every failed line in the skills and in our code.
3. Run the project's tests and build, and compare screenshots where shaders are involved.
4. Check a release build, not only debug.
