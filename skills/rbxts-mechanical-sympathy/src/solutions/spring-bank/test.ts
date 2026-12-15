// The closed form against a very fine numerical integration, for bouncy, critical,
// slow and undamped springs; two steps of a and b against one step of a + b; and a
// huge step that must stay finite and settle.
import { SpringBank } from "./SpringBank";

function close(a: Vector3, b: Vector3, tolerance: number) {
	return a.sub(b).Magnitude <= tolerance;
}

const cases: [frequency: number, damping: number][] = [[2, 0.3], [2, 1], [2, 1 + 2e-5], [1.5, 2.5], [3, 0]];

for (const [frequency, damping] of cases) {
	const start = new Vector3(1, -2, 0.5);
	const target = new Vector3(0.2, 0, -1);
	const velocity = new Vector3(3, 0, -2);

	// Reference: semi-implicit Euler with a tiny step.
	const omega = frequency * 2 * math.pi;
	let x = start;
	let v = velocity;
	const h = 1 / 200000;
	for (const _ of $range(1, 100000)) {
		v = v.add(x.sub(target).mul(-omega * omega).sub(v.mul(2 * damping * omega)).mul(h));
		x = x.add(v.mul(h));
	}

	const bank = new SpringBank(2, frequency, damping);
	const one = bank.add(start, target, velocity);
	const two = bank.add(start, target, velocity);

	// Spring one: one step of 0.5 s. Spring two: uneven steps that add up to 0.5 s.
	const [ee, ev, ve, vv] = bank.coefficients(0.5);
	const offset = start.sub(target);
	const position = target.add(offset.mul(ee)).add(velocity.mul(ev));
	const speed = offset.mul(ve).add(velocity.mul(vv));
	assert(close(position, x, 1e-3), "position matches the integration");
	assert(close(speed, v, 1e-2), "velocity matches the integration");

	bank.stepList(0.5, [one], 1); // a one-element LuaArray: index 1 is one
	for (const dt of [0.1, 0.0166, 0.2, 0.1834, 0.0]) bank.stepList(dt, [two], 1);
	assert(close(bank.positions[one], position, 1e-5), "stepList matches the coefficients");
	assert(close(bank.positions[one], bank.positions[two], 1e-5), "steps compose: a then b equals a + b");
	assert(close(bank.velocities[one], bank.velocities[two], 1e-4), "velocities compose");
}

// A huge step on a stiff spring stays finite and lands near the target.
const stiff = new SpringBank(1, 20, 0.5);
stiff.add(new Vector3(100, 0, 0), Vector3.zero);
stiff.step(5);
const p = stiff.positions[1];
assert(p.X === p.X && math.abs(p.X) < 1e-6, "stable for any step");

// step walks every spring.
const all = new SpringBank(4, 1, 1);
for (const i of $range(1, 4)) all.add(new Vector3(i, 0, 0), Vector3.zero);
all.step(0.25);
for (const i of $range(1, 4)) assert(math.abs(all.positions[i].X) < i, "every spring moved toward its target");
