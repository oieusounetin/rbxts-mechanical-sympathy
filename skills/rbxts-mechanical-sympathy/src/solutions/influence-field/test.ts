// Splats checked cell by cell against the formula, the strongest push winning, decay
// clearing cells and the active list matching the non-zero cells.
import { InfluenceField } from "./InfluenceField";

const field = new InfluenceField(-10, 20, 0.5, 40, 30); // 20 x 15 studs
type Source = [x: number, z: number, radius: number, power: number];

function expected(sources: Source[], cx: number, cz: number): LuaTuple<[number, number, number]> {
	let best = 0;
	let px = 0;
	let pz = 0;
	for (const [x, z, radius, power] of sources) {
		const dx = cx - x;
		const dz = cz - z;
		const d = math.sqrt(dx * dx + dz * dz);
		const push = power - (d * power) / radius;
		if (push > best) {
			best = push;
			px = d > 0 ? (dx / d) * push : 0;
			pz = d > 0 ? (dz / d) * push : 0;
		}
	}
	return $tuple(best, px, pz);
}

function checkActive() {
	const listed = new Set<number>();
	const cells = field.activeCells();
	for (const i of $range(1, field.activeCount())) listed.add(cells[i]);
	assert(listed.size() === field.activeCount(), "no cell listed twice");
	const [pushX, pushZ] = field.pushes();
	for (const cell of $range(1, 40 * 30)) {
		if (field.strengthAt(cell) !== 0) assert(listed.has(cell), "active cell is listed");
		else assert(!listed.has(cell) && pushX[cell] === 0 && pushZ[cell] === 0, "empty cell is clear");
	}
}

// Two overlapping sources, one partly outside the field, one exactly on a cell centre.
const sources: Source[] = [[-8.3, 21.1, 3, 1], [-6.25, 22.75, 2, 2], [9.5, 34.9, 4, 1]];
for (const [x, z, radius, power] of sources) field.splat(x, z, radius, power);
for (const cz of $range(0, 29)) {
	for (const cx of $range(0, 39)) {
		const x = -10 + (cx + 0.5) * 0.5;
		const z = 20 + (cz + 0.5) * 0.5;
		const cell = field.cellAt(x, z);
		assert(cell === cz * 40 + cx + 1, "cell numbering");
		const [s, px, pz] = expected(sources, x, z);
		assert(math.abs(field.strengthAt(cell) - s) < 1e-9, "strength");
		const [fx, fz] = field.sample(x, z);
		assert(math.abs(fx - px) < 1e-9 && math.abs(fz - pz) < 1e-9, "push");
	}
}
checkActive();
assert(field.cellAt(-10.01, 25) === 0 && field.cellAt(10, 25) === 0, "outside is cell 0");
const [ox, oz] = field.sample(100, 100);
assert(ox === 0 && oz === 0, "outside samples nothing");

// Decay: values shrink together and cells below the threshold are cleared.
const before = field.activeCount();
for (const _ of $range(1, 10)) {
	field.decay(0.8, 0.05);
	checkActive();
}
assert(field.activeCount() < before, "some cells were cleared");
for (const _ of $range(1, 100)) field.decay(0.8, 0.05);
assert(field.activeCount() === 0, "the field fades out completely");
checkActive();
