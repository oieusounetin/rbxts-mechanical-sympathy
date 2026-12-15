---
id: time-slicer
title: Time slicer with per-slice elapsed time
summary: Runs a recurring job over several frames, one slice per frame, with the correct elapsed time for each slice.
tags: [time, frame-budget, scheduling]
module: TimeSlicer.ts
test: test.ts
original: time-slicer
---
# Time slicer with per-slice elapsed time

A roblox-ts port of the upstream `time-slicer` solution from luau-mechanical-sympathy. Its test passes under `lms-ts`; it has no benchmark of its own.

## When to use

- A per-frame job over many items where each item does not need a fresh result every frame: foliage sway, distant NPC logic, AI perception, recomputing tiers or visibility.
- Several update rates at once: one slicer per tier, for example 1 slice for near items, 4 for mid, 16 for far.

## When not to use

- Every item truly needs updating every frame. Slicing then makes the result wrong, not faster.
- Items whose cost varies a lot or is unknown (pathfinding requests, generation): use a time budget checked every few dozen items ([time.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/time.md)).
- The total work is already small. Slicing 0.05 ms of work saves nothing anyone can see.

## How it works

`step(now)` returns the slice to run this frame (1 .. slices, round robin) and the time since that slice last ran, so each item integrates the right elapsed time even when frames are uneven. `range(slice, count)` gives the contiguous block of items `1 .. count` that a slice owns; a strided split (`$range(slice, count, slices)`) works too.

## Cost

No benchmark of the port. The upstream measurements below were taken in Studio on the Luau module; the port has the same loops with `LuaArray` indexing, but this was not measured again.

The slicing itself is free. Measured in Studio with 4,096 cheap updates ([time.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/time.md)): one loop, 8 contiguous slices and 8 strided slices all cost the same in total, within 2%. Each frame then pays `1 / Slices` of the job. A time budget checked with `os.clock()` after every item made the same job 2.9× slower; the fixed count used here has no such cost.

## Usage

```ts
import { TimeSlicer } from "shared/solutions/TimeSlicer";

const slicer = new TimeSlicer(4, os.clock());

RunService.Heartbeat.Connect(() => {
	const [slice, elapsed] = slicer.step(os.clock());
	const [first, last] = slicer.range(slice, bladeCount);
	for (const i of $range(first, last)) updateBlade(i, elapsed);
});
```

Items added or removed with swap-remove in the middle of a cycle can be skipped or updated twice in that cycle. That is harmless for visual effects; for gameplay state, apply adds and removes at the start of a cycle (when `slice === 1`).
