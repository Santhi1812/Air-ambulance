# Air ambulance route planner (simulation)

Run: `npm install`, then `npm run dev`.

Copy your own hospitals.json and zones.json into `src/data` (the included ones are small samples). `load.js` converts them.

Limits: 2D only, traffic is stationary, route is near-shortest (grid A*), detours are searched within 1.5 degrees of the hospitals.
