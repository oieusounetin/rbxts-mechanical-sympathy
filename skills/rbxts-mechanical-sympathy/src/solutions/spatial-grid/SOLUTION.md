---
id: spatial-grid
title: Spatial hash grid for moving points
summary: Radius queries over thousands of moving points on the XZ plane; insert, move and query allocate nothing.
tags: [spatial, grid, query, neighbours]
module: SpatialGrid.ts
test: test.ts
bench: bench.ts
original: spatial-grid
---
# Spatial hash grid for moving points

A roblox-ts port of the upstream `spatial-grid` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Hundreds to tens of thousands of points that move every frame, asked "what is near here" many times per frame: neighbours for flocking or crowd separation, projectiles against agents, finding the players near an effect.
- Points that only exist in Lua data (agents, particles, simulated projectiles). The engine's spatial queries only know parts.
- Query radii of similar size. Make the cell about as large as the usual radius.

## When not to use

- A few dozen points. Brute force over an array is as fast and has nothing to keep in sync.
- Static points with many queries: sort them once (Morton order, a k-d tree) instead of paying for links.
- Objects of very different sizes, or queries much larger than the cell: a query of radius 10 cells visits over 400 cells. Use a hierarchical grid or a tree ([spatial.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/spatial.md)).
- Physical parts already in the Workspace: `GetPartBoundsInRadius` knows them without a copy.
- Full 3D with lots of vertical spread (flying swarms). Extend the key with a third coordinate.

## How it works

Space is cut into square cells. Each cell keeps its points as a doubly linked list threaded through `LuaArray`s indexed by point id (`nexts[id]`, `prevs[id]`); a `Map` from cell key to the first id of the list compiles to a plain hash lookup. `move` relinks only when a point changes cells. `queryRadius` visits the cells the circle touches and writes the hits to `out[1 .. n]`.

Ids are 1-based (0 ends a list). Cell coordinates run from -32768 to 32767 cells.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.05x** the Luau version (15.02 M against 14.31 M VM cycles; verdict TIE ±12%). That is 0.84 ms per frame for 1,000 agents moving and querying.

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms`, the workload in `bench.luau` (upstream): 1,000 agents in a 512 × 512 area, each moving every frame and querying 8 studs around itself.

| Version | Per frame |
| :-- | --: |
| This grid, 8-stud cells | 0.80 ms |
| Brute force, every agent tests every agent | 25.7 ms |

Most of the grid's time is the cell lookups. A variant with a fixed area and a flat array of cells (no hash) was only 6% faster here, since clamping coordinates to the area costs about what the hash saves, so the hash version is the one kept: it works on any map.

Measured in Studio for a single query with the cell equal to the radius ([spatial.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/spatial.md)): 0.35 µs with 64 points in the world and 0.98 µs with 2,048, against 1.8 µs and 66 µs for brute force.

## Usage

```ts
import { SpatialGrid } from "shared/solutions/SpatialGrid";

const grid = new SpatialGrid(8, maxAgents); // cells about as large as the usual radius
const near: LuaArray<number> = table.create(64, 0);

grid.insert(id, x, z);   // once
grid.move(id, x, z);     // every frame it moves
const n = grid.queryRadius(x, z, 8, near);
for (const k of $range(1, n)) separate(id, near[k]);
```

Read positions into `LuaArray`s once per frame; `part.Position` is an engine call of about 100 ns each.
