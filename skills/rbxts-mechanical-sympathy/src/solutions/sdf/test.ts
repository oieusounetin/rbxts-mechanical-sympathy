// Distances at known points, normals against finite differences, smooth union bounds,
// and the batch push-outs leaving every point at least margin away.
import * as Sdf from "./Sdf";

function near(a: number, b: number, tolerance = 1e-6) {
	return math.abs(a - b) <= tolerance;
}
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const zero = Vector3.zero;

// Known distances.
assert(near(Sdf.sphere(v(3, 4, 0), zero, 2), 3));
assert(near(Sdf.sphere(zero, zero, 2), -2));
assert(near(Sdf.capsule(v(0, 5, 3), v(0, 0, 0), v(0, 10, 0), 1), 2));
assert(near(Sdf.capsule(v(0, 14, 0), v(0, 0, 0), v(0, 10, 0), 1), 3), "past the end cap");
assert(near(Sdf.capsule(zero, zero, zero, 1), -1), "a zero-length capsule is a sphere");
assert(near(Sdf.box(v(3, 0, 0), zero, v(1, 2, 3)), 2), "face");
assert(near(Sdf.box(v(2, 3, 0), zero, v(1, 2, 3)), math.sqrt(2)), "edge");
assert(near(Sdf.box(v(0.5, 0, 0), zero, v(1, 2, 3)), -0.5), "inside");

// An oriented box rotated 90 degrees about Y equals the axis-aligned box with X and Z swapped.
for (const p of [v(3, 1, 0.5), v(-0.2, 0.1, 0.3), v(5, -4, 2)]) {
	const swapped = v(-p.Z, p.Y, p.X);
	assert(near(Sdf.orientedBox(p, zero, v(0, 0, -1), v(0, 1, 0), v(1, 0, 0), v(1, 2, 3)), Sdf.box(swapped, zero, v(1, 2, 3))));
}

// Normals agree with the gradient by central differences. vector components are
// 32-bit floats, so the step and the tolerance are coarse.
function gradient(f: (q: Vector3) => number, p: Vector3) {
	const h = 1e-3;
	return v(
		(f(p.add(v(h, 0, 0))) - f(p.sub(v(h, 0, 0)))) / (2 * h),
		(f(p.add(v(0, h, 0))) - f(p.sub(v(0, h, 0)))) / (2 * h),
		(f(p.add(v(0, 0, h))) - f(p.sub(v(0, 0, h)))) / (2 * h),
	);
}

let seed = 3;
function random() {
	seed = (seed * 1103515245 + 12345) % 2147483648;
	return (seed / 2147483648) * 8 - 4;
}

const a = v(-1, 0, 0.5);
const b = v(2, 1, -0.5);
const half = v(1, 1.5, 0.75);
for (const _ of $range(1, 200)) {
	const p = v(random(), random(), random());
	let g = gradient((q) => Sdf.sphere(q, a, 1), p);
	assert(g.sub(Sdf.sphereNormal(p, a)).Magnitude < 1e-2, "sphere normal");
	g = gradient((q) => Sdf.capsule(q, a, b, 0.5), p);
	assert(g.sub(Sdf.capsuleNormal(p, a, b)).Magnitude < 1e-2, "capsule normal");
	const q = p.Abs().sub(half);
	const inside = math.max(q.X, q.Y, q.Z) < 0;
	const sorted = [q.X, q.Y, q.Z];
	sorted.sort();
	if (!inside || sorted[2] - sorted[1] > 1e-2) {
		// skip points where two faces tie
		g = gradient((r) => Sdf.box(r, zero, half), p);
		assert(g.sub(Sdf.boxNormal(p, zero, half)).Magnitude < 1e-2, "box normal");
	}
}

// Smooth union: never above the plain union, equal to it when far apart.
for (const _ of $range(1, 200)) {
	const d1 = random();
	const d2 = random();
	const k = math.abs(random()) + 0.1;
	const s = Sdf.smoothUnion(d1, d2, k);
	assert(s <= math.min(d1, d2) + 1e-12);
	if (math.abs(d1 - d2) >= k) assert(s === math.min(d1, d2));
}

// Batch push-outs: afterwards no point is closer than the margin.
const points: LuaArray<Vector3> = table.create(500, zero);
for (const i of $range(1, 500)) points[i] = v(random(), random() * 0.5, random());
const starts = [v(-2, 0, -2), v(2, 0, 1)];
const ends = [v(-1, 0, 2), v(2, 2, 1)];
const radii = [0.6, 0.4];
assert(Sdf.pushOutOfCapsules(points, 500, starts, ends, radii, 0.25) > 0, "some points were inside");
for (const i of $range(1, 500)) {
	const p = points[i];
	for (const k of $range(0, 1)) assert(Sdf.capsule(p, starts[k], ends[k], radii[k]) >= 0.25 - 1e-5, "pushed out of the capsules");
}
const centers = [v(0, 0, 0), v(-3, 0, 3)];
const sphereRadii = [1, 0.5];
Sdf.pushOutOfSpheres(points, 500, centers, sphereRadii, 0.1);
for (const i of $range(1, 500)) {
	const p = points[i];
	for (const k of $range(0, 1)) assert(Sdf.sphere(p, centers[k], sphereRadii[k]) >= 0.1 - 1e-5, "pushed out of the spheres");
}
