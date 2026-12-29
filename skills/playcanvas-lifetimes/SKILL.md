---
name: playcanvas-lifetimes
description: PlayCanvas ownership, spawning and cleanup. Use when spawning, cloning or pooling objects, loading or unloading assets, changing scenes, mounting an app in a page or React, or fixing leaks and work that outlives its object.
---

# PlayCanvas lifetimes

Every resource has one **owner**, and the owner releases it. JavaScript frees memory, but it does not remove listeners, stop timers or free GPU data. For each thing you create, name its owner and the event that ends it.

| Created | Released by | Watch for |
|---|---|---|
| Entity | `entity.destroy()`, which takes its children and scripts | `removeChild()` only detaches. Scripts and lights keep running |
| Listener on another object | The subscriber, with the handle `on()` returns | Nothing removes it for you |
| Listener on yourself or your entity | Destruction, automatically for entities | |
| DOM listener or element | The script that added it | |
| Material, texture, mesh or render target made in code | The script that made it, with `destroy()` | Destroying an entity leaves its material |
| Asset | Whoever decided to load it | `unload()` has no user count |
| `setTimeout`, promise, tween | The script that started it | Runs through pause and after destroy |

## Tie work to the script

```javascript
initialize() {
    const life = new AbortController();
    const { signal } = life;
    const handles = [this.app.on('level:reset', this.reset, this)];
    window.addEventListener('blur', this._pause, { signal });
    this.once('destroy', () => {
        life.abort();
        handles.forEach(handle => handle.off());
        this._material?.destroy();
    });
    this._load(signal);
}
async _load(signal) {
    try {
        const data = await (await fetch(this.url, { signal })).json();
        if (signal.aborted) return;
        // safe to touch this.entity
    } catch (error) {
        if (!signal.aborted) console.error('Could not load', this.url, error);
    }
}
```

- Clean up on your **own** `'destroy'` event. An example in the PlayCanvas events guide cleans up on the other object's instead, which leaks when the listener dies first.
- After every `await` or callback, check that the script is still alive before touching the scene.
- Count game time with `dt` in `update`. It follows pause and `app.timeScale`. Timers do not.
- Pass the same function to `off()` that you gave `on()`, or keep the handle. A new arrow function or `bind()` never matches.

## Spawning

Templates are the prefabs. In code-only projects, a factory function that returns a detached entity does the same job.

```javascript
const enemy = this.enemyTemplate.resource.instantiate();
enemy.setPosition(point);
enemy.script.patrol.route = this.route;   // plain field: before adding, so initialize sees it
this.entity.addChild(enemy);              // initialize runs here
enemy.script.patrol.speed = 3;            // saved attribute: after adding
```

- **Saved attribute values are applied again when the copy first becomes enabled.** One you set before `addChild()` is overwritten without a warning. Set attributes after adding, and give the script a plain field or a `spawn(params)` method for anything `initialize` needs.
- Parent spawned objects under an entity owned by the spawner. Destroying that entity clears them all.
- `instantiate()` returns an entity and keeps no link to the asset. Template edits do not reach live copies.
- The template asset has to be loaded. One used only at edit time can have Preload off.

`clone()` follows the same rules, and copies less than people expect:

- Attributes return to their declared values. Changes made at runtime are not copied, and neither are values passed as `properties`.
- Scripts whose class was never registered are dropped. Call `app.scripts.add(MyScript)` first.
- Entity references inside the copied tree point at the copies. References outside it stay.
- Materials and meshes are shared. Clone a material before changing it for one object, and destroy that clone with its owner. For one value on one mesh, use `meshInstance.setParameter`.

## Pooling

Pool only objects created often enough to show up in a profile, such as projectiles. A pooled object is disabled and reused, so its scripts never initialize again.

- Give the script `spawn(params)` to set every field and `despawn()` to undo it. Call `spawn` explicitly. An `'enable'` handler misses the first use.
- Enable after `spawn`, disable in `despawn`. Reset velocity, timers, tweens and particle state.
- The pool's owner destroys every member when it dies, including idle ones.
- Test the second use of an object, since the first always looks right.

## Assets

- Load by group, such as a level. Unload the group after its entities are destroyed.
- `asset.unload()` destroys the resource at once, even if something is still drawing it. When levels share an asset, one owner has to count its users.
- Use `asset.ready(callback)`. It fires for loaded assets too. Handle `'error'` as well.
- `app.assets.remove(asset)` also removes the registry entry. Use it for assets you made at runtime.

## Scenes

- `changeScene(name)` loads the data, destroys everything under `app.root`, then builds the new scene. It does not unload the old scene's assets.
- For a seamless change, call `loadSceneData` early, or load additively and destroy the old root in the callback.

## The app itself

The code that created the app destroys it, once, and removes its own `resize` and DOM listeners.

- In React, create the app in an effect and return the cleanup. Strict Mode mounts twice in development, so a missing cleanup shows as two canvases or doubled input.
- `app.destroy()` called during a frame waits until the frame ends in newer engines. Stop using the app as soon as you call it.
- With `@playcanvas/react`, unmounting destroys the entities. Do not destroy them by hand.

## Prove it

Start and restart the level several times, then compare with the first start: entity count, listeners, and textures and meshes in the PlayCanvas Inspector or `app.stats`. The numbers return to the same values each time.
