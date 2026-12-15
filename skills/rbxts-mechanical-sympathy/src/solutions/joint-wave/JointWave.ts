const TAU = 2 * math.pi;

/**
 * Moves many parts by a formula (a sea of parts, swaying props, bobbing platforms)
 * through Motor6D.Transform: each part is jointed once to an anchored root, and each
 * frame only the joints' Transform is written. The engine applies all of them later,
 * in one parallel batch.
 *
 * Joint indexes are 1-based (src/types/lua-array.d.ts), in the order of the parts given.
 */
export class JointWave {
	amplitude = 1;
	wavelength = 24;
	speed = 8;
	private readonly parts: LuaArray<BasePart>;
	private readonly motors: LuaArray<Motor6D>;
	private readonly baseX: LuaArray<number>;
	private readonly baseZ: LuaArray<number>;
	private count = 0;

	/** Joints every part to root (which must be anchored) and unanchors the parts; they stay where they are. */
	constructor(root: BasePart, parts: ReadonlyArray<BasePart>) {
		const count = parts.size();
		this.parts = table.create(count);
		this.motors = table.create(count);
		this.baseX = table.create(count, 0);
		this.baseZ = table.create(count, 0);
		const rootFrame = root.CFrame;
		for (const part of parts) {
			const index = this.count + 1;
			this.count = index;
			const offset = rootFrame.ToObjectSpace(part.CFrame);
			const translation = new CFrame(offset.Position);
			const motor = new Instance("Motor6D");
			motor.Name = "JointWave";
			motor.Part0 = root;
			motor.Part1 = part;
			// C0 carries the position and C1 the rotation, so Transform moves along the root's axes.
			motor.C0 = translation;
			motor.C1 = offset.Inverse().mul(translation);
			motor.Parent = part;
			part.Anchored = false;
			this.parts[index] = part;
			this.motors[index] = motor;
			this.baseX[index] = offset.Position.X;
			this.baseZ[index] = offset.Position.Z;
		}
	}

	size(): number {
		return this.count;
	}

	motorAt(index: number): Motor6D {
		return this.motors[index];
	}

	/** The part's offset from the root along X and Z, which the wave is a function of. */
	baseAt(index: number): LuaTuple<[x: number, z: number]> {
		return $tuple(this.baseX[index], this.baseZ[index]);
	}

	/**
	 * Writes the wave height at time (seconds) to joints first .. last (default all). The wave is a
	 * pure function of position and time, so any subset can be updated on any frame.
	 */
	update(time: number, first = 1, last = this.count) {
		const wavenumber = TAU / this.wavelength;
		const phase = time * this.speed * wavenumber;
		const amplitude = this.amplitude;
		const motors = this.motors;
		const baseX = this.baseX;
		const baseZ = this.baseZ;
		for (const index of $range(first, last)) {
			const height =
				amplitude *
				(math.sin(baseX[index] * wavenumber - phase) + 0.5 * math.sin(baseZ[index] * wavenumber * 0.7 + phase * 1.3));
			motors[index].Transform = new CFrame(0, height, 0);
		}
	}

	/** Writes transforms[i] to joint i for every joint, for formulas other than the wave. */
	write(transforms: ReadonlyLuaArray<CFrame>) {
		const motors = this.motors;
		for (const index of $range(1, this.count)) motors[index].Transform = transforms[index];
	}

	/** Removes the joints and anchors the parts where they are. */
	destroy() {
		const motors = this.motors;
		for (const index of $range(1, this.count)) {
			const part = this.parts[index];
			const placement = part.CFrame;
			motors[index].Destroy();
			part.Anchored = true;
			part.CFrame = placement;
		}
		table.clear(motors);
		table.clear(this.parts);
		this.count = 0;
	}
}
