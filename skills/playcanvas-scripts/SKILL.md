---
name: playcanvas-scripts
description: PlayCanvas Script classes. Use when writing, reviewing or debugging a script, its attributes, lifecycle order, events, base classes or hot reload, or when upgrading the engine version.
---

# PlayCanvas scripts

Write ESM scripts: a `.mjs` file exporting a class that extends `Script`. `pc.createScript`, `ScriptType` and `attributes.add` are the older system. Keep them only in a project that already uses them.

```javascript
import { Entity, Script, Vec3 } from 'playcanvas';

/** Moves toward a target and reports arrival. */
export class Follower extends Script {
    static scriptName = 'follower';

    /**
     * Speed in meters per second.
     *
     * @attribute
     * @range [0, 20]
     */
    speed = 2;

    /**
     * @attribute
     * @type {Entity}
     */
    target;

    _step = new Vec3();

    initialize() {
        if (!this.target) {
            console.error(`follower on "${this.entity.name}" needs a target`);
            this.enabled = false;
            return;
        }
        const handles = [this.app.on('level:reset', this.reset, this)];
        this.once('destroy', () => handles.forEach(handle => handle.off()));
    }

    reset() { /* ... */ }

    update(dt) {
        this._step.sub2(this.target.getPosition(), this.entity.getPosition());
        const distance = this._step.length();
        if (distance < 0.01) return;
        this.entity.translate(this._step.mulScalar(Math.min(1, this.speed * dt / distance)));
    }
}
```

## Lifecycle

| Stage | Use it for |
|---|---|
| Field initializers | Defaults and scratch objects. Attributes are not set yet |
| `initialize` | Check requirements, find children, subscribe. Runs once, on the first enable |
| `postInitialize` | Anything that needs another script to have initialized |
| `update(dt)` | Input, decisions, movement |
| `postUpdate(dt)` | Reacting to final positions, such as a follow camera |
| `'destroy'` event | Cleanup |

Order within a frame: physics, then every `update`, then animation, then every `postUpdate`, then the app's `'update'` event, then rendering. Physics runs before scripts because `Application` lists its system first. An `AppBase` runs systems in the order you list them.

These behaviors surprise people. Each is asserted by `scripts/check-engine.mjs`.

- **`create()` runs `initialize` and `postInitialize` before it returns** when the entity is already in the scene. Pass inputs through `attributes` or `properties`, or create the script before adding the entity.
- **A subtree added together** runs every `initialize` before any `postInitialize`. Build a group fully, then add it.
- **An `'enable'` handler added in `initialize` misses the first enable.** Call the start function yourself as well.
- **`'disable'` fires before `'destroy'`.** Work that starts on enable and stops on disable needs no separate destroy step.
- **A method named `destroy()` is never called.** Use `this.once('destroy', ...)`.
- **Disabled scripts still receive events** from the app and other objects.
- **`update` still runs when `app.timeScale` is 0**, with `dt` 0.
- **An exception behaves differently per build.** The debug build disables that script and continues. The release build has no such guard, so every script after it stops, every frame. Treat any script error in debug as a release blocker, and test the release build.

Work that should run only while enabled:

```javascript
initialize() {
    const start = () => window.addEventListener('keydown', this._onKey);
    const stop = () => window.removeEventListener('keydown', this._onKey);
    this.on('enable', start);
    this.on('disable', stop);
    start();
}
_onKey = event => { /* ... */ };
```

## Attributes

- `@attribute` needs an initial value or an `@type`. With neither, the Editor ignores it.
- Import the types you name, such as `Entity`, `Asset`, `Vec3` and `Color`.
- Prefer an entity or asset attribute to a search by name. It survives renames.
- Group related values with an `@interface` class. `@type {Stats[]}` makes a list of them.
- Give enums readable string values (`@enum {string}`). Saved scenes then stay readable.
- To react to a change, declare the attribute as a getter and setter. ESM scripts fire no `attr` events.
- `scriptName` and attribute names are keys in saved scenes and templates. Renaming one drops the saved values, so migrate the data in the same change.
- The Editor reads attributes by parsing source. Do not minify a script that people configure in the Editor.
- In code-only projects nothing parses the comments. Pass values through `properties`, or register a schema with `app.scripts.addSchema`.

## Base scripts

Check `playcanvas-game-architecture` first for whether a base is right.

- Set `static scriptName = null` on the base and a real name on each subclass. Newer engines then skip the base. Engine 2.24.4 lists it under its class name, which is harmless.
- Attributes on the base appear on subclasses in the Editor, even from another file. Older forum answers say otherwise, but they describe the classic system.
- Let the base own `initialize`, and have it call named steps the subclass provides. Subclasses then have no `super` call to forget.

## Modules

- Declare dependencies with `import`. ESM scripts have no load order to rely on.
- Export every script class the Editor should offer. One file can hold several.
- A big optional feature can load on demand: turn off Preload on its asset and use `import()`.

## Hot reload

Implement `swap(old)` to update a running launch without a reload. `initialize` does not run again. Attributes return to their saved values, so copy runtime state from `old`, detach its listeners and attach new ones. Add it only to scripts you are iterating on.

## Check your work

- Create, disable, enable, destroy and recreate the entity. Listener counts and visible state match a fresh start.
- The per-frame path creates no vectors, arrays, closures or strings.
- After an engine upgrade run `scripts/check-engine.mjs` from this skill's folder with Node. Its argument is the folder that holds the project's `node_modules`. Without one it tries the current folder, then `editor/` inside it. It takes a few seconds. If a line fails, the engine changed: update these skills and any code that relied on it.
