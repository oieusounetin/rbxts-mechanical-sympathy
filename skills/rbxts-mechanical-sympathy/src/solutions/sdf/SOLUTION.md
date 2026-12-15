---
id: sdf
title: Signed distance functions and batch push-out
summary: Distances and normals for spheres, capsules and boxes on Vector3, plus batch functions that push thousands of points out of a few shapes.
tags: [spatial, sdf, collision, grass, particles]
module: Sdf.ts
test: test.ts
bench: bench.ts
original: sdf
---
# Signed distance functions and batch push-out

A roblox-ts port of the upstream `sdf` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Many simple bodies colliding with a few known shapes: grass tips and bushes pushed by player capsules, particles bouncing off spheres, rope or cloth nodes kept outside a character.
- Soft influence by distance: a bend that fades over 2 studs is `math.clamp(1 - d / 2, 0, 1)`.
- Combining shapes: `math.min` is a union, `math.max(a, -b)` a subtraction, `smoothUnion` blends with a rounded joint.

## When not to use

- Many shapes. Each point tests every shape; with more than a handful, find the nearby shapes first with a grid ([spatial-grid](../spatial-grid/SOLUTION.md)).
- Physical parts that should collide with each other. That is the physics engine's job.
- Complex static geometry (a level). Bake a distance grid at load time and sample it, or use raycasts for the few queries that need it ([spatial.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/spatial.md)).

## How it works

Plain functions over `Vector3`. Distances and normals use the Luau `vector` library (`vector.dot`, `vector.magnitude`, `vector.abs`, `vector.max`, `vector.normalize`), which `src/types/vector3-library.d.ts` declares for `Vector3`: they compile to builtins, about 2x cheaper than writing `a.X * b.X + ...` and 2.8x cheaper than `.Dot()` and `.Magnitude`, which go through the vector metatable. The batch functions loop over the shapes outside and the points inside, reject far points with one dot product against a bounding sphere, and move points in place in a `LuaArray`.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **0.96x** the Luau version (17.65 M against 18.44 M VM cycles; verdict TIE ±12%). That is 0.66 ms per frame for 8,000 points and 4 capsules.

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms`, `bench.luau` (upstream): 8,000 grass tips pushed out of 4 player capsules every frame.

| Version | Per frame |
| :-- | --: |
| `pushOutOfCapsules` | 0.69 ms |
| A loop calling `Sdf.capsule` and `Sdf.capsuleNormal` per point and capsule | 3.5 ms |

Measured in Studio per point, called directly ([spatial.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/spatial.md)): sphere 31 ns, capsule 59 ns, box 70 ns.

## Usage

```ts
import { pushOutOfCapsules } from "shared/solutions/Sdf";

// players as capsules from feet to head
starts[k - 1] = root.Position.sub(new Vector3(0, 3, 0));
ends[k - 1] = root.Position.add(new Vector3(0, 2, 0));

table.move(restTips, 1, count, 1, tips);           // start from rest each frame
pushOutOfCapsules(tips, count, starts, ends, radii, 0.2);
```
