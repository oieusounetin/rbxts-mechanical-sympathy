/** Damping ratios this close to 1 use the critical solution. */
const CRITICAL_BAND = 1e-4;
const TAU = 2 * math.pi;

export type Coefficients = LuaTuple<[ee: number, ev: number, ve: number, vv: number]>;

/** Offset e and velocity v after dt: e' = ee * e + ev * v, v' = ve * e + vv * v. */
export function springCoefficients(omega: number, zeta: number, dt: number): Coefficients {
	if (omega <= 0) return $tuple(1, dt, 0, 1);
	if (math.abs(zeta - 1) < CRITICAL_BAND) {
		const decay = math.exp(-omega * dt);
		return $tuple(decay * (1 + omega * dt), decay * dt, -decay * omega * omega * dt, decay * (1 - omega * dt));
	}
	if (zeta < 1) {
		const alpha = omega * zeta;
		const damped = omega * math.sqrt(1 - zeta * zeta);
		const decay = math.exp(-alpha * dt);
		const cos = math.cos(damped * dt);
		const sin = math.sin(damped * dt) / damped;
		return $tuple(decay * (cos + alpha * sin), decay * sin, -decay * omega * omega * sin, decay * (cos - alpha * sin));
	}
	const root = omega * math.sqrt(zeta * zeta - 1);
	const r1 = -omega * zeta + root;
	const r2 = -omega * zeta - root;
	const e1 = math.exp(r1 * dt);
	const e2 = math.exp(r2 * dt);
	const inverse = 1 / (r1 - r2);
	return $tuple(
		(r1 * e2 - r2 * e1) * inverse,
		(e1 - e2) * inverse,
		r1 * r2 * (e2 - e1) * inverse,
		(r1 * e1 - r2 * e2) * inverse,
	);
}

/**
 * Many damped springs that share one frequency and damping ratio, advanced with the
 * exact solution of the spring equation: a few vector multiply-adds per spring, and
 * stable for any time step.
 */
export class SpringBank {
	/**
	 * The springs' state as parallel arrays indexed by spring, 1 .. size(): read and write
	 * the elements freely (that is what a batch kernel needs).
	 */
	readonly positions: LuaArray<Vector3>;
	readonly velocities: LuaArray<Vector3>;
	readonly targets: LuaArray<Vector3>;
	private count = 0;
	private omega: number;
	private zeta: number;

	/**
	 * frequency is in oscillations per second; dampingRatio is 0 for no damping, below 1
	 * for a bouncy spring, 1 for the fastest return without overshoot, above 1 for a slow one.
	 */
	constructor(capacity: number, frequency: number, dampingRatio: number) {
		this.positions = table.create(capacity, Vector3.zero);
		this.velocities = table.create(capacity, Vector3.zero);
		this.targets = table.create(capacity, Vector3.zero);
		this.omega = frequency * TAU;
		this.zeta = dampingRatio;
	}

	size(): number {
		return this.count;
	}

	/** Adds a spring at position, pulled toward target, at rest unless given a velocity. Returns its index (from 1). */
	add(position: Vector3, target: Vector3, velocity = Vector3.zero): number {
		const index = this.count + 1;
		this.count = index;
		this.positions[index] = position;
		this.velocities[index] = velocity;
		this.targets[index] = target;
		return index;
	}

	/** Moves spring index to position at rest (a teleport, not a pull). */
	reset(index: number, position: Vector3) {
		this.positions[index] = position;
		this.velocities[index] = Vector3.zero;
	}

	setParameters(frequency: number, dampingRatio: number) {
		this.omega = frequency * TAU;
		this.zeta = dampingRatio;
	}

	/** Advances every spring by dt seconds. */
	step(dt: number) {
		const [ee, ev, ve, vv] = springCoefficients(this.omega, this.zeta, dt);
		const positions = this.positions;
		const velocities = this.velocities;
		const targets = this.targets;
		for (const index of $range(1, this.count)) {
			const goal = targets[index];
			const offset = positions[index].sub(goal);
			const speed = velocities[index];
			positions[index] = goal.add(offset.mul(ee)).add(speed.mul(ev));
			velocities[index] = offset.mul(ve).add(speed.mul(vv));
		}
	}

	/** Advances only the springs list[1 .. count] (an activity list, e.g. SparseSet.dense) by dt seconds. */
	stepList(dt: number, list: ReadonlyLuaArray<number>, count: number) {
		const [ee, ev, ve, vv] = springCoefficients(this.omega, this.zeta, dt);
		const positions = this.positions;
		const velocities = this.velocities;
		const targets = this.targets;
		for (const slot of $range(1, count)) {
			const index = list[slot];
			const goal = targets[index];
			const offset = positions[index].sub(goal);
			const speed = velocities[index];
			positions[index] = goal.add(offset.mul(ee)).add(speed.mul(ev));
			velocities[index] = offset.mul(ve).add(speed.mul(vv));
		}
	}

	/** The four coefficients for dt, for writing the update inline in another loop. */
	coefficients(dt: number): Coefficients {
		return springCoefficients(this.omega, this.zeta, dt);
	}
}
