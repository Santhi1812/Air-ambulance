import rawHospitals from './hospitals.json';
import rawZones from './zones.json';

export const hospitals = rawHospitals.map(h => ({ ...h, lat: h.latitude, lng: h.longitude }));

// bbox = [south, west, north, east], used to skip far-away zones quickly
function toFeature(z) {
  const properties = { id: z.id, name: z.name, type: z.type, radiusKm: z.radiusKm };
  if (z.geometry === 'circle') {
    const [lng, lat] = z.center;
    const dLat = z.radiusKm / 110;
    const dLng = dLat / Math.cos(lat * Math.PI / 180);
    return { type: 'Feature', properties, bbox: [lat - dLat, lng - dLng, lat + dLat, lng + dLng],
      geometry: { type: 'Point', coordinates: z.center } };
  }
  const lngs = z.coordinates[0].map(c => c[0]), lats = z.coordinates[0].map(c => c[1]);
  return { type: 'Feature', properties,
    bbox: [Math.min(...lats), Math.min(...lngs), Math.max(...lats), Math.max(...lngs)],
    geometry: { type: 'Polygon', coordinates: z.coordinates } };
}

export const zones = { type: 'FeatureCollection', features: rawZones.zones.map(toFeature) };
