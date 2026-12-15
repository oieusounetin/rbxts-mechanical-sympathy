// Same workload as upstream sdf/bench.luau: 8,000 grass tips in a 128 x 128 area pushed
// out of 4 player capsules per frame. lms-ts score src/solutions/sdf/bench.ts --per 30
import { pushOutOfCapsules } from "./Sdf";

const N = 8000;
let seed = 11;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
}

const rest: LuaArray<Vector3> = table.create(N, Vector3.zero);
const tips: LuaArray<Vector3> = table.create(N, Vector3.zero);
for (const i of $range(1, N)) rest[i] = new Vector3(random() * 128, 1, random() * 128);

const starts: Vector3[] = table.create(4, Vector3.zero);
const ends: Vector3[] = table.create(4, Vector3.zero);
const radii: number[] = table.create(4, 1);
let moved = 0;
for (const frame of $range(1, 30)) {
	for (const p of $range(1, 4)) {
		const x = (p * 31 + frame * 0.5) % 128;
		const z = (p * 57 + frame * 0.3) % 128;
		starts[p - 1] = new Vector3(x, 0, z);
		ends[p - 1] = new Vector3(x, 5, z);
	}
	table.move(rest, 1, N, 1, tips);
	moved += pushOutOfCapsules(tips, N, starts, ends, radii, 0.2);
}
assert(moved > 0);
