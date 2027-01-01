import { planRouteWithTraffic } from './atc.js';
import { distanceKm, sample } from './geo.js';

const RADIUS_KM = 20;

// These are demonstration thresholds, not aviation operating minima.
function problem(w) {
  if (w.weather_code >= 95) return 'thunderstorm';
  if ([65, 67, 75, 82, 86].includes(w.weather_code)) return 'heavy rain or snow';
  if (w.wind_gusts_10m > 60) return 'strong gusts';
  if (w.weather_code === 45 || w.weather_code === 48) return 'fog';
  return null;
}

async function fetchWeather(points, arrivalTimes) {
  const out = [];
  for (let i = 0; i < points.length; i += 50) {
    const part = points.slice(i, i + 50);
    const url = 'https://api.open-meteo.com/v1/forecast' +
      `?latitude=${part.map(p => p[0].toFixed(3)).join(',')}` +
      `&longitude=${part.map(p => p[1].toFixed(3)).join(',')}` +
      '&hourly=weather_code,wind_gusts_10m&forecast_days=7&timezone=auto';
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Weather service error ${res.status}`);
    const raw = await res.json();
    const data = Array.isArray(raw) ? raw : [raw];
    data.forEach((d, j) => {
      const wanted = new Date(arrivalTimes[i + j]).getTime();
      const times = d.hourly?.time || [];
      let best = 0;
      for (let k = 1; k < times.length; k++) {
        if (Math.abs(new Date(times[k]).getTime() - wanted) <
            Math.abs(new Date(times[best]).getTime() - wanted)) best = k;
      }
      out.push({
        weather_code: d.hourly?.weather_code?.[best] ?? 0,
        wind_gusts_10m: d.hourly?.wind_gusts_10m?.[best] ?? 0,
        forecastTime: times[best] || 'unavailable'
      });
    });
  }
  return out;
}

function routeWeatherPoints(path, departureTime, speedKmh) {
  const points = [path[0]];
  const times = [new Date(departureTime).toISOString()];
  let travelled = 0;
  for (let i = 1; i < path.length; i++) {
    const leg = sample(path[i - 1], path[i], 25).slice(1);
    for (const point of leg) {
      travelled += distanceKm(points[points.length - 1], point);
      points.push(point);
      times.push(new Date(new Date(departureTime).getTime() + travelled / speedKmh * 3600000).toISOString());
    }
  }
  return { points, times };
}

export async function planWithWeather(start, end, zones, options = {}) {
  const {
    traffic = [],
    departureTime = new Date().toISOString(),
    speedKmh = 220
  } = options;
  const weatherHazards = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    const result = planRouteWithTraffic(
      start, end, zones, weatherHazards, traffic, departureTime, speedKmh
    );
    if (!result.path) return { ...result, weather: weatherHazards };

    const { points, times } = routeWeatherPoints(result.path, departureTime, speedKmh);
    const reports = await fetchWeather(points, times);
    const bad = points.flatMap((point, i) => {
      const type = problem(reports[i]);
      return type ? [{
        id: `weather-${attempt}-${i}`, type, lat: point[0], lng: point[1],
        radiusKm: RADIUS_KM, forecastTime: reports[i].forecastTime
      }] : [];
    });

    if (!bad.length) {
      result.log.push(`Hourly forecast checked at ${points.length} route points using estimated arrival times.`);
      return { ...result, weather: weatherHazards, weatherReports: reports };
    }
    weatherHazards.push(...bad);
    result.log.push(`${bad.length} weather hazard(s) found; recalculating the route.`);
  }
  return {
    path: null, rejected: [], weather: weatherHazards,
    log: ['No weather-safe route found after 5 attempts. Hold the flight.']
  };
}
