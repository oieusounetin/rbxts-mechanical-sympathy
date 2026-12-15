// Same workload as upstream sparse-set/bench.luau: 10,000 items, about 500 active; each frame
// 20 items wake up and the 20 woken 25 frames ago settle, then the active ones are updated.
// lms-ts score src/solutions/sparse-set/bench.ts --per 1000
import { SparseSet } from "./SparseSet";

const N = 10000;
const active = new SparseSet(N);
const value: LuaArray<number> = table.create(N, 0);
const ring: LuaArray<number> = table.create(500, 0); // ids woken in the last 25 frames
let cursor = 0;

let seed = 1;
for (const _ of $range(1, 1000)) {
	for (const _ of $range(1, 20)) {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		cursor = (cursor % 500) + 1;
		if (ring[cursor] !== 0) active.remove(ring[cursor]);
		ring[cursor] = (seed % N) + 1;
		active.add(ring[cursor]);
	}
	const dense = active.dense;
	for (const i of $range(1, active.size())) {
		const id = dense[i];
		value[id] = value[id] * 0.9 + 1;
	}
}
