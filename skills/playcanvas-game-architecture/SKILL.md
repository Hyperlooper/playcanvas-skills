---
name: playcanvas-game-architecture
description: PlayCanvas game structure. Use when starting a game or feature, deciding where code or state belongs, connecting systems, choosing between templates, scripts, modules and inheritance, or reviewing game code structure.
---

# PlayCanvas game architecture

PlayCanvas is built for **composition**. An entity is a thing in the world. A component is an engine ability. A script is one behavior you add to an entity. Build a new kind of object by combining these, and save the combination as a template.

Related skills: `playcanvas-scripts` for writing a script, `playcanvas-lifetimes` for spawning and cleanup.

## Choose the surface first

One surface owns the entities. Find out which from the entry point and imports, then stay on it.

| Surface | Fits | Entities are created by |
|---|---|---|
| Editor project | Levels and objects people arrange by hand | Scenes and templates |
| Engine in code | Small or generated scenes, embedded activities | Your setup code |
| `@playcanvas/react` | Scenes that are mostly a view of React state | JSX |

React for menus and text beside an engine canvas is still "engine in code". In that split React owns game state, and PlayCanvas owns the canvas, meshes and motion. React writes the target state. The engine reads it every frame and animates toward it.

## Where each thing goes

| It is | Put it in |
|---|---|
| Rules, scoring, progression, puzzle checks | A plain module with no `playcanvas` import, so it tests in Node |
| Behavior of one object | A script on that object's root entity |
| A value a designer changes | A script attribute |
| A set of tuning values or level data | A JSON asset or data module with a schema |
| An object used more than once | A template (Editor) or one factory function (code) |
| Code shared by scripts | An imported ES module |
| Coordination across one scene | A manager script on a named entity in that scene |

Scripts connect rules to the world: they read input, call the rules module, and show the result. When a script holds rules worth testing, move the rules out.

## Reuse: take the first that works

1. **Shipped code.** List `node_modules/playcanvas/scripts/esm`. It has camera controls, first and third person controllers, grid, sky, water and XR.
2. **The same script with different attributes.**
3. **A template**, nested or with overrides, for a repeated set of entities.
4. **Another small script on the same entity.** `Health` + `Patrol` + `DropsLoot` beats `Enemy` → `PatrollingEnemy` → `LootEnemy`.
5. **An imported function or class** for shared logic.
6. **A base script**, under the rule below.

## Inheritance

Use a base script only when every subclass follows the same fixed lifecycle and fills in named steps, as in `createEffect()` and `updateEffect()`. Keep it one level deep.

The engine's own scripts work this way. Of the 43 it ships, 32 extend `Script` directly and 11 extend one of two shared bases. The model to copy is `scripts/esm/camera-frame-effect.mjs` in the engine repository.

Prefer composition for "is a kind of" relationships, because the engine cannot see them: `entity.script.get(Base)` and `findScript(Base)` do not find subclasses. To ask "can this be damaged?", look for a `health` script or a tag.

## Connecting things

| Need | Use |
|---|---|
| Tell something you hold a reference to | Call its method |
| Announce something to whoever cares | An event |
| Follow a value that changes every frame | Read it in `update` or `postUpdate` |
| Refer to another entity | An entity attribute (Editor), or pass it in (code) |
| Find a group | A tag, looked up once in `initialize` |

- Calls go down: parents and managers call children. Events go up and sideways.
- Fire on the narrowest object that listeners can reach: the script or entity for local news, `this.app` for game-wide news.
- Name app events `area:event`, such as `level:complete`. List each with its arguments in one module, since event names have no type checking.
- Send a request with exactly one receiver as a method call. An unheard event fails silently.

## Managers and shared state

- Each piece of state has one owner. Others read it or ask the owner to change it.
- Put a manager in the scene as a script on an entity. It then starts, stops and gets destroyed with the scene. Reach it by an entity attribute, or by app events.
- Module-level variables outlive scenes and are shared by every app on the page. Keep them to constants and scratch vectors.
- `changeScene` destroys every child of `app.root`, managers included. To keep something across levels, load levels with `loadSceneHierarchy` beside a persistent scene and destroy the old level's root yourself. Otherwise hold the state in a plain module object that your bootstrap creates and passes in.
- One scene hierarchy can be loaded once at a time, because its entity IDs are fixed. Use a template for repeated copies.

## Object layout

Put scripts, `collision` and `rigidbody` on one named root at scale 1. Put the visual model below it, with its scale and rotation corrections. An entity holds one component of each type and one copy of each script, so a second collider goes on a child.

## Review a design against this list

Each "yes" needs a fix or a stated reason.

- Does a script do two jobs that could be switched on separately?
- Is the same state stored in two places?
- Does code search the scene by name every frame, or find by name something it could be given?
- Do two scripts call each other?
- Does anything depend on the order scripts load in, or on which entity initializes first?
- Would restarting the level twice leave something behind?
- Do the rules need a browser to test?
