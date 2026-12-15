---
id: influence-field
title: Influence field (sources splat, consumers read one cell)
summary: Inverts "every blade tests every player": sources write a fading push into a grid, consumers read one cell. Grass, foliage, water.
tags: [spatial, field, grass, simulation]
module: InfluenceField.ts
test: test.ts
bench: bench.ts
original: influence-field
---
# Influence field (sources splat, consumers read one cell)

A roblox-ts port of the upstream `influence-field` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Many consumers and several sources: grass bending around players, foliage pushed by vehicles, ripples, footprints in snow, flow fields for crowds.
- Effects that should fade after the source leaves. The field decays by itself, so consumers need no memory of past pushes.
- Consumers that do not move. Their cell index is computed once at load, and the per-frame read is two array reads.

## When not to use

- Few consumers (dozens). Testing each against each source is simpler.
- The effect needs more precision than the cell size. A 1-stud cell is fine for grass; a hit test is not.
- A field covering a whole large map at fine resolution: 1-stud cells over 2,048 × 2,048 studs is 4 million cells. Keep one field per chunk near the players, or a field that covers the area around the local player only.

## How it works

A grid of `columns x rows` cells over a rectangle of the XZ plane, stored as `LuaArray`s indexed by cell (1-based, row by row along X; 0 is outside). `splat` writes a push away from the source into every cell whose centre is within the radius, keeping the strongest push per cell, and lists the cell as active. `decay` walks only the active cells, scales them, and clears those below the threshold with a swap-remove. Consumers read `pushes()` at their own cell, computed once if they do not move.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.04x** the Luau version (12.68 M against 12.18 M VM cycles; verdict TIE ±26%). That is 0.47 ms per frame for 8,192 blades and 32 players.

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms`, the workload in `bench.luau` (upstream): 8,192 blades in a 128 × 128 stud area, a 1-stud field, 32 players splatting a 3-stud push every frame, decay, and every blade reading its cell.

| Version | Per frame |
| :-- | --: |
| This field | 0.46 ms |
| Every blade tests every player | 8.3 ms |

Measured in Studio on the same kind of scene ([spatial.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/spatial.md)): 0.55 against 1.36 ms with 4 players, and 0.61 against 9.5 ms with 32. The field's cost barely depends on the number of players; most of it is the blades' reads, which any design pays.

## Usage

```ts
import { InfluenceField } from "shared/solutions/InfluenceField";

const field = new InfluenceField(chunkMinX, chunkMinZ, 1, 128, 128);

const bladeCell: LuaArray<number> = table.create(bladeCount, 0);
for (const i of $range(1, bladeCount)) bladeCell[i] = field.cellAt(bladeX[i], bladeZ[i]); // once

// each frame
for (const p of playerPositions) field.splat(p.X, p.Z, 3, 1);
field.decay(0.9, 0.01);
const [pushX, pushZ] = field.pushes();
for (const i of $range(1, bladeCount)) {
	const cell = bladeCell[i];
	targetX[i] = pushX[cell];
	targetZ[i] = pushZ[cell];
}
```

Read the player positions once per frame; every `root.Position` is an engine call of about 100 ns.
