---
id: sparse-set
title: Sparse set for active and dirty lists
summary: A set of integer ids with O(1) add, remove and membership, walked as a dense array; the base of activity lists.
tags: [data, activity, ecs, set]
module: SparseSet.ts
test: test.ts
bench: bench.ts
original: sparse-set
---
# Sparse set for active and dirty lists

A roblox-ts port of the upstream `sparse-set` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- An activity list: the few items of a large world that need work this frame (springs that are still moving, chunks near a player, NPCs in combat). The per-frame loop walks only the members, so the cost follows activity, not world size.
- A dirty list without duplicates: mark an item every time it changes, then process each marked item once.
- The storage of an ECS-style component: keep the component's fields in arrays parallel to `dense` and move them when `remove` reports a move.

## When not to use

- Almost every item is active almost every frame. Then a plain loop over all items is as fast and simpler.
- The ids are not small integers. Map them to dense integer ids first (an id allocator with a free list), or use a hash set (`set[key] = true`) when the set is small.
- The order of the members matters. Removal reorders them.

## How it works

Two `LuaArray`s: `dense` holds the members packed at `1 .. size()`, and a private slot array holds each member's position in `dense` (0 when absent). `add` appends; `remove` moves the last member into the hole and returns `[hole, last]`, so arrays kept parallel to `dense` can move the same way. `clear` touches only the members. Nothing allocates once the arrays have reached their size.

Ids and positions are 1-based `LuaArray` indexes, so every access compiles to a raw `t[i]`. With TS arrays the same set and benchmark cost 8 to 18% more, all of it roblox-ts's `+ 1` on each index.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.00x** the Luau version (9.97 M against 9.97 M VM cycles; verdict TIE ±14%). That is 11 µs per frame (1,000 frames).

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms` (interpreter, desktop CPU):

- `add` or `remove` through the method call: about 85 ns each.
- The workload in `bench.luau` (upstream), 10,000 items with about 500 active, 20 waking up and 20 settling per frame, plus a small update of every active item: 11 µs per frame. The same work with a boolean per item and a loop over all 10,000 (`for id, on in flag`) took 93 µs, 8× more. The gap grows with the size of the world and shrinks as the active share approaches 100%.

## Usage

```ts
import { SparseSet } from "shared/solutions/SparseSet";

const active = new SparseSet(bladeCount);

// when something disturbs blade i (1-based)
active.add(i);

// each frame; backwards, so removing the current member does not skip the one moved into its place
const dense = active.dense;
for (const k of $range(active.size(), 1, -1)) {
	const i = dense[k];
	stepSpring(i, dt);
	if (isSettled(i)) active.remove(i);
}
```

In a loop that adds or removes thousands of members per frame, the method call is a large part of the cost; copy the few lines of `add` or `remove` into the loop.
