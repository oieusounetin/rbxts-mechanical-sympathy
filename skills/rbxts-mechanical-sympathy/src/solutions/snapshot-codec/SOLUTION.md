---
id: snapshot-codec
title: Entity snapshots packed into a buffer
summary: Id, position and yaw of many entities in 9 bytes each (u16 quantized positions, u8 yaw) for one remote call; plus octahedral unit vectors.
tags: [network, encoding, buffer, quantization]
module: SnapshotCodec.ts
test: test.ts
bench: bench.ts
original: snapshot-codec
---
# Entity snapshots packed into a buffer

A roblox-ts port of the upstream `snapshot-codec` solution from luau-mechanical-sympathy, within the model error of the Luau original on the same benchmark.

## When to use

- A server sending positions of many entities (NPCs, projectiles, vehicles) to clients several times per second.
- Any state replicated by your own code, where the receiver interpolates between snapshots.
- Saving positions compactly (building layouts, placed objects) in a DataStore, after converting the buffer to a string.

## When not to use

- A handful of entities, or state that changes rarely. Send plain values; Roblox already replicates Instance properties.
- Positions that need more than the quantization step (Size / 65,535; 0.016 studs over a 1,024-stud area). Use a smaller area per region, positions relative to a chunk, or `writef32`.
- Values the code reads every frame on the same machine. Packing is for the network and storage ([encoding.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/encoding.md)); decode once on receipt into arrays of `vector`.

## How it works

Each entity takes 9 bytes in a `buffer`: a u16 id, three u16 positions quantized inside a cube known to both sides, and a u8 yaw (1/256 turn). The rounding and clamping of the three axes happen at once with `vector.floor(vector.clamp(...))`. Inputs and outputs are `LuaArray`s indexed from 1, so the loops have no index arithmetic. `encodeDirection` and `decodeDirection` pack a unit vector into two u16 (octahedral encoding).

## Cost

From `lms-ts` (interpreter, the calibration machine): the same workload as the upstream `bench.luau`, written in roblox-ts, costs **1.00x** the Luau version (4.20 M against 4.18 M VM cycles; verdict TIE ±14%). That is 23 µs per tick to encode and decode 100 entities.

The upstream measurements below were taken on the Luau module; with the cycle counts within the model error, they carry over.

From `lms`, `bench.luau` (upstream): encoding and decoding a snapshot of 100 entities takes 23 µs, about 0.12 µs per entity each way. At 20 snapshots per second that is under 0.5 ms per second of CPU, and the payload is 902 bytes. Measured in Studio, writing a position as three `writef32` cost 59 ns per entity and as three quantized `writeu16` 90 ns ([encoding.md](../../../tools/upstream/skills/luau-mechanical-sympathy/references/encoding.md)); quantizing halves the bytes for a few tens of nanoseconds.

## Usage

```ts
import { SnapshotCodec, snapshotFit } from "shared/solutions/SnapshotCodec";

const codec = new SnapshotCodec(new Vector3(-512, -50, -512), 1024); // same on server and client

// server, each network tick
const max = snapshotFit(900); // UnreliableRemoteEvent drops payloads over 1,000 bytes
remote.FireAllClients(codec.encode(ids, positions, yaws, 1, math.min(count, max)));

// client
remote.OnClientEvent.Connect((data: buffer) => {
	const n = codec.decode(data, ids, positions, yaws);
	for (const i of $range(1, n)) applySnapshot(ids[i], positions[i], yaws[i]);
});
```

The client must still check what it receives: decode asserts the length, but the ids and values are whatever the sender wrote.
