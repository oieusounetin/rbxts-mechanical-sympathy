---
name: rbxts-mechanical-sympathy
description: Decide when and how to make roblox-ts (TypeScript for Roblox) code faster, using measured costs of the Luau that rbxtsc emits. Use when writing or reviewing roblox-ts code that runs every frame or over large data (Heartbeat handlers, combat hitboxes, simulations, spatial queries, VFX, many Instances, network snapshots), when asked to optimize, profile or compare the speed of roblox-ts code, or before writing a common performance structure (spatial grid, activity list, spring bank, priority queue, snapshot codec, EditableMesh grass), which already exists here as a tested TypeScript module. Not for gameplay code that runs on events a few times per second.
---

# roblox-ts mechanical sympathy

This skill is the roblox-ts layer over [luau-mechanical-sympathy](https://github.com/YuriYves/luau-mechanical-sympathy) by Yuri Yves. The method, the cost model and the `lms` predictor are his; this skill adds what changes when the code is written in TypeScript: what `rbxtsc` emits and what that costs, a wrapper that runs `lms` on roblox-ts files, the solutions ported to TypeScript and measured against the Luau originals, and `Bench` for Studio in TypeScript.

The rule underneath everything: the game runs the Luau that `rbxtsc` writes, not the TypeScript. Two lines that read the same in TS can compile to very different Luau. When a hot path matters, read the emitted Luau (`lms-ts emit`) and measure it.

## Setup

Run `bash tools/setup.sh` once. It clones luau-mechanical-sympathy at the pinned commit into `tools/upstream`, builds `lms` there (git, CMake, Ninja and a C++17 compiler), installs the npm packages and builds `lms-ts`. If a tool is missing, install it and tell the user what you installed. `LMS` and `LMS_UPSTREAM` point at an existing build instead.

## How to work

Follow the seven steps of the upstream skill (`tools/upstream/skills/luau-mechanical-sympathy/SKILL.md`): find out if the code is hot, question the design, then the work, then data and allocation, then engine calls, and only then instructions; measure the decision. Its references hold the costs of the engine API, data layout, the VM and the CPU, and apply unchanged, because roblox-ts code is Luau when it runs.

What changes in roblox-ts is step 6 and part of step 4, the instructions and allocations the compiler adds. [rbxts-codegen.md](references/rbxts-codegen.md) lists them with measurements. In hot code (thousands of iterations per frame):

1. Index hot arrays as `LuaArray<T>` from 1 (`src/types/lua-array.d.ts`). A TS array pays `+ 1` on every non-constant index; that alone made the ports 2 to 29% slower than Luau.
2. Count with `$range(first, last, step)`. A `for (let ...)` loop that counts down, by a step, or up to a local, parameter or field becomes a `while true` loop with a flag (1.65 times the cost).
3. When the index is not needed, iterate with `for (const v of arr)`. Not `forEach`, `map` or `reduce`: they call a closure per element.
4. Compare numbers explicitly (`n !== 0`, `n ?? d`). `if (n)` and `n || d` emit three comparisons.
5. Use `const enum`, not `enum`.
6. For vector math use `vector.dot`, `vector.magnitude` and the rest of the `vector` library on `Vector3` (`src/types/vector3-library.d.ts`), not `.Dot()`, `.Magnitude` or `.Unit`. `.add`, `.sub`, `.mul` and `.div` are free.
7. Do not spread (`{ ...s }`, `[...a]`) per element or per frame; mutate.
8. `x // y` is a comment in TS. Write `x.idiv(y)`.
9. Never index a TS array with keys from `ipairs` or `pairs`: they are 1-based and roblox-ts adds 1 again.

Outside the hot path, write ordinary, idiomatic, strict TypeScript. None of these rules is worth a less readable codebase where the code runs a few times per second.

## Solutions

`src/solutions/` holds TypeScript ports of every upstream solution: activity lists, spatial queries, damped springs, time slicing, priority queues, signed distances, joints, mesh batching, network snapshots and an interactive grass chunk. Each runs within the model error of its Luau original under `lms`:

| Solution | TS / Luau cycles |
| :-- | --: |
| sparse-set | 1.00 |
| spatial-grid | 1.05 |
| spring-bank | 1.00 |
| update-queue | 1.05 |
| influence-field | 1.04 |
| sdf | 0.96 |
| joint-wave | 1.00 |
| snapshot-codec | 1.00 |
| grass-chunk | 1.03 |

Before writing one of these structures yourself, look for it:
```
lms-ts solutions list [WORDS...]       everything, or what matches all the words
lms-ts solutions get ID --doc          when to use it, when not to, what it costs
lms-ts solutions get ID --code         the module
lms-ts solutions versus ID             lms compare against the upstream Luau benchmark
lms-ts solutions check                 validate every solution, run its test and benchmark
```
Read `--doc` before `--code`: "When not to use" is often the answer. To use a module in a project, copy it with the solutions it imports and both files in `src/types/`, fix the relative imports, and adapt names to the project. Indexes in the solutions are 1-based `LuaArray` indexes, as in the Luau originals; their docs say where.

## Measuring

```
lms-ts score FILE.ts [--per N]     cost of the emitted Luau, hottest lines, flags
lms-ts compare A.ts B.ts           verdict with a confidence; a .luau file can be one side
lms-ts emit FILE.ts                the Luau that lms runs for FILE.ts
lms-ts bytecode|remarks|trace FILE.ts
lms-ts lms ARGS...                 upstream lms itself (flags, build, anchors, update)
```
The file must run its workload, as for `lms` (upstream `references/tools.md`, "Writing a file lms can score"). `lms-ts` compiles `src/` with `rbxtsc`, copies the output to `build/lms`, replaces `TS.import` with file-relative `require` and loads the real roblox-ts RuntimeLib (without Promise), so the code is priced as shipped. Put files to measure under `src/`. Report lines point into the emitted Luau.

In Studio, `src/tools/Bench.ts` is the upstream `Bench` in TypeScript: `Bench.report(Bench.compare({ a: (count) => ..., b: (count) => ... }))`. Use it to settle `PROBABLY_FASTER` and `TIE` verdicts, code that touches the engine, data that leaves the CPU cache, and native code.

## Limits

- Everything `lms` does not model, this does not model either: native code (`--!native`), the CPU cache, physics, replication and rendering (upstream `references/tools.md`, "Limits").
- Measured with roblox-ts 3.0.0. Another compiler version can emit different Luau for the same TS; `lms-ts emit` shows it, and `lms-ts solutions check` plus `versus` re-measure everything.
- RuntimeLib helpers (`TS.try`, `TS.instanceof`, generators, async) run under `lms-ts` but were not measured here; Promise is not available under `lms`.
- Imports from `node_modules` packages are not supported under `lms-ts`; keep hot code free of packages, or measure the package's Luau directly.

## References

- [rbxts-codegen.md](references/rbxts-codegen.md): what `rbxtsc` emits for each construct and what it costs, with the cases in `src/cases/`.
- Upstream, in `tools/upstream/skills/luau-mechanical-sympathy/`: `SKILL.md` (the method and context-dependent results), `METHODOLOGY.md` (how the model was measured and how to benchmark), and `references/` (time, data, roblox, vm, cpu, optimizing, simulation, spatial, numeric, encoding, costs, tools).
