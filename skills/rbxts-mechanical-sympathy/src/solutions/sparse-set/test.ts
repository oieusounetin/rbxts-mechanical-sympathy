// Random adds and removes, checked against a plain table after every step.
import { SparseSet } from "./SparseSet";

let seed = 12345;
function nextInt(n: number) {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return (seed % n) + 1;
}

const set = new SparseSet(64);
const reference = new Set<number>();
const payload: LuaArray<number> = table.create(64, 0); // a parallel array moved with the members

for (const _ of $range(1, 3000)) {
	const id = nextInt(100); // past the capacity too
	if (nextInt(3) === 1) {
		const [hole, last] = set.remove(id);
		assert((hole !== undefined) === reference.has(id), "remove result");
		if (hole !== undefined && last !== undefined) {
			payload[hole] = payload[last];
			payload[last] = 0;
		}
		reference.delete(id);
	} else {
		const position = set.add(id);
		assert((position !== undefined) === !reference.has(id), "add result");
		if (position !== undefined) payload[position] = id * 10;
		reference.add(id);
	}

	assert(set.size() === reference.size(), "size");
	for (const i of $range(1, set.size())) {
		const member = set.dense[i];
		assert(reference.has(member), "dense holds a non-member");
		assert(set.positionOf(member) === i, "position");
		assert(payload[i] === member * 10, "payload followed its member");
	}
	assert(set.has(id) === reference.has(id), "has");
}

set.clear();
assert(set.size() === 0);
for (const id of $range(1, 100)) assert(!set.has(id), "clear");
