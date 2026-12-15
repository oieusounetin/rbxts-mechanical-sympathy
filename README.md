# roblox-ts Mechanical Sympathy

[Português](README.pt-BR.md)

A skill for agents that write roblox-ts. It teaches an agent when roblox-ts code is worth making faster, which change will help, and how sure it can be, by measuring the Luau that `rbxtsc` emits.

It is a layer over [luau-mechanical-sympathy](https://github.com/YuriYves/luau-mechanical-sympathy) by Yuri Yves, which provides the method, the cost model calibrated in Roblox Studio and the `lms` predictor. This repository adds what changes when the code is TypeScript:

Paths are inside `skills/rbxts-mechanical-sympathy/`.

| Path | What it is |
| :-- | :-- |
| `SKILL.md` | The entry point: the upstream method plus the rules for hot roblox-ts code |
| `references/rbxts-codegen.md` | What `rbxtsc` emits for each construct and what it costs, each claim measured |
| `src/solutions/` | Every upstream solution ported to strict TypeScript, with tests, benchmarks and docs, each within the model error of the Luau original |
| `src/types/` | `LuaArray<T>` (arrays indexed from 1 without roblox-ts's `+ 1`) and the `vector` library typed for `Vector3` |
| `src/cases/` | Paired files behind every number in `rbxts-codegen.md` |
| `src/tools/Bench.ts` | The upstream Studio benchmark, in TypeScript |
| `tools/lms-ts` | Runs `lms` on roblox-ts files: compiles, rewrites imports, loads the real RuntimeLib |

## What was found

Ported naively, with TS arrays, the upstream solutions cost 2 to 29% more than the Luau originals under `lms`. Almost all of it was one instruction: roblox-ts writes `arr[i + 1]` for every `arr[i]`. Typing the hot arrays as an index signature (`LuaArray<T>`) makes roblox-ts index them as they are, and every port then ran within the model error of its original (0.96 to 1.05).

Other measured results, from `references/rbxts-codegen.md`:

- `for (let ...)` loops that count down, by a step, or up to a local or a field compile to a `while true` loop with a flag: 1.65 times the cost of `$range`.
- `if (n)` on a number emits three comparisons: `n !== 0` was 1.43 times faster.
- `const enum` was 1.37 times faster than `enum` in a loop over states.
- `vector.dot` and `vector.magnitude` were 2.8 times faster than `.Dot()` and `.Magnitude`.
- `x // 1` is a comment in TypeScript, and compiles to `x` without an error; `x.idiv(1)` is Luau's `//`.
- In roblox-ts 3.0.0, the arithmetic macros on the `vector` type compile to method calls that fail at runtime.

## Installation

Copy `skills/rbxts-mechanical-sympathy` into your agent's skills folder and run `bash tools/setup.sh` inside it once. It clones luau-mechanical-sympathy at the commit these ports were measured against, builds `lms` (git, CMake, Ninja and a C++17 compiler), and installs the npm packages (Node.js 18+).

```
tools/lms-ts/lms-ts score src/solutions/spring-bank/bench.ts --per 60
tools/lms-ts/lms-ts compare A.ts B.ts
tools/lms-ts/lms-ts emit src/solutions/sdf/Sdf.ts
tools/lms-ts/lms-ts solutions list
tools/lms-ts/lms-ts solutions check
```

## Limits

Everything the upstream model does not cover, this does not cover: native code, the CPU cache, physics, replication. Costs are predictions for the upstream calibration machine; confirm close calls in Studio with `Bench.ts`. Measured with roblox-ts 3.0.0 and Luau 0.750.

## Credits and license

The method, cost model, `lms`, `Bench` and the solutions' designs and texts come from [luau-mechanical-sympathy](https://github.com/YuriYves/luau-mechanical-sympathy), © 2026 Yuri Yves, MIT. The "When to use" and "When not to use" sections and the upstream cost measurements in each `SOLUTION.md` are his. The TypeScript ports, `lms-ts`, the type declarations and `rbxts-codegen.md` are this repository's. MIT, see [LICENSE](LICENSE).
