// All points are [lat, lng]. GeoJSON stores [lng, lat], so zones are swapped when tested.
const rad = d => d * Math.PI / 180;

export function distanceKm(a, b) {
  const h = Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function inRing([lat, lng], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function inZone(p, { geometry: g, properties, bbox: b }) {
  if (b && (p[0] < b[0] || p[1] < b[1] || p[0] > b[2] || p[1] > b[3])) return false;
  if (g.type === 'Polygon') return inRing(p, g.coordinates[0]);
  if (g.type === 'MultiPolygon') return g.coordinates.some(c => inRing(p, c[0]));
  if (g.type === 'Point') return distanceKm(p, [g.coordinates[1], g.coordinates[0]]) <= properties.radiusKm;
  return false;
}

export const inHazard = (p, h) => distanceKm(p, [h.lat, h.lng]) <= h.radiusKm;

// Points every stepKm along a straight leg, including both ends
export function sample(a, b, stepKm) {
  const n = Math.max(1, Math.ceil(distanceKm(a, b) / stepKm));
  return Array.from({ length: n + 1 }, (_, i) =>
    [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
}

export const lineClear = (a, b, zones, hazards) =>
  sample(a, b, 0.5).every(p => !zones.some(z => inZone(p, z)) && !hazards.some(h => inHazard(p, h)));
