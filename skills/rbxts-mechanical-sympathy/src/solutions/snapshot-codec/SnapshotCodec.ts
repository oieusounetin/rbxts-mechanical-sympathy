/** u16 entity count. */
const HEADER = 2;
/** u16 id, u16 x, u16 y, u16 z, u8 yaw. */
const ENTRY = 9;
const LEVELS = 65535;
const TAU = 2 * math.pi;
const YAW_SCALE = 256 / TAU;
const HALF = new Vector3(0.5, 0.5, 0.5);
const TOP = new Vector3(LEVELS, LEVELS, LEVELS);

function quantize(value: number) {
	return math.clamp(math.floor(value + 0.5), 0, LEVELS);
}

function signOf(value: number) {
	return value < 0 ? -1 : 1;
}

/** Bytes needed for count entities. */
export function snapshotSize(count: number) {
	return HEADER + count * ENTRY;
}

/** How many entities fit in bytes (use 900 for an UnreliableRemoteEvent, which drops payloads over 1,000 bytes). */
export function snapshotFit(bytes: number) {
	return math.max(math.floor((bytes - HEADER) / ENTRY), 0);
}

/**
 * Packs the state of many entities (id, position, yaw) into one buffer for a RemoteEvent or
 * UnreliableRemoteEvent: 9 bytes per entity, positions quantized to 16 bits per axis inside
 * a known area. Entities are 1-based LuaArray indexes. Needs src/types/vector3-library.d.ts
 * and src/types/lua-array.d.ts.
 */
export class SnapshotCodec {
	private readonly scale: number;
	private readonly step: number;

	/**
	 * Positions inside the cube from origin to origin + (size, size, size); positions outside are
	 * clamped to it. The step is size / 65535 (0.016 studs for 1,024 studs).
	 */
	constructor(
		private readonly origin: Vector3,
		size: number,
	) {
		this.scale = LEVELS / size;
		this.step = size / LEVELS;
	}

	/** Packs entities first .. last (inclusive) into a new buffer. Ids must be 0 .. 65535; yaws are in radians. */
	encode(
		ids: ReadonlyLuaArray<number>,
		positions: ReadonlyLuaArray<Vector3>,
		yaws: ReadonlyLuaArray<number>,
		first: number,
		last: number,
	) {
		const count = math.max(last - first + 1, 0);
		const data = buffer.create(HEADER + count * ENTRY);
		buffer.writeu16(data, 0, count);
		const origin = this.origin;
		const scale = this.scale;
		let offset = HEADER;
		for (const index of $range(first, last)) {
			// Round and clamp all three axes at once: two builtins for the whole vector.
			const q = vector.floor(vector.clamp(positions[index].sub(origin).mul(scale).add(HALF), Vector3.zero, TOP));
			buffer.writeu16(data, offset, ids[index]);
			buffer.writeu16(data, offset + 2, q.X);
			buffer.writeu16(data, offset + 4, q.Y);
			buffer.writeu16(data, offset + 6, q.Z);
			buffer.writeu8(data, offset + 8, math.floor(yaws[index] * YAW_SCALE + 0.5) % 256);
			offset += ENTRY;
		}
		return data;
	}

	/** Unpacks a buffer made by encode into outIds, outPositions and outYaws (1 .. n) and returns n. */
	decode(data: buffer, outIds: LuaArray<number>, outPositions: LuaArray<Vector3>, outYaws: LuaArray<number>): number {
		const count = buffer.readu16(data, 0);
		assert(buffer.len(data) >= HEADER + count * ENTRY, "snapshot is shorter than its count");
		const origin = this.origin;
		const step = this.step;
		let offset = HEADER;
		for (const index of $range(1, count)) {
			outIds[index] = buffer.readu16(data, offset);
			outPositions[index] = origin.add(
				new Vector3(buffer.readu16(data, offset + 2), buffer.readu16(data, offset + 4), buffer.readu16(data, offset + 6)).mul(step),
			);
			outYaws[index] = buffer.readu8(data, offset + 8) / YAW_SCALE;
			offset += ENTRY;
		}
		return count;
	}
}

/** Encodes a unit vector as two integers 0 .. 65535 (octahedral encoding, error at most 0.004 degrees). */
export function encodeDirection(direction: Vector3): LuaTuple<[a: number, b: number]> {
	const x = direction.X;
	const y = direction.Y;
	const z = direction.Z;
	const sum = math.abs(x) + math.abs(y) + math.abs(z);
	let u = x / sum;
	let v = z / sum;
	if (y < 0) {
		const foldedU = (1 - math.abs(v)) * signOf(u);
		v = (1 - math.abs(u)) * signOf(v);
		u = foldedU;
	}
	return $tuple(quantize((u + 1) * 0.5 * LEVELS), quantize((v + 1) * 0.5 * LEVELS));
}

/** Decodes two integers from encodeDirection into a unit vector. */
export function decodeDirection(a: number, b: number): Vector3 {
	const u = (a / LEVELS) * 2 - 1;
	const v = (b / LEVELS) * 2 - 1;
	const y = 1 - math.abs(u) - math.abs(v);
	if (y < 0) return vector.normalize(new Vector3((1 - math.abs(v)) * signOf(u), y, (1 - math.abs(u)) * signOf(v)));
	return vector.normalize(new Vector3(u, y, v));
}
