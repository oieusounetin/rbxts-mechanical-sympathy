// With the Roblox mock: the joints reproduce each part's placement, the wave writes the
// expected height, and a range update touches only that range.
import { JointWave } from "./JointWave";

function near(a: Vector3, b: Vector3) {
	return a.sub(b).Magnitude < 1e-4;
}

const root = new Instance("Part");
root.Anchored = true;
root.CFrame = new CFrame(10, 5, -3).mul(CFrame.Angles(0, 0.4, 0));
const parts: Part[] = [];
for (const i of $range(1, 12)) {
	const part = new Instance("Part");
	part.Anchored = true;
	part.CFrame = new CFrame(i * 2, 6, (i % 4) * 3).mul(CFrame.Angles(0.1 * i, 0.2, 0));
	parts.push(part);
}

const wave = new JointWave(root, parts);
assert(wave.size() === 12);
for (const i of $range(1, 12)) {
	const part = parts[i - 1];
	const motor = wave.motorAt(i);
	assert(motor.Part0 === root && motor.Part1 === part && motor.Parent === part);
	assert(part.Anchored === false);
	// Part1 = Part0 * C0 * Transform * C1:Inverse(); with no Transform it is where it was.
	const placed = root.CFrame.mul(motor.C0).mul(motor.C1.Inverse());
	assert(near(placed.Position, part.CFrame.Position), "joint keeps the placement");
	assert(near(placed.LookVector, part.CFrame.LookVector), "joint keeps the rotation");
}

wave.update(1.25);
const k = (2 * math.pi) / wave.wavelength;
for (const i of $range(1, 12)) {
	const [baseX, baseZ] = wave.baseAt(i);
	const expected =
		wave.amplitude * (math.sin(baseX * k - 1.25 * wave.speed * k) + 0.5 * math.sin(baseZ * k * 0.7 + 1.25 * wave.speed * k * 1.3));
	assert(near(wave.motorAt(i).Transform.Position, new Vector3(0, expected, 0)), "wave height");
}

// A range update leaves the other joints alone.
const before = wave.motorAt(1).Transform.Position;
wave.update(3, 5, 8);
assert(near(wave.motorAt(1).Transform.Position, before), "outside the range");
assert(!near(wave.motorAt(5).Transform.Position, Vector3.zero), "inside the range");

wave.destroy();
assert(wave.size() === 0 && parts[0].Anchored === true);
