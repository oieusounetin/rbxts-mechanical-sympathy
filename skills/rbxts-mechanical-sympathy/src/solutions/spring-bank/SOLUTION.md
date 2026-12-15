---
id: spring-bank
title: Bank of springs solved in closed form
summary: Thousands of damped 3D springs sharing one frequency and damping; exact and stable for any frame time, at the cost of an Euler step.
tags: [numeric, spring, animation, simulation]
module: SpringBank.ts
test: test.ts
bench: bench.ts
original: spring-bank
---
# Bank of springs solved in closed form

A roblox-ts port of the upstream `spring-bank` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- Many things that should follow a target with a springy feel: grass blades bending away from players, foliage, hanging props, UI elements, camera offsets, secondary motion on many parts.
- Frame times that vary. The solution is exact for any `dt`, so a long frame cannot make the springs explode, and no clamping of `dt` is needed.
- 3D motion: positions and velocities are `Vector3` values (the native vector type), so three axes cost about as much as one.

## When not to use

- Every spring needs its own frequency or damping. The coefficients then cost an `exp` and a `cos` and `sin` per spring per frame; group springs by parameters into several banks, or quantize the parameters into a few groups.
- Springs coupled to each other (a rope, cloth, a chain of segments). Each spring here only sees its own target. Use Verlet with constraints ([numeric.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/numeric.md)).
- Forces other than the spring and damping (gravity, wind as a force). Fold a constant force into the target (the spring settles at `target + force / omega^2`), or integrate numerically.

## How it works

`springCoefficients(omega, zeta, dt)` solves the damped spring equation once per step and returns four numbers (a `LuaTuple`, so no table): the new offset and velocity are `ee * e + ev * v` and `ve * e + vv * v`. The bank keeps `positions`, `velocities` and `targets` as public `LuaArray<Vector3>`s indexed by spring (1-based), and `step` or `stepList` apply the four coefficients to each spring with vector arithmetic. It is exact for any `dt`, so a long frame never explodes.

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.00x** the Luau version (5.98 M against 5.96 M VM cycles; verdict TIE ±10%). That is 0.11 ms per frame for 2,000 springs.

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms`, `bench.luau` (upstream): 2,000 vector springs per frame, 111 µs, about 56 ns per spring. A semi-implicit Euler loop doing the same work took 119 µs: the closed form costs the same per spring. The difference is stability. Semi-implicit Euler on a spring becomes unstable when `omega * dt` passes about 2: for a 10 Hz spring, one frame longer than 32 ms. The closed form has no such limit, and its result does not depend on the frame rate.

The coefficients cost one `exp`, one `cos`, one `sin` and one `sqrt` per bank per step: nothing next to the loop.

## Usage

```ts
import { SpringBank } from "shared/solutions/SpringBank";

const bank = new SpringBank(count, 2, 0.4); // 2 oscillations per second, bouncy
const index = bank.add(Vector3.zero, Vector3.zero);

bank.targets[index] = pushFromPlayer;  // move the goal
bank.step(dt);                          // every frame
const bend = bank.positions[index];

// only the springs that are moving: a SparseSet's dense array is an activity list
bank.stepList(dt, active.dense, active.size());
```
