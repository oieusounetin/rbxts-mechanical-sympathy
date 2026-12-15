---
id: mesh-batch
title: EditableMesh vertices kept in Lua, sent in one batch
summary: Vertex positions live in a Lua array; each frame one BatchSetValues sends all of them or only the changed ones. 8x faster than SetPosition per vertex.
tags: [roblox, mesh, editablemesh, grass, batch]
module: MeshBatch.ts
test: test.ts
original: mesh-batch
---
# EditableMesh vertices kept in Lua, sent in one batch

A roblox-ts port of the upstream `mesh-batch` solution from luau-mechanical-sympathy. Its test passes under `lms-ts`; it has no benchmark of its own.

## When to use

- Grass, foliage, water surfaces, cloth, deforming terrain pieces: thousands of vertices that move every frame or often.
- Any mesh whose vertices your code computes. The Lua array is the source of truth; the mesh is only the output.

## When not to use

- Vertices that change once in a while (an edit tool, a one-time deformation). Call `SetPosition` for those few.
- More than 60,000 vertices or 20,000 triangles in one mesh: that is the `EditableMesh` limit. Split into chunks, which also gives a unit for culling and time slicing.
- Effects the engine already does: terrain grass sways with `Workspace.GlobalWind` at no script cost.

## How it works

The positions live in a TS array (it goes to `BatchSetValues` as is) that the class also indexes through a `LuaArray` view, from 1. `set` writes a position and marks the vertex once; `flush` copies the marked vertices into reused send arrays and makes one call; `flushAll` sends everything. The constructor takes any object with `BatchSetValues` (`VertexWriter`), which an `EditableMesh` fits, so tests can pass a stand-in.

## Cost

No benchmark of the port. The upstream measurements below were taken in Studio on the Luau module; the port has the same loops with `LuaArray` indexing, but this was not measured again.

Measured in Studio on one mesh of 1,024 vertices:

| Per frame | Time |
| :-- | --: |
| `flushAll`, all 1,024 vertices | 36 µs |
| `set` on 100 vertices, then `flush` | 19 µs |
| `SetPosition` on 100 vertices | 32 µs |
| `SetPosition` on all 1,024 vertices | 297 µs |

Sending everything costs 36 ns per vertex, 8× less than `SetPosition`. Marking a vertex with `set` and sending it with `flush` costs about 190 ns per changed vertex, so `flush` beats `flushAll` while fewer than about a fifth of the vertices change per frame. For grass, where a chunk's tips either all move (wind) or none do, use `flushAll` per chunk that moved, and skip the chunks that did not.

## Usage

```ts
import { MeshBatch } from "shared/solutions/MeshBatch";

const batch = new MeshBatch(mesh, vertexIds, positions);

// some vertices changed (indexes from 1)
batch.set(i, newPosition);
batch.flush();

// most of them changed
batch.flushAll();
```
