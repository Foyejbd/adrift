# Adrift: Bay of Survival - wildlife and environment upgrade

Run with Node.js 22.12+ using `npm install` and `npm run dev`. For a production build use `npm run build`.

Changes: supplied animated fox, wolf and deer models; daytime/nighttime predator pursuit and timed attacks; deer fleeing; procedural articulated crabs; directional melee and cooldown; tree falling and collider removal; acceleration and substepped horizontal collisions; 15-minute day cycle; clear/cloudy/rain/storm weather, thunder and waves; slower survival stat drain; supplied axe, campfire, tent and timber modules; failed building does not consume resources. All supplied GLB and GLTF files are included; not every prop is wired into gameplay. The crab is procedural, not a supplied scanned model. Timber placement is basic, not a full snap-grid construction system. Physics are custom kinematic collision and gravity, not a rigid-body engine.

Verification: TypeScript transpilation syntax check performed. Dependency installation and browser runtime testing not verified in this environment. Animal orientation, model proportions, mobile frame rate, and gameplay balance require visual/play testing. Original archive unchanged.


Mobile browser hotfix: progressive island population in short batches; game start is no longer blocked by optional wildlife GLTF decoding; Android GPU pixel ratio, shadows, anisotropy and scene density are reduced; full-scene forced shader compilation removed; Vite 8-compatible esbuild range updated to ^0.28.0. Browser playtest on the target Android device is still required.
