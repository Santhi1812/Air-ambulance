# Air Ambulance Route Planner (Simulation)

A web app that plans air ambulance routes between hospitals in India, avoiding
restricted airspace, forecast bad weather and predicted air traffic conflicts.

> For academic demonstration only. Not for real flight planning.

## Features
- A* route search with haversine distance as the heuristic
- Avoids prohibited, danger and restricted airspace
- Checks the hourly Open-Meteo forecast at estimated arrival times
- Detects conflicts with other scheduled flights (15 km separation)
- Simulated ATC clearance and rerouting
- Interactive map showing routes, rejected paths and weather hazards

## Tech Stack
React, Vite, Leaflet (react-leaflet), Open-Meteo API

## Getting Started
Requires Node.js 18, 20 or 22+ and an internet connection (map tiles and weather).

    npm install
    npm run dev

Open the local address shown in the terminal (usually http://localhost:5173).

## Usage
1. Select the departure and destination hospitals.
2. Set the departure time and speed.
3. Add or remove scheduled flights.
4. Click **PLAN SAFE ROUTE**.

## Project Structure
    src/
      App.jsx           User interface
      MapView.jsx       Map display
      logic/astar.js    A* route search
      logic/geo.js      Distance and zone checks
      logic/atc.js      Traffic conflict handling
      logic/weather.js  Forecast checks and rerouting
      data/             Hospitals, zones and India boundary

## Data
Replace `hospitals.json` and `zones.json` in `src/data` with your own if needed.
`load.js` converts them to the format the app uses.

## Limitations
- 2D only; altitude is not considered
- Danger zones are always treated as active
- Routes are near-shortest (grid-based A*), with limited detour range
- Departure is never delayed to avoid a conflict or bad weather
- Fuel, range and wind effects are ignored
- Weather thresholds are for demonstration, not aviation minima
- Forecasts cover only 7 days

## Credits
Map: OpenStreetMap contributors. Boundary: DataMeet (CC BY 2.5 IN).
Weather: Open-Meteo. Airspace data: based on AAI AIP India ENR 5.1.
