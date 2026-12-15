// Same workload as upstream spatial-grid/bench.luau: 1,000 agents in a 512 x 512 area;
// each frame every agent moves a little and looks for neighbours within 8 studs.
// lms-ts score src/solutions/spatial-grid/bench.ts --per 20
import { SpatialGrid } from "./SpatialGrid";

const N = 1000;
const grid = new SpatialGrid(8, N);
const xs: LuaArray<number> = table.create(N, 0);
const zs: LuaArray<number> = table.create(N, 0);
const vx: LuaArray<number> = table.create(N, 0);
const vz: LuaArray<number> = table.create(N, 0);
const out: LuaArray<number> = table.create(64, 0);

let seed = 42;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
}

for (const id of $range(1, N)) {
	xs[id] = random() * 512;
	zs[id] = random() * 512;
	vx[id] = random() - 0.5;
	vz[id] = random() - 0.5;
	grid.insert(id, xs[id], zs[id]);
}

let neighbours = 0;
for (const _ of $range(1, 20)) {
	for (const id of $range(1, N)) {
		const x = xs[id] + vx[id];
		const z = zs[id] + vz[id];
		xs[id] = x;
		zs[id] = z;
		grid.move(id, x, z);
	}
	for (const id of $range(1, N)) neighbours += grid.queryRadius(xs[id], zs[id], 8, out);
}
assert(neighbours > 0);
