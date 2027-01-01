import { findRoute } from './astar.js';
import { distanceKm, lineClear, sample } from './geo.js';

export function planRoute(start, end, zones, hazards) {
  const avoid = [], log = [], rejected = [];
  for (;;) {
    const path = findRoute(start, end, zones, avoid);
    if (!path) {
      log.push('No safe route. Hold the flight or use road transport.');
      return { path: null, rejected, log };
    }
    const hits = hazards.filter(h => !avoid.includes(h) &&
      path.slice(1).some((p, i) => !lineClear(path[i], p, [], [h])));
    if (!hits.length) {
      log.push('ATC (simulated): clearance granted.');
      return { path, rejected, log, checkpoints: checkpoints(path), km: length(path) };
    }
    log.push(`ATC (simulated): rejected due to ${hits.map(h => h.type).join(', ')}. Rerouting.`);
    rejected.push(path);
    avoid.push(...hits);
  }
}

const length = path => path.slice(1).reduce((s, p, i) => s + distanceKm(path[i], p), 0);

function checkpoints(path, everyKm = 25) {
  const dense = path.slice(1).flatMap((p, i) => sample(path[i], p, 1).slice(1));
  const out = [];
  let travelled = 0, prev = path[0], next = everyKm;
  for (const p of dense) {
    travelled += distanceKm(prev, p);
    prev = p;
    if (travelled >= next) { out.push({ p, km: Math.round(travelled) }); next += everyKm; }
  }
  return out;
}

// Convert a route into a position at a given elapsed time, assuming constant speed.
function positionAt(path, speedKmh, elapsedMinutes) {
  const targetKm = Math.max(0, elapsedMinutes) * speedKmh / 60;
  let travelled = 0;
  for (let i = 1; i < path.length; i++) {
    const legKm = distanceKm(path[i - 1], path[i]);
    if (travelled + legKm >= targetKm) {
      const fraction = legKm ? (targetKm - travelled) / legKm : 0;
      return [
        path[i - 1][0] + (path[i][0] - path[i - 1][0]) * fraction,
        path[i - 1][1] + (path[i][1] - path[i - 1][1]) * fraction
      ];
    }
    travelled += legKm;
  }
  return path[path.length - 1];
}

function minutesBetween(a, b) {
  return (new Date(b).getTime() - new Date(a).getTime()) / 60000;
}

/**
 * Each other flight gets its own A* route. We then compare the two aircraft's
 * predicted positions on a one-minute timeline. This is a teaching simulation,
 * not a certified separation/conflict-detection system.
 */
export function planRouteWithTraffic(start, end, zones, weatherHazards, traffic = [], departureTime, ambulanceSpeed = 220) {
  const log = [];
  const trafficRoutes = traffic.map(flight => {
    const path = findRoute(flight.start, flight.end, zones, []);
    return { ...flight, path };
  }).filter(f => f.path);

  traffic.forEach(f => {
    if (!trafficRoutes.some(r => r.id === f.id)) log.push(`${f.id}: no route could be generated around restricted zones.`);
  });

  const avoid = [...weatherHazards];
  const rejected = [];
  const ambulanceDeparture = new Date(departureTime).getTime();

  for (let attempt = 0; attempt < 8; attempt++) {
    const path = findRoute(start, end, zones, avoid);
    if (!path) {
      log.push('No route remains after weather/traffic conflict avoidance.');
      return { path: null, rejected, log, trafficRoutes };
    }

    const ambulanceKm = length(path);
    const duration = ambulanceKm / ambulanceSpeed * 60;
    let conflict = null;

    for (let minute = 0; minute <= Math.ceil(duration); minute++) {
      const ambulancePosition = positionAt(path, ambulanceSpeed, minute);
      const currentTime = ambulanceDeparture + minute * 60000;

      for (const flight of trafficRoutes) {
        const offset = (currentTime - new Date(flight.departureTime).getTime()) / 60000;
        if (offset < 0) continue;
        const flightDuration = length(flight.path) / flight.speedKmh * 60;
        if (offset > flightDuration) continue;
        const otherPosition = positionAt(flight.path, flight.speedKmh, offset);
        const separationKm = distanceKm(ambulancePosition, otherPosition);
        if (separationKm < 15) {
          conflict = { flight, p: ambulancePosition, separationKm, minute };
          break;
        }
      }
      if (conflict) break;
    }

    if (conflict) {
      rejected.push(path);
      // Spatial detour proxy: avoid a circle around the predicted conflict point.
      const hazard = {
        id: `traffic-${attempt}-${conflict.flight.id}`,
        type: `traffic conflict with ${conflict.flight.id}`,
        lat: conflict.p[0], lng: conflict.p[1], radiusKm: 25
      };
      avoid.push(hazard);
      log.push(`ATC (simulated): route rejected. Predicted conflict with ${conflict.flight.id} in ${conflict.minute} minutes (${conflict.separationKm.toFixed(1)} km separation). Trying an alternative.`);
      continue;
    }

    const km = length(path);
    log.push(`ATC (simulated): no scheduled traffic conflict detected; clearance granted for this simulation.`);
    return { path, rejected, log, checkpoints: checkpoints(path), km, trafficRoutes };
  }

  log.push('No conflict-free route found after 8 attempts. Hold the flight.');
  return { path: null, rejected, log, trafficRoutes };
}
