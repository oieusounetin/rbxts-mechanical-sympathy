/**
 * Bench: A/B timing inside Studio, ported from luau-mechanical-sympathy's Bench.luau (v0.2.0).
 * Give it two or more functions, each taking a count and doing its work that many times,
 * and it tells you which one is faster and how sure it is.
 *
 *     Bench.report(Bench.compare({
 *         floor: (count) => { for (const _ of $range(1, count)) sink = math.floor(x); },
 *         idiv: (count) => { for (const _ of $range(1, count)) sink = x.idiv(1); },
 *     }));
 *
 * Run it in a local place, not in a Team Create session. Candidates run as the roblox-ts
 * output they compile to, so this measures exactly what the game will run.
 */

export type Candidate = (count: number) => void;

export interface Options {
	rounds: number;
	targetSeconds: number;
	maxCount: number;
	resamples: number;
	/** Wait a frame between rounds, so rounds do not share one frame's GC and scheduler state. */
	yield: boolean;
	frameHz: number;
	seed: number;
}

export type Verdict = "SIGNIFICANTLY_FASTER" | "PROBABLY_FASTER" | "TIE";

export interface Row {
	name: string;
	nanoseconds: number;
	low: number;
	high: number;
	bytesPerCall: number;
	framePercent: number;
	count: number;
}

export interface PairResult {
	a: string;
	b: string;
	faster?: string;
	/** Median of b's time over a's, per round. */
	ratio: number;
	low: number;
	high: number;
	confidence: number;
	verdict: Verdict;
}

export interface Result {
	rows: Row[];
	pairs: PairResult[];
	rounds: number;
}

const DEFAULTS: Options = {
	rounds: 31,
	targetSeconds: 0.002,
	maxCount: 2 ** 24,
	resamples: 2000,
	yield: true,
	frameHz: 60,
	seed: 1,
};

const SIGNIFICANT_DIFFERENCE = 0.03;
const SIGNIFICANT_CONFIDENCE = 0.95;
const PROBABLE_CONFIDENCE = 0.75;

function sortedMedian(sorted: ReadonlyArray<number>) {
	const size = sorted.size();
	const half = size.idiv(2);
	return size % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) * 0.5;
}

function sortedQuantile(sorted: ReadonlyArray<number>, q: number) {
	const size = sorted.size();
	const index = math.clamp(q * (size - 1), 0, size - 1);
	const low = math.floor(index);
	const high = math.min(low + 1, size - 1);
	return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
}

function sorted(values: ReadonlyArray<number>) {
	const copy = [...values];
	copy.sort();
	return copy;
}

function round(value: number, scale: number) {
	return tostring(math.round(value * scale) / scale);
}

function pad(text: string, width: number) {
	const missing = width - text.size();
	return missing > 0 ? text + string.rep(" ", missing) : text;
}

function time(candidate: Candidate, count: number): LuaTuple<[seconds: number, kilobytes: number]> {
	const before = gcinfo();
	const start = os.clock();
	candidate(count);
	const elapsed = os.clock() - start;
	return $tuple(elapsed, math.max(gcinfo() - before, 0));
}

/** The smallest power-of-two count whose fastest of three runs takes targetSeconds. */
function calibrate(candidate: Candidate, settings: Options) {
	let count = 1;
	while (count < settings.maxCount) {
		const [a] = time(candidate, count);
		const [b] = time(candidate, count);
		const [c] = time(candidate, count);
		if (math.min(a, b, c) >= settings.targetSeconds) break;
		count *= 2;
	}
	return count;
}

function shuffle(order: number[], rng: Random) {
	for (const i of $range(order.size() - 1, 1, -1)) {
		const j = rng.NextInteger(0, i);
		const swap = order[i];
		order[i] = order[j];
		order[j] = swap;
	}
}

/** Bootstrap over the per-round ratios: the median ratio, its 95% interval and the confidence of the sign. */
function judge(ratios: ReadonlyArray<number>, settings: Options, rng: Random) {
	const size = ratios.size();
	const resamples = settings.resamples;
	const medians: number[] = table.create(resamples, 0);
	const sample: number[] = table.create(size, 0);
	let above = 0;
	for (const r of $range(0, resamples - 1)) {
		for (const i of $range(0, size - 1)) sample[i] = ratios[rng.NextInteger(0, size - 1)];
		sample.sort();
		const median = sortedMedian(sample);
		medians[r] = median;
		if (median > 1) above++;
	}
	medians.sort();

	const ratio = sortedMedian(sorted(ratios));
	const firstFaster = ratio > 1;
	const share = above / resamples;
	const confidence = firstFaster ? share : 1 - share;
	const verdict: Verdict =
		confidence >= SIGNIFICANT_CONFIDENCE && math.abs(ratio - 1) >= SIGNIFICANT_DIFFERENCE
			? "SIGNIFICANTLY_FASTER"
			: confidence >= PROBABLE_CONFIDENCE
				? "PROBABLY_FASTER"
				: "TIE";
	return {
		ratio,
		low: sortedQuantile(medians, 0.025),
		high: sortedQuantile(medians, 0.975),
		confidence,
		verdict,
		firstFaster,
	};
}

