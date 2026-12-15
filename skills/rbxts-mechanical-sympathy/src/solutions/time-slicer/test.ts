// Every item runs exactly once per cycle, for contiguous and strided slices and for
// counts smaller than the slice count; elapsed time is per slice.
import { TimeSlicer } from "./TimeSlicer";

for (const slices of [1, 3, 4, 8]) {
	for (const count of [0, 1, 2, 7, 64, 1001]) {
		const slicer = new TimeSlicer(slices, 0);
		const contiguous: LuaArray<number> = table.create(count, 0);
		const strided: LuaArray<number> = table.create(count, 0);
		for (const frame of $range(1, slices * 2)) {
			const [slice] = slicer.step(frame);
			const [first, last] = slicer.range(slice, count);
			for (const i of $range(first, last)) contiguous[i] += 1;
			for (const i of $range(slice, count, slices)) strided[i] += 1;
		}
		for (const i of $range(1, count)) {
			assert(contiguous[i] === 2, "contiguous slices cover every item once per cycle");
			assert(strided[i] === 2, "strided slices cover every item once per cycle");
		}
	}
}

// Uneven frame times: each slice sees the time since its own last run.
const slicer = new TimeSlicer(4, 0);
const times = [0.016, 0.033, 0.05, 0.1, 0.116, 0.2, 0.25, 0.3];
const seen = new Map<number, number>();
for (const frame of $range(0, times.size() - 1)) {
	const now = times[frame];
	const [slice, elapsed] = slicer.step(now);
	assert(slice === (frame % 4) + 1, "slice order");
	const expected = now - (seen.get(slice) ?? 0);
	assert(math.abs(elapsed - expected) < 1e-12, "elapsed time per slice");
	seen.set(slice, now);
}
