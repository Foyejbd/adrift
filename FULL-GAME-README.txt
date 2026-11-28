ADRIFT: BAY OF SURVIVAL - FULL PROJECT

This archive contains the full browser game project, not just a patch:
- Vite / React / Three.js source
- public 3D nature, survival and building assets
- textures and wildlife assets included in the full project archive
- latest available field-guide / workshop / shoreline source updates
- boat narration audio when present in the staged source

RUN IN TERMUX
1. Extract this folder into ~/adrift-game/adrift-upgraded (or another project folder).
2. In Termux:
   cd ~/adrift-game/adrift-upgraded
   npm install
   npm run dev
3. Open http://127.0.0.1:3000 in Chrome.

NOTES
- node_modules is intentionally not included; npm install recreates dependencies.
- .env values, if required by any optional service, are not included. The core local game should not require an API key.
- This package has not been fully production-built or playtested on the user's Android device. Treat it as the latest available full source bundle, not a certified release.
- Keep a backup of the existing game folder before replacing it.
