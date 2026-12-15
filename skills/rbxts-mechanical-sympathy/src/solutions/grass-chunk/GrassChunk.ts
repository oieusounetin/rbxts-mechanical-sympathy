import { InfluenceField } from "../influence-field/InfluenceField";
import { MeshBatch, VertexWriter } from "../mesh-batch/MeshBatch";
import { SpringBank } from "../spring-bank/SpringBank";

const BLADE_HEIGHT = 2;
const BLADE_HALF_WIDTH = 0.08;
/** Oscillations per second. */
const SPRING_FREQUENCY = 1.2;
const SPRING_DAMPING = 0.35;
/** Per update. */
const FIELD_DECAY = 0.9;
const FIELD_THRESHOLD = 0.01;
/** Squared offset and speed under which a chunk sleeps. */
const SETTLED = 1e-4;
const UP = new Vector3(0, 1, 0);
const SAG = 0.5 / BLADE_HEIGHT;

/** The part of EditableMesh that GrassChunk uses; an EditableMesh fits it. */
export interface GrassMesh extends VertexWriter {
	AddVertex(p: Vector3): number;
	AddTriangle(vertexId0: number, vertexId1: number, vertexId2: number): number;
}

/**
 * One square chunk of interactive grass in one EditableMesh: blades sway in a stateless wind,
 * bend away from pushers (players) through an influence field and springs, and spring back.
 * Springs only run while something is pushing or still moving; a quiet chunk costs only the
 * wind and one upload. Blades are 1-based LuaArray indexes. Needs src/types/vector3-library.d.ts
 * and src/types/lua-array.d.ts.
 */
export class GrassChunk {
	windDirection = new Vector3(1, 0, 0.3);
	windAmplitude = 0.25;
	windSpeed = 2.2;
	pushRadius = 2.5;
	pushPower = 1.2;
	private readonly field: InfluenceField;
	private readonly springs: SpringBank;
	private readonly batch: MeshBatch;
	/** Tip of each blade at rest, 1 .. count. */
	readonly rest: ReadonlyLuaArray<Vector3>;
	/** Tip of each blade as last uploaded, 1 .. count. */
	readonly tips: ReadonlyLuaArray<Vector3>;
	private readonly tipView: LuaArray<Vector3>;
	private readonly cells: LuaArray<number>;
	private readonly phases: LuaArray<number>;
	private readonly count: number;
	private awake = false;
	private targetsClear = true;

	/**
	 * Fills mesh with count blades scattered over the square from origin to origin + (size, 0, size),
	 * size in whole studs. seed makes the scatter repeatable.
	 */
	constructor(
		mesh: GrassMesh,
		private readonly origin: Vector3,
		private readonly size: number,
		count: number,
		seed: number,
	) {
		const rng = new Random(seed);
		this.field = new InfluenceField(origin.X, origin.Z, 1, size, size);
		this.springs = new SpringBank(count, SPRING_FREQUENCY, SPRING_DAMPING);
		const rest: LuaArray<Vector3> = table.create(count, Vector3.zero);
		// The tips and their vertex ids are TS arrays because BatchSetValues takes arrays;
		// tipView is the same table, indexed from 1 in the loops.
		const tips: Vector3[] = table.create(count, Vector3.zero);
		const tipIds: number[] = table.create(count, 0);
		const tipView: LuaArray<Vector3> = tips;
		const idView: LuaArray<number> = tipIds;
		const cells: LuaArray<number> = table.create(count, 0);
		const phases: LuaArray<number> = table.create(count, 0);
		for (const index of $range(1, count)) {
			const x = origin.X + rng.NextNumber() * (size - 1e-6);
			const z = origin.Z + rng.NextNumber() * (size - 1e-6);
			const angle = rng.NextNumber() * math.pi;
			const side = new Vector3(math.cos(angle), 0, math.sin(angle)).mul(BLADE_HALF_WIDTH);
			const base = new Vector3(x, origin.Y, z);
			const tip = base.add(UP.mul(BLADE_HEIGHT * (0.7 + 0.6 * rng.NextNumber())));
			const left = mesh.AddVertex(base.sub(side));
			const right = mesh.AddVertex(base.add(side));
			const top = mesh.AddVertex(tip);
			mesh.AddTriangle(left, right, top);
			mesh.AddTriangle(right, left, top); // the back face, so the blade shows from both sides
			rest[index] = tip;
			tipView[index] = tip;
			idView[index] = top;
			cells[index] = this.field.cellAt(x, z);
			phases[index] = x * 0.35 + z * 0.21;
			this.springs.add(Vector3.zero, Vector3.zero);
		}
		this.count = count;
		this.rest = rest;
		this.tips = tips;
		this.tipView = tipView;
		this.cells = cells;
		this.phases = phases;
		this.batch = new MeshBatch(mesh, tipIds, tips);
	}

	isAwake(): boolean {
		return this.awake;
	}

	/**
	 * Advances the chunk to time (seconds), dt seconds after its last update, pushed by pushers
	 * (positions, usually player roots), and uploads the blade tips. Call it every frame for near
	 * chunks and less often for far ones, with the elapsed time.
	 */
	update(time: number, dt: number, pushers: ReadonlyArray<Vector3>) {
		const field = this.field;
		const origin = this.origin;
		const radius = this.pushRadius;
		const low = -radius;
		const high = this.size + radius;
		// Pushers write into the field; only those within reach of the chunk count.
		for (const p of pushers) {
			const x = p.X - origin.X;
			const z = p.Z - origin.Z;
			if (x > low && x < high && z > low && z < high) {
				field.splat(p.X, p.Z, radius, this.pushPower);
				this.awake = true;
			}
		}
		field.decay(FIELD_DECAY, FIELD_THRESHOLD);

		const rest = this.rest;
		const tips = this.tipView;
		const phases = this.phases;
		const wind = vector.normalize(this.windDirection).mul(this.windAmplitude);
		const clock = time * this.windSpeed;
		const count = this.count;
		if (this.awake) {
			const springs = this.springs;
			const bend = springs.positions;
			const velocity = springs.velocities;
			const pushing = field.activeCount() > 0;
			// The targets change only while the field holds something; once it empties they are zeroed once.
			if (pushing || !this.targetsClear) {
				const [pushX, pushZ] = field.pushes();
				const target = springs.targets;
				const cells = this.cells;
				for (const index of $range(1, count)) {
					const cell = cells[index];
					target[index] = new Vector3(pushX[cell], 0, pushZ[cell]);
				}
				this.targetsClear = !pushing;
			}
			springs.step(dt);
			for (const index of $range(1, count)) {
				const offset = bend[index].add(wind.mul(math.sin(clock + phases[index])));
				// Lower the tip as it bends, so the blade keeps roughly its length.
				tips[index] = rest[index].add(offset).sub(UP.mul(vector.dot(offset, offset) * SAG));
			}
			// Only a chunk nobody pushes can fall asleep, so only then look for the largest motion.
			if (!pushing) {
				let largest = 0;
				for (const index of $range(1, count)) {
					const offset = bend[index];
					const speed = velocity[index];
					largest = math.max(largest, vector.dot(offset, offset) + vector.dot(speed, speed));
				}
				if (largest < SETTLED) {
					this.awake = false;
					for (const index of $range(1, count)) springs.reset(index, Vector3.zero);
				}
			}
		} else {
			for (const index of $range(1, count)) {
				const offset = wind.mul(math.sin(clock + phases[index]));
				tips[index] = rest[index].add(offset).sub(UP.mul(vector.dot(offset, offset) * SAG));
			}
		}
		this.batch.flushAll();
	}
}