/** Times every candidate in shuffled, interleaved rounds and judges every pair. */
export function compare(candidates: Record<string, Candidate>, overrides: Partial<Options> = {}): Result {
	const settings: Options = { ...DEFAULTS, ...overrides };
	const rng = new Random(settings.seed);
	const rounds = settings.rounds;

	const names: string[] = [];
	for (const [name] of pairs(candidates)) names.push(name);
	names.sort();
	const size = names.size();

	const list: Candidate[] = [];
	const counts: number[] = [];
	const seconds: number[][] = [];
	const kilobytes: number[][] = [];
	const order: number[] = [];
	for (const i of $range(0, size - 1)) {
		const candidate = candidates[names[i]];
		candidate(1);
		list.push(candidate);
		order.push(i);
		counts.push(calibrate(candidate, settings));
		seconds.push(table.create(rounds, 0));
		kilobytes.push(table.create(rounds, 0));
	}

	for (const r of $range(0, rounds - 1)) {
		shuffle(order, rng);
		for (const i of order) {
			const count = counts[i];
			const [elapsed, grown] = time(list[i], count);
			seconds[i][r] = elapsed / count;
			kilobytes[i][r] = grown / count;
		}
		// Deliberate: one frame between rounds, so no round inherits another's GC debt.
		if (settings.yield) task.wait();
	}

	const frame = 1e9 / settings.frameHz;
	const rows: Row[] = [];
	for (const i of $range(0, size - 1)) {
		const times = sorted(seconds[i]);
		const perCall = sortedMedian(times) * 1e9;
		rows.push({
			name: names[i],
			nanoseconds: perCall,
			low: sortedQuantile(times, 0.1) * 1e9,
			high: sortedQuantile(times, 0.9) * 1e9,
			bytesPerCall: sortedQuantile(sorted(kilobytes[i]), 0.9) * 1024,
			framePercent: (perCall / frame) * 100,
			count: counts[i],
		});
	}

	const results: PairResult[] = [];
	const ratios: number[] = table.create(rounds, 0);
	for (const i of $range(0, size - 2)) {
		for (const j of $range(i + 1, size - 1)) {
			for (const r of $range(0, rounds - 1)) ratios[r] = seconds[j][r] / seconds[i][r];
			const verdict = judge(ratios, settings, rng);
			results.push({
				a: names[i],
				b: names[j],
				faster: verdict.verdict === "TIE" ? undefined : verdict.firstFaster ? names[i] : names[j],
				ratio: verdict.ratio,
				low: verdict.low,
				high: verdict.high,
				confidence: verdict.confidence,
				verdict: verdict.verdict,
			});
		}
	}

	rows.sort((a, b) => a.nanoseconds < b.nanoseconds);
	return { rows, pairs: results, rounds };
}

/** Turns a result into text: one line per candidate, then one per pair. */
export function format(data: Result): string {
	const lines: string[] = [];
	const best = data.rows.size() > 0 ? data.rows[0].nanoseconds : 1;
	for (const row of data.rows) {
		lines.push(
			`${pad(row.name, 28)}${pad(`${round(row.nanoseconds, 10)} ns`, 14)}x${pad(round(row.nanoseconds / best, 100), 6)}` +
				`[${round(row.low, 10)}, ${round(row.high, 10)}]  ${round(row.bytesPerCall, 1)} B/call  ` +
				`${round(row.framePercent, 1e4)}% frame`,
		);
	}
	for (const pair of data.pairs) {
		lines.push(
			`${pair.a} vs ${pair.b}: ${pair.verdict} ${pair.faster ?? "-"}  B/A ${round(pair.ratio, 1000)}` +
				`  95% CI [${round(pair.low, 1000)}, ${round(pair.high, 1000)}]  confidence ${round(pair.confidence * 100, 1)}%`,
		);
	}
	if (data.rows.size() > 1) {
		for (const row of data.rows) {
			if (row.bytesPerCall > 0) {
				lines.push(`note: ${row.name} allocates, and the GC work it leaves behind slows the others too. Time it alone to be sure.`);
			}
		}
	}
	return lines.join("\n");
}

/** Prints format(data) to the Output window. */
export function report(data: Result) {
	print(`\n${format(data)}`);
}
