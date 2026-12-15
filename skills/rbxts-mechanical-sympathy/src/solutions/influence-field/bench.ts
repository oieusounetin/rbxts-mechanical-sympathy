// Same workload as upstream influence-field/bench.luau: 8,192 grass blades in a 128 x 128
// area and 32 players walking through it. Each frame the players splat a 3-stud push into a
// 1-stud field, the field decays, and every blade reads its cell.
// lms-ts score src/solutions/influence-field/bench.ts --per 30
import { InfluenceField } from "./InfluenceField";

const BLADES = 8192;
const PLAYERS = 32;
const field = new InfluenceField(0, 0, 1, 128, 128);

let seed = 9;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
}

// Blades never move, so each one's cell is computed once.
const bladeCell: LuaArray<number> = table.create(BLADES, 0);
const bendX: LuaArray<number> = table.create(BLADES, 0);
const bendZ: LuaArray<number> = table.create(BLADES, 0);
for (const i of $range(1, BLADES)) bladeCell[i] = field.cellAt(random() * 128, random() * 128);

const px: LuaArray<number> = table.create(PLAYERS, 0);
const pz: LuaArray<number> = table.create(PLAYERS, 0);
const vx: LuaArray<number> = table.create(PLAYERS, 0);
const vz: LuaArray<number> = table.create(PLAYERS, 0);
for (const p of $range(1, PLAYERS)) {
	px[p] = random() * 128;
	pz[p] = random() * 128;
	vx[p] = (random() - 0.5) * 0.5;
	vz[p] = (random() - 0.5) * 0.5;
}

for (const _ of $range(1, 30)) {
	for (const p of $range(1, PLAYERS)) {
		px[p] = (px[p] + vx[p]) % 128;
		pz[p] = (pz[p] + vz[p]) % 128;
		field.splat(px[p], pz[p], 3, 1);
	}
	field.decay(0.9, 0.01);
	const [pushX, pushZ] = field.pushes();
	for (const i of $range(1, BLADES)) {
		const cell = bladeCell[i];
		bendX[i] = pushX[cell];
		bendZ[i] = pushZ[cell];
	}
}
