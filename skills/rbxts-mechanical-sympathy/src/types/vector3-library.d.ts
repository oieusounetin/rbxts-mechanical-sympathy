/**
 * Lets the Luau `vector` library take and return Vector3.
 *
 * In Roblox, Vector3 values are Luau's native vector type, so `vector.dot(a, b)`
 * on two Vector3 is valid at runtime and compiles to a builtin (FASTCALL).
 * @rbxts/types declares the library only for its separate nominal `vector`
 * type; these overloads describe the same functions for Vector3. Nothing is
 * cast: the emitted code is a plain `vector.dot(a, b)`.
 *
 * Copy this file into any roblox-ts project that uses the solutions.
 */
declare namespace vector {
	function magnitude(vec: Vector3): number;
	function normalize(vec: Vector3): Vector3;
	function cross(vec1: Vector3, vec2: Vector3): Vector3;
	function dot(vec1: Vector3, vec2: Vector3): number;
	function floor(vec: Vector3): Vector3;
	function ceil(vec: Vector3): Vector3;
	function abs(vec: Vector3): Vector3;
	function sign(vec: Vector3): Vector3;
	function clamp(vec: Vector3, min: Vector3, max: Vector3): Vector3;
	function max(...vecs: Array<Vector3>): Vector3;
	function min(...vecs: Array<Vector3>): Vector3;
}
