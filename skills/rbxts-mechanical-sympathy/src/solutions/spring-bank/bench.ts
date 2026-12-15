// Same workload as upstream spring-bank/bench.luau: 2,000 springs (3D) stepped every frame
// with a varying frame time. lms-ts score src/solutions/spring-bank/bench.ts --per 60
import { SpringBank } from "./SpringBank";

const N = 2000;
const bank = new SpringBank(N, 2, 0.4);
for (const i of $range(1, N)) bank.add(new Vector3(i % 7, 0, i % 5), Vector3.zero);

const frameTimes: LuaArray<number> = table.create(60, 1 / 60);
frameTimes[20] = 1 / 20; // one long frame
for (const frame of $range(1, 60)) bank.step(frameTimes[frame]);
