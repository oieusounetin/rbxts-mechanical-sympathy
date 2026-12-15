// Round trips: positions within half a step per axis (clamped outside the area), yaws within
// half a step of 1/256 turn, sizes and ranges as documented, and unit vectors within the
// octahedral error.
import { decodeDirection, encodeDirection, SnapshotCodec, snapshotFit, snapshotSize } from "./SnapshotCodec";

let seed = 99;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return seed / 2147483648;
}

const origin = new Vector3(-512, -50, -512);
const size = 1024;
const codec = new SnapshotCodec(origin, size);
const step = size / 65535;

const N = 300;
const ids: LuaArray<number> = table.create(N, 0);
const positions: LuaArray<Vector3> = table.create(N, Vector3.zero);
const yaws: LuaArray<number> = table.create(N, 0);
for (const i of $range(1, N)) {
	ids[i] = (i * 211) % 65536;
	positions[i] = origin.add(new Vector3(random(), random(), random()).mul(size));
	yaws[i] = random() * 2 * math.pi;
}
positions[7] = new Vector3(10000, -10000, 0); // outside: clamped

let data = codec.encode(ids, positions, yaws, 11, 110);
assert(buffer.len(data) === snapshotSize(100), "size");
const outIds: LuaArray<number> = [];
const outPositions: LuaArray<Vector3> = [];
const outYaws: LuaArray<number> = [];
const count = codec.decode(data, outIds, outPositions, outYaws);
assert(count === 100);
let worstPosition = 0;
let worstYaw = 0;
for (const k of $range(1, count)) {
	const i = k + 10;
	assert(outIds[k] === ids[i], "id");
	const d = vector.abs(outPositions[k].sub(positions[i]));
	worstPosition = math.max(worstPosition, d.X, d.Y, d.Z);
	const turn = math.abs(outYaws[k] - yaws[i]) % (2 * math.pi);
	worstYaw = math.max(worstYaw, math.min(turn, 2 * math.pi - turn));
}
// Half a step, plus the 32-bit float rounding of positions near 512 studs (about 3e-5).
assert(worstPosition <= step / 2 + 1e-4, "position error");
assert(worstYaw <= math.pi / 256 + 1e-9, "yaw error");

// Clamping, and an empty range.
data = codec.encode(ids, positions, yaws, 7, 7);
codec.decode(data, outIds, outPositions, outYaws);
assert(math.abs(outPositions[1].X - (origin.X + size)) < 1e-3 && math.abs(outPositions[1].Y - origin.Y) < 1e-3, "clamped");
assert(codec.decode(codec.encode(ids, positions, yaws, 5, 4), outIds, outPositions, outYaws) === 0);
assert(snapshotFit(900) === 99 && snapshotSize(snapshotFit(900)) <= 900, "fit");

// Directions, including the axes and the folded lower hemisphere.
let worstAngle = 0;
const directions = [new Vector3(0, 1, 0), new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, -1)];
for (const _ of $range(1, 2000)) directions.push(vector.normalize(new Vector3(random() - 0.5, random() - 0.5, random() - 0.5)));
for (const d of directions) {
	const [a, b] = encodeDirection(d);
	assert(a >= 0 && a <= 65535 && b >= 0 && b <= 65535 && a % 1 === 0 && b % 1 === 0, "two u16");
	const back = decodeDirection(a, b);
	assert(math.abs(vector.magnitude(back) - 1) < 1e-5, "unit length");
	// The angle from the chord: acos of a 32-bit dot product cannot resolve angles this small.
	worstAngle = math.max(worstAngle, 2 * math.asin(vector.magnitude(back.sub(d)) / 2));
}
assert(math.deg(worstAngle) < 0.01, `direction error ${math.deg(worstAngle)}`);
