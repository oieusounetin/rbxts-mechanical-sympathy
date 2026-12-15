/**
 * Signed distance functions for spheres, capsules and boxes, their normals, smooth
 * union, and batch functions that push many points (grass tips, particles, rope
 * nodes) out of a few shapes.
 *
 * Needs src/types/vector3-library.d.ts: vector.dot and friends are builtins, about 2x
 * cheaper than X/Y/Z arithmetic and 2.8x cheaper than `.Dot()` / `.Magnitude`,
 * which go through the vector metatable (rbxts-codegen.md).
 */

const UP = new Vector3(0, 1, 0);
const dot = vector.dot;
const length = vector.magnitude;

function closestOnSegment(p: Vector3, a: Vector3, b: Vector3): Vector3 {
	const ab = b.sub(a);
	const squared = dot(ab, ab);
	const t = squared > 0 ? math.clamp(dot(p.sub(a), ab) / squared, 0, 1) : 0;
	return a.add(ab.mul(t));
}

function boxDistance(p: Vector3, center: Vector3, halfSize: Vector3) {
	const q = vector.abs(p.sub(center)).sub(halfSize);
	return vector.magnitude(vector.max(q, Vector3.zero)) + math.min(math.max(q.X, q.Y, q.Z), 0);
}

/** Distance from p to a sphere's surface, negative inside. */
export function sphere(p: Vector3, center: Vector3, radius: number) {
	return length(p.sub(center)) - radius;
}

/** Distance from p to a capsule (the segment a..b with a radius), negative inside. */
export function capsule(p: Vector3, a: Vector3, b: Vector3, radius: number) {
	return length(p.sub(closestOnSegment(p, a, b))) - radius;
}

/** Distance from p to an axis-aligned box, negative inside. */
export function box(p: Vector3, center: Vector3, halfSize: Vector3) {
	return boxDistance(p, center, halfSize);
}

/** Distance from p to a rotated box given by its centre and unit axes (a CFrame's RightVector, UpVector, LookVector). */
export function orientedBox(p: Vector3, center: Vector3, right: Vector3, up: Vector3, look: Vector3, halfSize: Vector3) {
	const d = p.sub(center);
	return boxDistance(new Vector3(dot(d, right), dot(d, up), dot(d, look)), Vector3.zero, halfSize);
}

/** Union of two distances with a rounded joint of width k (k > 0); equals math.min when they differ by k or more. */
export function smoothUnion(a: number, b: number, k: number) {
	const h = math.max(k - math.abs(a - b), 0) / k;
	return math.min(a, b) - h * h * k * 0.25;
}

function unitOr(d: Vector3, fallback: Vector3) {
	return length(d) > 0 ? vector.normalize(d) : fallback;
}

/** Outward unit normal of a sphere at p. */
export function sphereNormal(p: Vector3, center: Vector3) {
	return unitOr(p.sub(center), UP);
}

/** Outward unit normal of a capsule at p. */
export function capsuleNormal(p: Vector3, a: Vector3, b: Vector3) {
	return unitOr(p.sub(closestOnSegment(p, a, b)), UP);
}

/** Outward unit normal of an axis-aligned box at p: toward the nearest face inside, along the gradient outside. */
export function boxNormal(p: Vector3, center: Vector3, halfSize: Vector3): Vector3 {
	const d = p.sub(center);
	const q = vector.abs(d).sub(halfSize);
	if (q.X > 0 || q.Y > 0 || q.Z > 0) return vector.normalize(vector.max(q, Vector3.zero).mul(vector.sign(d)));
	if (q.X >= q.Y && q.X >= q.Z) return new Vector3(d.X < 0 ? -1 : 1, 0, 0);
	if (q.Y >= q.Z) return new Vector3(0, d.Y < 0 ? -1 : 1, 0);
	return new Vector3(0, 0, d.Z < 0 ? -1 : 1);
}

/**
 * Moves every point of points[1 .. count] that is closer than margin to a sphere
 * out to distance margin. Returns how many points moved.
 */
export function pushOutOfSpheres(
	points: LuaArray<Vector3>,
	count: number,
	centers: ReadonlyArray<Vector3>,
	radii: ReadonlyArray<number>,
	margin: number,
) {
	let moved = 0;
	for (const shape of $range(0, centers.size() - 1)) {
		const center = centers[shape];
		const reach = radii[shape] + margin;
		const reachSquared = reach * reach;
		for (const index of $range(1, count)) {
			const d = points[index].sub(center);
			const squared = dot(d, d);
			if (squared < reachSquared && squared > 0) {
				points[index] = center.add(d.mul(reach / math.sqrt(squared)));
				moved++;
			}
		}
	}
	return moved;
}

/**
 * Moves every point of points[1 .. count] that is closer than margin to a capsule
 * (segment starts[k]..ends[k] with radius radii[k]) out to distance margin. Returns how many moved.
 */
export function pushOutOfCapsules(
	points: LuaArray<Vector3>,
	count: number,
	starts: ReadonlyArray<Vector3>,
	ends: ReadonlyArray<Vector3>,
	radii: ReadonlyArray<number>,
	margin: number,
) {
	let moved = 0;
	for (const shape of $range(0, starts.size() - 1)) {
		const a = starts[shape];
		const ab = ends[shape].sub(a);
		const squaredLength = dot(ab, ab);
		const inverseLength = squaredLength > 0 ? 1 / squaredLength : 0;
		const reach = radii[shape] + margin;
		const reachSquared = reach * reach;
		// A sphere around the whole capsule rejects far points with one dot product.
		const middle = a.add(ab.mul(0.5));
		const bound = math.sqrt(squaredLength) * 0.5 + reach;
		const boundSquared = bound * bound;
		for (const index of $range(1, count)) {
			const p = points[index];
			const m = p.sub(middle);
			if (dot(m, m) >= boundSquared) continue;
			const t = math.clamp(dot(p.sub(a), ab) * inverseLength, 0, 1);
			const closest = a.add(ab.mul(t));
			const d = p.sub(closest);
			const squared = dot(d, d);
			if (squared < reachSquared && squared > 0) {
				points[index] = closest.add(d.mul(reach / math.sqrt(squared)));
				moved++;
			}
		}
	}
	return moved;
}
