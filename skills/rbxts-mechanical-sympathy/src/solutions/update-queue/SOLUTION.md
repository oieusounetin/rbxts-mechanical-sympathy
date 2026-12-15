---
id: update-queue
title: Priority queue for updating the most urgent items first
summary: A binary max-heap of ids whose priorities can change; pop the items that most need an update until the frame's budget is spent.
tags: [time, scheduling, heap, priority]
module: UpdateQueue.ts
test: test.ts
bench: bench.ts
original: update-queue
---
# Priority queue for updating the most urgent items first

A roblox-ts port of the upstream `update-queue` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Updating a fixed number of items per frame, chosen by how wrong their current state is: distant NPCs whose pathing is stale, level-of-detail decisions, network entities to send this tick, shadows or reflections to refresh, AI agents to rethink.
- Priorities that change for a few items per frame, such as when something moves or time passes for an item that was skipped.
- A strict per-frame budget with very uneven importance between items.

## When not to use

- Every item changes about the same amount per frame. A round-robin [time-slicer](../time-slicer/SOLUTION.md) is simpler and gives every item a known update rate.
- Priorities that change for almost every item every frame. Each change costs a sift; a full sort once per frame, or a few fixed tiers, may be cheaper.
- Ordering by a time (timers, scheduled events): a heap keyed by the due time works, but `task.delay` already does it in the engine.

## How it works

A binary max-heap of ids in a `LuaArray`, with each id's heap position tracked in another, so `push` on a queued id raises or lowers its priority in place in O(log n). `pop` returns `[id, key]` as a `LuaTuple`, or nothing when the queue is empty. Ids and heap positions are 1-based; the parent of `i` is `i.idiv(2)`, which compiles to Luau's `//`.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.05x** the Luau version (5.53 M against 5.28 M VM cycles; verdict TIE ±13%). That is 0.10 ms per frame (200 priority changes, 50 pops).

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms`, `bench.luau` (upstream): 2,000 items, 200 priority changes and 50 updates per frame. 99 µs per frame, about 0.3 µs per heap operation at this size (11 levels). Sorting all 2,000 items by priority every frame and taking the first 50 took 546 µs.

Each operation walks at most `log2(n)` levels, and each level reads a few arrays. The comparisons depend on the data, so they mispredict often (`lms` flags it); that is normal for a heap.

## Usage

```ts
import { UpdateQueue } from "shared/solutions/UpdateQueue";

const queue = new UpdateQueue(npcCount);
for (const id of $range(1, npcCount)) queue.push(id, 0);

// each frame
for (const id of moved) queue.push(id, urgency(id));
for (const _ of $range(1, budget)) {
	const [id] = queue.pop();
	if (id === undefined) break;
	updateNpc(id);
	queue.push(id, 0);
}
```
