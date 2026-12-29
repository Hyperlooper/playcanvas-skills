---
name: playcanvas-editor-dev
description: PlayCanvas Editor development. Use when automating or extending the Editor with user scripts, plugins, tools, panels or AI commands, changing a checkout or fork of playcanvas/editor, or using the Editor API, history, observers or PCUI.
---

# Extending the PlayCanvas Editor

This skill covers how the Editor works and where a change belongs. In a checkout of `playcanvas/editor`, read its `AGENTS.md` first.

## Choose the smallest place

1. **The official MCP server**, `@playcanvas/editor-mcp-server`: an AI client works on the open project. Check its tools before building one.
2. **The Editor API** from the browser console, for a one-off batch change.
3. **A user script or browser extension**, for a tool or button on the hosted Editor. No fork is needed.
4. **A module in a fork**, when you need a hook, a build step or a change to existing behavior.

The Editor API (`editor.api.globals`) is in beta. Most other `editor.call(...)` methods are private and can change in any release. Keep both behind one adapter file, so an Editor update breaks one place.

In a fork, add a small general hook to the Editor and keep the feature in its own files. Mark edits to upstream files with a comment, avoid reformatting them, and test each behavior you changed. Upstream merges then stay cheap.

## Two copies of the scene

- **Observers are the document.** `editor.api.globals.entities` and `assets` hold what is saved, synced and undone. Change these.
- **The viewport has engine objects built from the document.** Bindings copy document changes into them. A change made directly to an engine object is not saved, and the next sync can overwrite it. Use them for reading and for temporary drawing.

Game scripts never run in the viewport. To preview what one would draw, add temporary meshes to the engine entity from your tool. Follow the document's changes, and remove the meshes on disposal.

Use the Editor's own copy of the engine and PCUI (`window.pc`, `window.pcui`, or the same bundle in a fork). Objects from a second copy fail `instanceof` checks.

## Undo

- `entity.set(path, value)` and the API's create, delete and reparent calls each record one undo step.
- One user action is one undo step. For several edits, turn off recording on each item, make the edits, restore the previous setting, then add one entry:

```typescript
const api = editor.api.globals;
const changes = entities.map(entity => ({ entity, before: entity.get(path), after: next(entity) }));
const apply = (key: 'before' | 'after') => {
    for (const change of changes) {
        const latest = change.entity.latest();  // undo of a delete makes a new object
        if (!latest) continue;
        const recording = latest.history.enabled;
        latest.history.enabled = false;
        latest.set(path, change[key]);
        latest.history.enabled = recording;
    }
};
api.history.addAndExecute({ name: 'scale parts', redo: () => apply('after'), undo: () => apply('before') });
```

Pass `{ history: false }` to API calls made inside `undo` or `redo`.

- Applying template overrides cannot be undone, and uploading an asset records no undo step. Tell the user before doing either.
- Check `editor.call('permissions:write')` before a change and return an error that explains it.

## Caller

Editor modules talk through named methods and events on the `editor` global.

| Call | Behavior |
|---|---|
| `editor.method(name, fn)` | Registers. Throws if the name is taken |
| `editor.call(name, ...args)` | Returns `null` if the method is missing **or throws**. The error is only logged |
| `editor.invoke(name, ...args)` | The same, but errors reach you. Use it when failure matters |
| `editor.on` / `once` / `emit` | Events. Remove with `handle.unbind()`. Engine handles use `off()` |

Start modules with `editor.once('load', ...)`. Entities and assets arrive later, so wait for `scene:load` or `assets:load`. The viewport app is `null` without WebGL. Names follow `area:thing:action`. Search `editor.method('` before adding one.

## Tools and AI commands

- Write each operation as one function with checked arguments, and call it from both the button and the AI command.
- Return structured results, and errors that say how to fix the problem.
- Give every tool one dispose function that removes its elements, listeners, methods and temporary meshes.

## A new component type

Prefer a script. It works in every project, saves its attributes, and needs no Editor change. A component needs a fork with all of these:

- An engine with the component system, in both the viewport and the launched game.
- `src/json/editor-schema.json`, for its fields and defaults.
- `src/editor/inspector/components/<name>.ts`, registered in `src/editor/inspector/entity.ts`.
- `src/editor/attributes/reference/components/components.ts`, `src/editor/entities/entities-components-menu.ts` and an icon in `sass/`.
- A gizmo in `src/editor/viewport/gizmo/`, if it has a shape.

Find the current list by searching for a recent one: `grep -rlE "['\".]joint['\".]" src sass`. The hosted backend is outside your control, so test there before relying on new fields.

## Run and test a fork

| To | Run |
|---|---|
| Work on a local project | `npm run dev`, then open `http://localhost:3487/editor/scene/1` |
| Use your frontend on a hosted project | Add `?use_local_frontend` to the scene's URL. Use a disposable project |
| Test logic | `npm test`, `npm run typecheck`, `npm run lint` |
| Test end to end without an account | `PC_BACKEND=offline npm run test:e2e -- <spec>` |

A tool is done when its change undoes in one step, a user without write access gets a clear error, and disposing it leaves nothing behind.
