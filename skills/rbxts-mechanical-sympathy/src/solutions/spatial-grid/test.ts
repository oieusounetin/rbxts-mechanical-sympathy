// Random inserts, moves and removes, including negative coordinates; every
// query is compared with a brute-force scan.
import { SpatialGrid } from "./SpatialGrid";

let seed = 777;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
}

const N = 300;
const grid = new SpatialGrid(8, 200); // ids past the capacity too
const present: LuaArray<boolean> = table.create(N, false);
const xs: LuaArray<number> = table.create(N, 0);
const zs: LuaArray<number> = table.create(N, 0);
const out: LuaArray<number> = [];

function check(x: number, z: number, radius: number) {
	const found = grid.queryRadius(x, z, radius, out);
	const seen = new Set<number>();
	for (const i of $range(1, found)) {
		const id = out[i];
		assert(!seen.has(id), "an id was reported twice");
		seen.add(id);
		assert(present[id], "reported an absent id");
		const dx = xs[id] - x;
		const dz = zs[id] - z;
		assert(dx * dx + dz * dz <= radius * radius, "reported an id out of range");
	}
	let expected = 0;
	for (const id of $range(1, N)) {
		if (!present[id]) continue;
		const dx = xs[id] - x;
		const dz = zs[id] - z;
		if (dx * dx + dz * dz <= radius * radius) {
			expected++;
			assert(seen.has(id), "missed an id in range");
		}
	}
	assert(found === expected, "count of found ids");
}

for (const step of $range(1, 4000)) {
	const id = math.floor(random() * N) + 1;
	const roll = random();
	if (roll < 0.15) {
		grid.remove(id);
		present[id] = false;
	} else if (roll < 0.6) {
		const x = (random() - 0.5) * 400;
		const z = (random() - 0.5) * 400;
		grid.insert(id, x, z);
		present[id] = true;
		xs[id] = x;
		zs[id] = z;
	} else if (present[id]) {
		const x = xs[id] + (random() - 0.5) * 20;
		const z = zs[id] + (random() - 0.5) * 20;
		grid.move(id, x, z);
		xs[id] = x;
		zs[id] = z;
	}
	if (step % 10 === 0) check((random() - 0.5) * 400, (random() - 0.5) * 400, random() * 40);
}

let count = 0;
for (const id of $range(1, N)) if (present[id]) count++;
assert(grid.size() === count, "size");
check(0, 0, 1000);
