// Asserts the engine behavior the PlayCanvas skills rely on, in the debug and release builds.
// Usage: node check-engine.mjs [folder holding node_modules/playcanvas]. Defaults to the current folder, then its editor/.
// Compare engine objects with ===. A failing assert.equal on them hangs while printing the difference.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const found = (process.argv[2] ? [process.argv[2]] : ['.', 'editor']).find(folder => existsSync(join(folder, 'node_modules/playcanvas')));
if (!found) {
    console.error('PlayCanvas not found. Pass the folder that holds node_modules/playcanvas.');
    process.exit(1);
}
const base = resolve(found);
const modules = join(base, 'node_modules');
const load = path => import(pathToFileURL(join(modules, path)).href);
const wait = () => new Promise(done => setTimeout(done, 5));

globalThis.window ??= globalThis;
globalThis.document ??= { addEventListener() {}, removeEventListener() {}, createElement: () => ({ style: {}, getContext: () => null }) };

let failed = 0;
async function fact(name, check) {
    try { await check(); console.log('ok   ' + name); } catch (error) { failed++; console.log(`FAIL ${name}\n     ${error.message.split('\n').join('\n     ')}`); }
}

async function checkEngine(build, debug) {
    const pc = await load(`playcanvas/build/${build}.mjs`);
    console.log(`\n# ${build}`);
    let log = [];
    const take = () => { const seen = log; log = []; return seen; };

    class Health extends pc.Component { hp = 1; }
    class HealthSystem extends pc.ComponentSystem {
        id = 'health';
        ComponentType = Health;
        initializeComponentData(component, data) {
            if (data.hp !== undefined) component.hp = data.hp;
            super.initializeComponentData(component, data);
        }
    }

    const canvas = { id: 'c', width: 8, height: 8, clientWidth: 8, clientHeight: 8, style: {}, addEventListener() {}, removeEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 8, height: 8 }) };
    const app = new pc.AppBase(canvas);
    const options = new pc.AppOptions();
    options.graphicsDevice = new pc.NullGraphicsDevice(canvas);
    options.componentSystems = [HealthSystem, pc.ScriptComponentSystem];
    options.resourceHandlers = [];
    app.init(options);
    for (const event of ['initialize', 'postInitialize']) app.systems.fire(event, app.root); // what app.start() does for scripts

    const entity = (name, parent, setup) => {
        const node = new pc.Entity(name, app);
        node.addComponent('script');
        setup?.(node);
        parent?.addChild(node);
        return node;
    };
    const clear = () => { for (const child of [...app.root.children]) child.destroy(); log = []; };

    class Probe extends pc.Script {
        static scriptName = 'probe';
        speed = 1;
        target = null;
        initialize() {
            log.push('init ' + this.entity.name);
            for (const name of ['enable', 'disable', 'destroy', 'attr']) this.on(name, () => log.push(`${name} ${this.entity.name}`));
        }
        postInitialize() { log.push('post ' + this.entity.name); }
        update(dt) { log.push(`update ${this.entity.name} ${dt}`); }
        postUpdate() { log.push('postUpdate ' + this.entity.name); }
        destroy() { log.push('destroy method'); }
    }
    app.scripts.add(Probe);
    app.scripts.addSchema('probe', { attributes: { speed: { type: 'number' }, target: { type: 'entity' } } });
    const probe = attributes => node => node.script.create('probe', { attributes });

    await fact('a subtree added at once runs every initialize before any postInitialize', () => {
        const group = entity('group');
        entity('a', group, probe());
        entity('b', group, probe());
        assert.deepEqual(take(), []);
        app.root.addChild(group);
        assert.deepEqual(take(), ['init a', 'init b', 'post a', 'post b']);
    });
    await fact('all updates run before all postUpdates, and dt is 0 when paused', () => {
        app.update(0);
        assert.deepEqual(take(), ['update a 0', 'update b 0', 'postUpdate a', 'postUpdate b']);
        clear();
    });
    await fact('create() on an entity in the scene initializes before it returns, after properties are set', () => {
        const node = entity('n', app.root);
        let seen;
        class Reads extends pc.Script { static scriptName = 'reads'; value = 1; initialize() { seen = this.value; } }
        node.script.create(Reads, { properties: { value: 5 } });
        assert.equal(seen, 5);
        clear();
    });
    await fact("an 'enable' handler added in initialize misses the first enable, and re-enabling does not initialize again", () => {
        const node = entity('n', app.root, probe());
        assert.deepEqual(take(), ['init n', 'post n']);
        node.enabled = false;
        node.enabled = true;
        assert.deepEqual(take(), ['disable n', 'enable n']);
        clear();
    });
    await fact("destroying fires 'disable' then 'destroy' and never calls a destroy() method", () => {
        const node = entity('n', app.root, probe());
        take();
        node.destroy();
        assert.deepEqual(take(), ['disable n', 'destroy n']);
    });
    await fact("writing an ESM attribute fires no 'attr' event", () => {
        const node = entity('n', app.root, probe());
        take();
        node.script.probe.speed = 4;
        assert.deepEqual(take(), []);
        clear();
    });
    await fact('app event handlers run while the script is disabled and after it is destroyed', () => {
        let calls = 0;
        class Leaky extends pc.Script { static scriptName = 'leaky'; initialize() { this.app.on('ping', () => calls++); } }
        const node = entity('n', app.root, n => n.script.create(Leaky));
        node.enabled = false;
        app.fire('ping');
        node.destroy();
        app.fire('ping');
        assert.equal(calls, 2);
        app.off('ping');
    });
    await fact('clone() copies declared attributes, not values changed at runtime', () => {
        const node = entity('n', app.root, probe({ speed: 3 }));
        node.script.probe.speed = 9;
        assert.equal(node.clone().script.probe.speed, 3);
        clear();
    });
    await fact('on a clone, attributes set before it is added are overwritten, and plain fields are kept', () => {
        const seen = {};
        class Spawned extends pc.Script { static scriptName = 'spawned'; speed = 1; route = null; initialize() { Object.assign(seen, { speed: this.speed, route: this.route }); } }
        app.scripts.add(Spawned);
        app.scripts.addSchema('spawned', { attributes: { speed: { type: 'number' } } });
        const source = entity('n', null, n => n.script.create('spawned', { attributes: { speed: 3 } }));
        const copy = source.clone();
        Object.assign(copy.script.spawned, { speed: 7, route: 'north' });
        app.root.addChild(copy);
        assert.deepEqual(seen, { speed: 3, route: 'north' });
        clear();
    });
    await fact('clone() points entity attributes inside the copied tree at the copies', () => {
        const node = entity('n');
        const child = entity('child', node);
        node.script.create('probe', { attributes: { target: child } });
        const copy = node.clone();
        app.root.addChild(copy);
        assert.ok(copy.script.probe.target === copy.children[0]);
        clear();
    });
    await fact('clone() drops scripts whose class was never registered', () => {
        class Loose extends pc.Script { static scriptName = 'loose'; }
        const node = entity('n', app.root, n => n.script.create(Loose));
        assert.ok(!node.clone().script.loose);
        clear();
    });
    await fact('hot swap skips initialize and resets attributes to declared values', async () => {
        class First extends pc.Script { static scriptName = 'swapped'; speed = 1; }
        app.scripts.add(First);
        app.scripts.addSchema('swapped', { attributes: { speed: { type: 'number' } } });
        const node = entity('n', app.root, n => n.script.create('swapped', { attributes: { speed: 2 } }));
        node.script.swapped.speed = 8;
        take();
        let swapped;
        class Next extends pc.Script {
            static scriptName = 'swapped';
            speed = 1;
            initialize() { log.push('initialized again'); }
            swap(old) { swapped = [old.speed, this.speed]; }
        }
        app.scripts.add(Next);
        await wait();
        assert.deepEqual(swapped, [8, 2]);
        assert.ok(!take().includes('initialized again'));
        clear();
    });
    await fact('a script is found by its exact class or name, not by its base class', () => {
        class Base extends pc.Script { static scriptName = null; }
        class Derived extends Base { static scriptName = 'derived'; }
        const node = entity('n', app.root, n => n.script.create(Derived));
        assert.ok(node.script.get(Derived));
        assert.ok(node.script.derived);
        assert.ok(!node.script.get(Base));
        assert.ok(!app.root.findScript(Base));
        clear();
    });
    await fact('removeChild() leaves scripts running', () => {
        const node = entity('n', app.root, probe());
        app.root.removeChild(node);
        take();
        app.update(1);
        assert.ok(take().includes('update n 1'));
        node.destroy();
        clear();
    });
    await fact(debug ? 'debug: a script that throws is disabled and the rest keep running' : 'release: a script that throws stops every later script, every frame', () => {
        const { warn, error } = console;
        console.warn = console.error = () => {};
        let later = 0, threw = 0, tries = 0;
        class Broken extends pc.Script { static scriptName = 'broken'; update() { tries++; throw Error('broken'); } }
        class Later extends pc.Script { static scriptName = 'later'; update() { later++; } }
        entity('1', app.root, n => n.script.create(Broken));
        entity('2', app.root, n => n.script.create(Later));
        for (let i = 0; i < 2; i++) try { app.update(1); } catch { threw++; }
        Object.assign(console, { warn, error });
        assert.deepEqual({ tries, threw, later }, debug ? { tries: 1, threw: 0, later: 2 } : { tries: 2, threw: 2, later: 0 });
        clear();
    });
    await fact('a custom component loses its data on clone unless its system overrides cloneComponent', () => {
        const node = new pc.Entity('n', app);
        node.addComponent('health', { hp: 7 });
        assert.equal(node.health.hp, 7);
        assert.equal(node.clone().health.hp, 1);
    });
}

