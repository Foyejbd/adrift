# Adrift - World Polish Patch

Changes in this patch:
- FBX tree models are axis-normalized before scaling and bottom-pivot placement, correcting trees imported with X/Z as their trunk axis.
- Procedural sky gradient, moving cloud sprites, visible sun, moon glow, moonlight and night stars.
- Softer terrain elevation color transitions and smoother terrain normals.
- Darker, less washed-out ocean material with weather/time color changes.
- Wildlife spawns farther from the player; predators only pursue and attack during dusk (17:00-20:00) and night (20:00-06:00).
- Daytime foxes/wolves keep distance rather than attacking; deer flee at a larger radius.
- Slightly higher mobile pixel-ratio cap while retaining mobile-friendly rendering.

Run `npm install` only if dependencies are missing, then `npm run dev`. The patch must be browser-tested on the target Android device; device FPS and visual results are not claimed as verified here.
