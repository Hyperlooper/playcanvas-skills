# PlayCanvas skills

This repository holds five agent skills for PlayCanvas. Three skills are for game code. Two skills are for the PlayCanvas Editor and engine.

We tested the skills against PlayCanvas engine 2.24.4 in December 2026.

## Skills

| Skill | Use it for |
|---|---|
| [playcanvas-game-architecture](skills/playcanvas-game-architecture/SKILL.md) | Code structure, state, reuse, inheritance, events |
| [playcanvas-scripts](skills/playcanvas-scripts/SKILL.md) | Script classes, attributes, lifecycle order, hot reload |
| [playcanvas-lifetimes](skills/playcanvas-lifetimes/SKILL.md) | Spawning, pools, assets, scene changes, cleanup |
| [playcanvas-editor-dev](skills/playcanvas-editor-dev/SKILL.md) | Editor tools, user scripts, forks, undo, the Editor API |
| [playcanvas-engine-dev](skills/playcanvas-engine-dev/SKILL.md) | Engine extensions, shaders, custom builds, upgrades |

## Install

1. Clone this repository.
2. Copy the folders from `skills/` into `.claude/skills/` in your project.
3. Start a new agent session.

Claude Code loads each skill when its description matches the task. If your agent does not read `.claude/skills/`, add the skill paths to your `AGENTS.md` file.

## Check the engine

PlayCanvas behavior can change between versions. The check script tests the engine behavior that the skills describe. It tests the debug build and the release build. If the project has the Editor's attribute parser, the script tests that also.

Run the script after each engine upgrade:

```sh
node skills/playcanvas-scripts/scripts/check-engine.mjs <folder>
```

`<folder>` is the folder that contains `node_modules/playcanvas`. The script needs Node.js and takes a few seconds.

If a line starts with `FAIL`, the engine does not agree with the skill. Update the skill and the code that uses that behavior.

This project is unofficial. PlayCanvas does not maintain it.

## Sources

The skills use these sources:

- PlayCanvas user manual
- PlayCanvas engine source
- Scripts that PlayCanvas ships with the engine
- PlayCanvas Editor source

When the sources did not agree, we tested the engine.

PlayCanvas does not publish a rule about inheritance. The advice to prefer composition is our judgment. It comes from the scripts that PlayCanvas ships. Of 43 script classes, 32 extend `Script` directly.

## Related skills

PlayCanvas publishes [16 official skills](https://github.com/playcanvas/skills). They cover assets, models, animation, lights, shaders and draw calls. They do not cover the Editor. Install them together with this set.

## License

These skills use the [MIT License](LICENSE).
