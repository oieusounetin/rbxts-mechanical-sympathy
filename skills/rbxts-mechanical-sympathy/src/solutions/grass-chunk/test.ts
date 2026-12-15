// With a stand-in mesh: the geometry is built, a still chunk stays at rest and asleep, a pusher
// bends the nearby blades away from itself and wakes the chunk, and after it leaves every blade
// springs back and the chunk sleeps.
import { GrassChunk, GrassMesh } from "./GrassChunk";

const vertices = new Map<number, Vector3>();
let triangles = 0;
const fake: GrassMesh = {
	AddVertex(p) {
		const id = vertices.size() + 1;
		vertices.set(id, p);
		return id;
	},
	AddTriangle(a, b, c) {
		assert(vertices.has(a) && vertices.has(b) && vertices.has(c), "triangle uses existing vertices");
		triangles++;
		return triangles;
	},
	BatchSetValues(ids, values) {
		assert(ids.size() === values.size(), "BatchSetValues: ids and values arrays must be the same length");
		for (const i of $range(0, ids.size() - 1)) vertices.set(ids[i], values[i]);
	},
};

const N = 400;
const chunk = new GrassChunk(fake, new Vector3(100, 10, -40), 16, N, 7);
assert(vertices.size() === 3 * N && triangles === 2 * N, "three vertices and two faces per blade");
chunk.windAmplitude = 0;

function maxOffset() {
	let worst = 0;
	for (const i of $range(1, N)) worst = math.max(worst, vector.magnitude(chunk.tips[i].sub(chunk.rest[i])));
	return worst;
}

const none: Vector3[] = [];
const dt = 1 / 60;
let time = 0;
for (const _ of $range(1, 30)) {
	time += dt;
	chunk.update(time, dt, none);
}
assert(!chunk.isAwake() && maxOffset() < 1e-6, "a still chunk stays at rest and asleep");

// A pusher stands in the middle of the chunk for half a second.
const pusher = new Vector3(108, 10, -32);
for (const _ of $range(1, 30)) {
	time += dt;
	chunk.update(time, dt, [pusher]);
}
assert(chunk.isAwake(), "a pusher wakes the chunk");
let bent = 0;
let away = 0;
for (const i of $range(1, N)) {
	const rest = chunk.rest[i];
	const outward = new Vector3(rest.X - pusher.X, 0, rest.Z - pusher.Z);
	const distance = vector.magnitude(outward);
	if (distance > 0.5 && distance < 1.5) {
		bent++;
		if (vector.dot(chunk.tips[i].sub(rest), outward) > 0.05 * distance) away++;
	}
}
assert(bent > 0 && away / bent > 0.9, "blades near the pusher bend away from it");
assert(vertices.get(3) === chunk.tips[1], "the mesh holds the uploaded tips");

// The pusher leaves; within ten seconds everything is back and asleep.
for (const _ of $range(1, 600)) {
	time += dt;
	chunk.update(time, dt, none);
}
assert(!chunk.isAwake(), "the chunk falls asleep again");
assert(maxOffset() < 1e-6, "every blade is back at rest");

// A pusher far away does not wake the chunk.
for (const _ of $range(1, 10)) {
	time += dt;
	chunk.update(time, dt, [Vector3.zero]);
}
assert(!chunk.isAwake(), "far pushers are ignored");

// Wind moves the tips sideways only (and slightly down), without waking the chunk.
chunk.windAmplitude = 0.25;
chunk.update(time + 0.3, dt, none);
let sideways = 0;
for (const i of $range(1, N)) {
	const d = chunk.tips[i].sub(chunk.rest[i]);
	sideways = math.max(sideways, vector.magnitude(new Vector3(d.X, 0, d.Z)));
	assert(d.Y <= 0, "a swaying tip never rises");
}
assert(!chunk.isAwake() && sideways > 0.05 && sideways <= 0.25 + 1e-6, "wind sway");
