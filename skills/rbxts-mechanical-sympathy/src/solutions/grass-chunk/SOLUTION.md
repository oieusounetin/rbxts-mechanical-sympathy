---
id: grass-chunk
title: Interactive grass chunk (wind, push, spring back)
summary: A full example built from three solutions: one EditableMesh of blades that sway in the wind, bend away from players and spring back, sleeping when nobody is near.
tags: [grass, foliage, editablemesh, simulation, example]
module: GrassChunk.ts
test: test.ts
bench: bench.ts
requires: [influence-field, spring-bank, mesh-batch]
original: grass-chunk
---
# Interactive grass chunk (wind, push, spring back)

A roblox-ts port of the upstream `grass-chunk` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Grass or foliage that must react to players, over an area split into chunks of a few thousand blades.
- As a template for other "many small things react to a few sources" effects: replace the blade with what you need and keep the structure.

## When not to use

- Grass that only sways. Do it without Lua: a texture or a skinned mesh animation costs nothing per frame here.
- Very large areas updated as one chunk. Split them, update far chunks less often with [time-slicer](../time-slicer/SOLUTION.md), and do not update chunks the camera cannot see.
- Blades that must collide with physics. This is visual only; the server never runs it.

## How it works

The constructor scatters blades (three vertices, two faces) into the mesh and keeps each blade's rest tip, cell and wind phase in `LuaArray`s. `update` splats the pushers that are within reach into an `InfluenceField`, decays it, and then either runs the wind alone (asleep) or copies the field into the targets of a `SpringBank`, steps it, and adds wind to the bend (awake). A chunk nobody pushes falls asleep once every spring has settled. Every frame ends with one `MeshBatch.flushAll`. The tips are a TS array because `BatchSetValues` takes arrays; the loops index the same table through a `LuaArray` view.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.03x** the Luau version (71.84 M against 69.46 M VM cycles; verdict TIE ±10%). That is 0.67 ms per frame for 4,096 blades (Lua side, upload to a stand-in mesh).

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

Measured in Studio (Pentium G3250) with a real `EditableMesh`, one chunk of 4,096 blades:

| Per frame | Time | Per blade |
| :-- | --: | --: |
| Quiet (wind only) | 0.44 ms | 107 ns |
| Awake (a player walking through) | 0.82 ms | 200 ns |

About 0.15 ms of each is the upload (36 ns per vertex, from mesh-batch). `lms` gives 0.27 and 0.65 ms for the Lua side with a stand-in mesh; adding the upload, it lands within 5% of both. On this machine, a budget of 2 ms per frame for grass is about 18,000 quiet blades or 10,000 awake ones. Native code (`--!native`) would lower these numbers in a live game; they were not measured with it.

Two changes found while measuring: skipping the target copy when the field is empty and looking for the largest motion only when nobody pushes cut the awake frame by 20% (0.81 to 0.65 ms in `lms`).

## Usage

```ts
import { GrassChunk } from "shared/solutions/GrassChunk";

const mesh = AssetService.CreateEditableMesh();
const chunk = new GrassChunk(mesh, new Vector3(0, 0, 0), 32, 4096, 1);
// create a MeshPart from the mesh and parent it, as for any EditableMesh

const pushers: Vector3[] = [];
RunService.Heartbeat.Connect((dt) => {
	table.clear(pushers);
	for (const root of roots) pushers.push(root.Position);
	chunk.update(os.clock(), dt, pushers);
});
```

Update far chunks less often, with the time that passed since their last update.
