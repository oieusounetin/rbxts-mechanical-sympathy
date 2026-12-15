/**
 * Spreads a recurring job over several frames: each frame runs one slice of the
 * items, and every item runs once per cycle with the time since its slice last ran.
 */
export class TimeSlicer {
	private readonly slices: number;
	private readonly lastRun: LuaArray<number>;
	private frame = 0;

	/** now is the current time (os.clock()). */
	constructor(slices: number, now: number) {
		assert(slices >= 1 && slices % 1 === 0, "slices must be a positive integer");
		this.slices = slices;
		this.lastRun = table.create(slices, now);
	}

	/** Advances one frame. Returns the slice to run (1 .. slices) and the time since it last ran. */
	step(now: number): LuaTuple<[slice: number, elapsed: number]> {
		const slice = (this.frame % this.slices) + 1;
		this.frame++;
		const lastRun = this.lastRun;
		const elapsed = now - lastRun[slice];
		lastRun[slice] = now;
		return $tuple(slice, elapsed);
	}

	/** The items slice owns out of 1 .. count, inclusive; empty (first > last) when count < slices. */
	range(slice: number, count: number): LuaTuple<[first: number, last: number]> {
		const slices = this.slices;
		return $tuple(((slice - 1) * count).idiv(slices) + 1, (slice * count).idiv(slices));
	}
}
