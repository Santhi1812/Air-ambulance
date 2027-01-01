
import { distanceKm } from "./geo.js";

// Calculate flight duration and scheduled time range
export function buildSimulationFlights({ ambulance, traffic = [] }) {
  const flights = [
    ambulance,
    ...traffic.map(f => ({
      ...f,
      kind: "traffic"
    }))
  ];

  return flights
    .filter(f => f.path?.length >= 2 && Number(f.speedKmh) > 0)
    .map(f => {
      let distance = 0;

      for (let i = 1; i < f.path.length; i++) {
        distance += distanceKm(f.path[i - 1], f.path[i]);
      }

      const departureMs = new Date(f.departureTime).getTime();

      const durationMs =
        (distance / Number(f.speedKmh)) * 3600000;

      return {
        ...f,
        distance,
        departureMs,
        arrivalMs: departureMs + durationMs
      };
    });
}

export function getSimulationBounds(flights) {
  if (!flights.length) return null;

  const start = Math.min(
    ...flights.map(f => f.departureMs)
  );

  const end = Math.max(
    ...flights.map(f => f.arrivalMs)
  );

  return {
    start,
    end: Math.max(end, start + 60000)
  };
}

// Find an aircraft position at a particular simulation time
export function positionAtTime(flight, timeMs) {
  if (
    timeMs < flight.departureMs ||
    timeMs > flight.arrivalMs
  ) return null;

  const elapsedHours =
    (timeMs - flight.departureMs) / 3600000;

  const targetKm =
    elapsedHours * Number(flight.speedKmh);

  let travelled = 0;

  for (let i = 1; i < flight.path.length; i++) {
    const a = flight.path[i - 1];
    const b = flight.path[i];

    const legKm = distanceKm(a, b);

    if (travelled + legKm >= targetKm) {
      const fraction = legKm
        ? (targetKm - travelled) / legKm
        : 0;

      return [
        a[0] + (b[0] - a[0]) * fraction,
        a[1] + (b[1] - a[1]) * fraction
      ];
    }

    travelled += legKm;
  }

  return flight.path[flight.path.length - 1];
}