async function checkParser() {
    console.log('\n# Editor attribute parser');
    const { JSDocParser } = await load('@playcanvas/attribute-parser/dist/index.node.mjs');
    const parser = await new JSDocParser().init();
    parser.updateProgram([
        ['/playcanvas.d.ts', readFileSync(join(modules, 'playcanvas/build/playcanvas.d.ts'), 'utf8')],
        ['/base.mjs', `import { Script } from 'playcanvas';
export class Base extends Script {
    static scriptName = null;
    /** @attribute */
    shared = 3;
}`],
        ['/sub.mjs', `import { Base } from './base.mjs';
export class Sub extends Base {
    static scriptName = 'sub';
    /** @attribute */
    own = 1;
}`],
        ['/group.mjs', `import { Script } from 'playcanvas';
/** @interface */
class Stats {
    hp = 5;
    fast = true;
}
export class Group extends Script {
    static scriptName = 'group';
    /**
     * @attribute
     * @type {Stats}
     */
    stats;
    /**
     * @attribute
     * @type {Stats[]}
     */
    waves;
}`]
    ]);
    const names = file => Object.fromEntries(Object.entries(parser.parseAttributes(file)[0]).map(([name, script]) => [name, Object.keys(script.attributes).sort()]));
    await fact('a subclass exposes the attributes of a base class in another file', () => {
        assert.deepEqual(names('/sub.mjs').sub, ['own', 'shared']);
    });
    await fact('an @interface class groups attributes, alone or in an array', () => {
        const { stats, waves } = parser.parseAttributes('/group.mjs')[0].group.attributes;
        assert.deepEqual([stats.type, stats.schema.map(f => f.name), waves.array], ['json', ['hp', 'fast'], true]);
    });
}

console.log('PlayCanvas ' + JSON.parse(readFileSync(join(modules, 'playcanvas/package.json'), 'utf8')).version);
await checkEngine('playcanvas.dbg', true);
await checkEngine('playcanvas', false);
if (existsSync(join(modules, '@playcanvas/attribute-parser'))) await checkParser();
console.log(failed ? `\n${failed} failed. Update the skills to match the engine.` : '\nAll facts hold.');
process.exit(failed ? 1 : 0);
