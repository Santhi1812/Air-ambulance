
import { useEffect } from 'react';
import {
  MapContainer,
  TileLayer,
  Polygon,
  Circle,
  CircleMarker,
  Polyline,
  Tooltip,
  useMap
} from 'react-leaflet';

import india from './data/india.json';

const zoneColor = {
  PROHIBITED: '#f57c00',
  DANGER: '#d50000',
  RESTRICTED: '#6a1b9a'
};

const flightColors = ['#1565c0', '#8e24aa', '#ef6c00', '#00838f'];

const mask = [
  [[-85, -180], [85, -180], [85, 180], [-85, 180]],
  ...india.map(r => r.map(([lng, lat]) => [lat, lng]))
];

const indiaBounds = [[5, 66], [38, 99]];

const center = ({ geometry: g, bbox: b }) =>
  g.type === 'Point'
    ? [g.coordinates[1], g.coordinates[0]]
    : [(b[1] + b[3]) / 2, (b[0] + b[2]) / 2];

function Fit({ a, b }) {
  const map = useMap();

  useEffect(() => {
    map.fitBounds([a, b], { padding: [50, 50] });
  }, [map, a[0], a[1], b[0], b[1]]);

  return null;
}

// Calculate distance between two coordinates in kilometres.
function distanceKm(a, b) {
  const R = 6371;
  const rad = value => value * Math.PI / 180;

  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);

  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[0])) *
    Math.cos(rad(b[0])) *
    Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

// Find an aircraft's current position along its route.
function getAircraftPosition(flight, simulationTime) {
  if (!flight.path || flight.path.length < 2) return null;
  if (simulationTime == null || !flight.departureTime) return null;

  const departure = new Date(flight.departureTime).getTime();

  const currentTime =
    simulationTime instanceof Date
      ? simulationTime.getTime()
      : typeof simulationTime === 'number'
        ? simulationTime
        : new Date(simulationTime).getTime();

  if (!Number.isFinite(departure) || !Number.isFinite(currentTime)) {
    return null;
  }

  const speed = Number(flight.speedKmh) || 220;
  const elapsedHours = (currentTime - departure) / 3600000;

  if (elapsedHours < 0) return null;

  const distances = [];
  let totalDistance = 0;

  for (let i = 0; i < flight.path.length - 1; i++) {
    const d = distanceKm(flight.path[i], flight.path[i + 1]);
    distances.push(d);
    totalDistance += d;
  }

  if (totalDistance === 0) return flight.path[0];

  const travelled = Math.min(elapsedHours * speed, totalDistance);

  let remaining = travelled;

  for (let i = 0; i < distances.length; i++) {
    if (remaining <= distances[i]) {
      const fraction = distances[i] === 0 ? 0 : remaining / distances[i];
      const start = flight.path[i];
      const end = flight.path[i + 1];

      return [
        start[0] + (end[0] - start[0]) * fraction,
        start[1] + (end[1] - start[1]) * fraction
      ];
    }

    remaining -= distances[i];
  }

  return flight.path[flight.path.length - 1];
}

export default function MapView({
  from,
  to,
  zones,
  result,
  simulationFlights = [],
  simulationTime,
  simulationMode = false
}) {
  // Avoid rendering before hospital data is available.
  if (!from || !to) return null;

  const a = [from.lat, from.lng];
  const b = [to.lat, to.lng];

  return (
    <MapContainer
      center={a}
      zoom={5}
      minZoom={4}
      maxBounds={indiaBounds}
      maxBoundsViscosity={1}
      className="map"
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; OpenStreetMap contributors | Boundary: DataMeet (CC BY 2.5 IN) | <a href="https://open-meteo.com/">Weather: Open-Meteo</a>'
      />

      <Fit a={a} b={b} />

      {/* India map boundary */}
      <Polygon
        positions={mask}
        interactive={false}
        pathOptions={{
          stroke: true,
          color: '#555',
          weight: 1,
          fillColor: '#95cced',
          fillOpacity: 1
        }}
      />

      {/* Restricted and danger zones */}
      {zones.features.map((z, i) => (
        <CircleMarker
          key={i}
          center={center(z)}
          radius={4}
          pathOptions={{
            color: zoneColor[z.properties.type],
            fillOpacity: 1
          }}
        >
          <Tooltip>
            {z.properties.name} ({z.properties.type.toLowerCase()})
          </Tooltip>
        </CircleMarker>
      ))}

      {/* Weather coverage areas */}
      {result?.weather?.map(h => (
        <Circle
          key={h.id}
          center={[h.lat, h.lng]}
          radius={h.radiusKm * 1000}
          pathOptions={{ color: '#1565c0' }}
        >
          <Tooltip>{h.type}</Tooltip>
        </Circle>
      ))}

      {/* Rejected routes */}
      {result?.rejected?.map((p, i) => (
        <Polyline
          key={i}
          positions={p}
          pathOptions={{ color: '#777', dashArray: '6 8' }}
        />
      ))}

      {/* Scheduled aircraft routes */}
      {result?.trafficRoutes?.map((flight, i) => flight.path && (
        <Polyline
          key={flight.id}
          positions={flight.path}
          pathOptions={{
            color: flightColors[i % flightColors.length],
            weight: 3,
            dashArray: '8 6'
          }}
        >
          <Tooltip>
            {flight.id}: {flight.departureTime}
          </Tooltip>
        </Polyline>
      ))}

      {/* Scheduled aircraft departure and destination points */}
      {result?.trafficRoutes?.flatMap((flight, i) =>
        flight.path ? [
          <CircleMarker
            key={`${flight.id}-from`}
            center={flight.path[0]}
            radius={5}
            pathOptions={{
              color: flightColors[i % flightColors.length],
              fillOpacity: 1
            }}
          >
            <Tooltip>{flight.id} departure</Tooltip>
          </CircleMarker>,

          <CircleMarker
            key={`${flight.id}-to`}
            center={flight.path[flight.path.length - 1]}
            radius={5}
            pathOptions={{
              color: flightColors[i % flightColors.length],
              fillOpacity: 1
            }}
          >
            <Tooltip>{flight.id} destination</Tooltip>
          </CircleMarker>
        ] : []
      )}

      {/* Accepted air ambulance route */}
      {result?.path && (
        <Polyline
          positions={result.path}
          pathOptions={{ color: '#00796b', weight: 5 }}
        />
      )}

      {/* Route checkpoints */}
      {result?.checkpoints?.map(c => (
        <CircleMarker key={c.km} center={c.p} radius={4}>
          <Tooltip>{c.km} km: clear</Tooltip>
        </CircleMarker>
      ))}

      {/* Moving aircraft during simulation */}
      {simulationMode && simulationFlights.map((flight, i) => {
        const position = getAircraftPosition(flight, simulationTime);

        if (!position) return null;

        const color = flight.isAmbulance
          ? '#00796b'
          : flightColors[i % flightColors.length];

        return (
          <CircleMarker
            key={flight.id}
            center={position}
            radius={flight.isAmbulance ? 9 : 7}
            pathOptions={{
              color,
              fillColor: color,
              fillOpacity: 1,
              weight: 2
            }}
          >
            <Tooltip permanent>
              {flight.isAmbulance ? 'Air Ambulance' : flight.id}
            </Tooltip>
          </CircleMarker>
        );
      })}

      {/* Hospital markers */}
      {[from, to].map(h => (
        <CircleMarker
          key={h.id}
          center={[h.lat, h.lng]}
          radius={9}
          pathOptions={{
            color: '#0d47a1',
            fillOpacity: 0.9
          }}
        >
          <Tooltip permanent>{h.name}</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
