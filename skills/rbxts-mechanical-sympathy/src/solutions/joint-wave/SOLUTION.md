---
id: joint-wave
title: Moving many parts through Motor6D.Transform
summary: A sea of parts (or any parts that follow a formula) jointed once to an anchored root; each frame only the joints' Transform is written, and the engine applies them in one batch.
tags: [roblox, parts, animation, joints, transform]
module: JointWave.ts
test: test.ts
bench: bench.ts
original: joint-wave
---
# Moving many parts through Motor6D.Transform

A roblox-ts port of the upstream `joint-wave` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Many parts whose motion is a formula, not physics: a sea or field of parts on a wave, swaying lamps, bobbing platforms, spinning decorations, a crowd of props reacting to music.
- Hundreds to a few thousand parts. For tens of thousands of moving pieces, a mesh is cheaper: write the vertices of an `EditableMesh` ([mesh-batch](../mesh-batch/SOLUTION.md)) or bones of a skinned mesh.

## When not to use

- Parts that must move independently in physics (falling, colliding as separate bodies). Jointed to an anchored root, the parts become one anchored assembly. Use `workspace:BulkMoveTo` for parts that must stay separate ([roblox.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/roblox.md)).
- Joints an `Animator` is playing animations on. It overwrites `Transform` every frame.
- A handful of parts, or parts that move once in a while. A `CFrame` write is simpler.

## How it works

The constructor joints each part to an anchored root with a `Motor6D` whose `C0` holds the part's offset and `C1` its rotation, then unanchors it; the part stays exactly where it was. `update` computes a height per joint from its base position and the time, and writes only `Transform`, which the engine applies to every joint in one parallel batch after the scripts run. Joint indexes are 1-based, in the order of the parts given. `destroy` removes the joints and re-anchors the parts in place.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.00x** the Luau version (15.97 M against 15.92 M VM cycles; verdict TIE ±18%). That is 0.59 ms per frame for 1,024 parts (with the API mock).

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

The Lua side of a write, measured in Studio on 64 detached joints with the CFrames built beforehand ([roblox.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/roblox.md)): `Motor6D.Transform` 196 ns, `part.CFrame` 209 ns, `BulkMoveTo` 147 ns per part. So the write itself is not where `Transform` wins. The gain is the engine's work after the write: a `CFrame` write on a part in the Workspace updates physics and the spatial index right away, while the transforms wait for the batch. That part was not measured here (it needs a running place); compare both in the MicroProfiler with the real part count.

From `lms`, `bench.luau` (upstream): a 32 × 32 sea (1,024 parts), the whole wave every frame, about 0.38 ms on the Lua side, mostly the writes and the `CFrame.new` per part. Updating a quarter per frame with a time slicer brings it under 0.1 ms.

## Usage

```ts
import { JointWave } from "shared/solutions/JointWave";

const wave = new JointWave(seaRoot, seaParts); // seaRoot must be anchored
wave.amplitude = 1.5;

RunService.Heartbeat.Connect(() => wave.update(os.clock()));
// far from the camera: half the joints one frame, the other half the next
wave.update(os.clock(), 1, wave.size().idiv(2));
```

Keep the connection and call `wave.destroy()` when the area unloads.
