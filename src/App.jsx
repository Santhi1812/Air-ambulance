
import { useEffect, useMemo, useState } from 'react';
import { hospitals, zones } from './data/load.js';
import { planWithWeather } from './logic/weather.js';
import { inZone } from './logic/geo.js';
import MapView from './MapView.jsx';

import {
  buildSimulationFlights,
  getSimulationBounds
} from './logic/simulation.js';

const defaultDateTime = () => {
  const d = new Date(Date.now() + 30 * 60000);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5, 0, 0);

  return new Date(
    d.getTime() - d.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 16);
};

const pointOf = h => [h.lat, h.lng];

export default function App() {

  // Existing route planner states
  const [fromId, setFrom] = useState(hospitals[0].id);
  const [toId, setTo] = useState(hospitals[1].id);

  const [departureTime, setDepartureTime] =
    useState(defaultDateTime());

  const [speed, setSpeed] = useState(220);

  const [traffic, setTraffic] = useState([
    {
      id: 'FL-101',
      fromId: hospitals[2]?.id || hospitals[0].id,
      toId: hospitals[3]?.id || hospitals[1].id,
      departureTime: defaultDateTime(),
      speedKmh: 220
    }
  ]);

  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  // New simulation states
  const [screen, setScreen] = useState('planner');
  const [playing, setPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [simulationTime, setSimulationTime] = useState(null);

  const from = hospitals.find(
    h => String(h.id) === String(fromId)
  );

  const to = hospitals.find(
    h => String(h.id) === String(toId)
  );

  const trafficFlights = useMemo(() => traffic.map(f => ({
    id: f.id,

    start: pointOf(
      hospitals.find(h => String(h.id) === String(f.fromId))
    ),

    end: pointOf(
      hospitals.find(h => String(h.id) === String(f.toId))
    ),

    departureTime: new Date(f.departureTime).toISOString(),
    speedKmh: Number(f.speedKmh)

  })), [traffic]);

  // Generate simulation data from the planned routes
  const simulationFlights = useMemo(() => {

    if (!result?.path) return [];

    const ambulance = {
      id: 'AIR AMBULANCE',
      path: result.path,
      departureTime: new Date(departureTime).toISOString(),
      speedKmh: Number(speed),
      kind: 'ambulance'
    };

    const scheduledRoutes = (result.trafficRoutes || [])
      .map(route => {

        const flight = traffic.find(
          f => f.id === route.id ||
               f.id === route.flightId
        );

        return {
          ...route,

          id: route.id || route.flightId || flight?.id,

          path: route.path,

          departureTime:
            route.departureTime ||
            (flight
              ? new Date(flight.departureTime).toISOString()
              : null),

          speedKmh:
            Number(route.speedKmh || flight?.speedKmh),

          kind: 'traffic'
        };
      })
      .filter(f =>
        f.id &&
        f.path?.length >= 2 &&
        f.departureTime &&
        Number(f.speedKmh) > 0
      );

    return buildSimulationFlights({
      ambulance,
      traffic: scheduledRoutes
    });

  }, [result, departureTime, speed, traffic]);

  const simulationBounds = useMemo(
    () => getSimulationBounds(simulationFlights),
    [simulationFlights]
  );

  // Automatic simulation playback
  useEffect(() => {

    if (!playing || !simulationBounds) return;

    const timer = setInterval(() => {

      setSimulationTime(current => {

        const next =
          (current ?? simulationBounds.start) +
          60000 * playbackSpeed;

        if (next >= simulationBounds.end) {
          setPlaying(false);
          return simulationBounds.end;
        }

        return next;
      });

    }, 500);

    return () => clearInterval(timer);

  }, [playing, playbackSpeed, simulationBounds]);

  // Reset timeline whenever a new route is generated
  useEffect(() => {

    if (simulationBounds) {
      setSimulationTime(simulationBounds.start);
    }

    setPlaying(false);

  }, [simulationBounds]);

  // Existing route planning function
  const plan = async () => {

    if (!from || !to || fromId === toId) return;

    setBusy(true);
    setPlaying(false);
    setResult(null);

    const ends = [pointOf(from), pointOf(to)];
    const notes = [];

    const active = zones.features.filter(z => {

      const { type, name } = z.properties;

      if (
        type !== 'PROHIBITED' &&
        ends.some(p => inZone(p, z))
      ) {
        notes.push(
          `Special clearance (simulated) used for ${name}.`
        );

        return false;
      }

      return true;
    });

    try {

      const r = await planWithWeather(
        ends[0],
        ends[1],
        active,
        {
          traffic: trafficFlights,
          departureTime: new Date(departureTime).toISOString(),
          speedKmh: Number(speed)
        }
      );

      setResult({
        ...r,
        log: [...notes, ...r.log]
      });

    } catch (e) {

      setResult({
        path: null,
        rejected: [],
        weather: [],
        trafficRoutes: [],
        log: [`Planning failed: ${e.message}`]
      });

    } finally {
      setBusy(false);
    }
  };

  // Existing traffic management
  const updateFlight = (id, key, value) => {

    setTraffic(old =>
      old.map(f =>
        f.id === id
          ? { ...f, [key]: value }
          : f
      )
    );

    setResult(null);
    setPlaying(false);
  };

  const addFlight = () => {

    const n = traffic.length + 101;

    setTraffic(old => [
      ...old,
      {
        id: `FL-${n}`,
        fromId: hospitals[0].id,
        toId: hospitals[1].id,
        departureTime,
        speedKmh: 220
      }
    ]);

    setResult(null);
  };

  const removeFlight = id => {

    setTraffic(old =>
      old.filter(f => f.id !== id)
    );

    setResult(null);
  };

  const hospitalOptions = (value, onChange) => (

    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      disabled={busy}
    >

      {hospitals.map(h => (
        <option key={h.id} value={h.id}>
          {h.city}: {h.name}
        </option>
      ))}

    </select>
  );

  // Main application UI
  return (

    <main>

      <aside>

        <h1>Air ambulance route planner</h1>

        {/* Screen navigation */}
        <nav className="screen-tabs">

          <button
            type="button"
            className={screen === 'planner' ? 'active' : ''}
            onClick={() => {
              setScreen('planner');
              setPlaying(false);
            }}
          >
            Route Planner
          </button>

          <button
            type="button"
            className={screen === 'simulation' ? 'active' : ''}
            disabled={!result?.path}
            onClick={() => {
              setScreen('simulation');
              setPlaying(false);
            }}
          >
            Flight Simulation
          </button>

        </nav>

        {/* ROUTE PLANNER SCREEN */}
        {screen === 'planner' && (

          <>

            <h3>Air ambulance journey</h3>

            <label>
              From
              {hospitalOptions(fromId, setFrom)}
            </label>

            <label>
              To
              {hospitalOptions(toId, setTo)}
            </label>

            <label>
              Departure date and time

              <input
                type="datetime-local"
                value={departureTime}
                disabled={busy}
                onChange={e => {
                  setDepartureTime(e.target.value);
                  setResult(null);
                }}
              />
            </label>

            <label>
              Air ambulance speed (km/h)

              <input
                type="number"
                min="100"
                max="600"
                value={speed}
                onChange={e => {
                  setSpeed(e.target.value);
                  setResult(null);
                }}
              />
            </label>

            <h3>Scheduled air traffic</h3>

            <p className="hint">
              Each flight receives its own A* route.
              Its predicted position is compared with
              the air ambulance at matching times.
            </p>

            {traffic.map(f => (

              <section className="flight-input" key={f.id}>

                <div className="flight-heading">

                  <b>{f.id}</b>

                  <button
                    type="button"
                    className="remove"
                    onClick={() => removeFlight(f.id)}
                    disabled={busy}
                  >
                    Remove
                  </button>

                </div>

                <label>
                  Flight ID

                  <input
                    value={f.id}
                    onChange={e =>
                      updateFlight(f.id, 'id', e.target.value)
                    }
                  />
                </label>

                <label>
                  From
                  {hospitalOptions(
                    f.fromId,
                    v => updateFlight(f.id, 'fromId', v)
                  )}
                </label>

                <label>
                  To
                  {hospitalOptions(
                    f.toId,
                    v => updateFlight(f.id, 'toId', v)
                  )}
                </label>

                <label>
                  Departure date and time

                  <input
                    type="datetime-local"
                    value={f.departureTime}
                    disabled={busy}
                    onChange={e =>
                      updateFlight(
                        f.id,
                        'departureTime',
                        e.target.value
                      )
                    }
                  />
                </label>

                <label>
                  Assumed speed (km/h)

                  <input
                    type="number"
                    min="100"
                    max="600"
                    value={f.speedKmh}
                    onChange={e =>
                      updateFlight(
                        f.id,
                        'speedKmh',
                        e.target.value
                      )
                    }
                  />
                </label>

              </section>

            ))}

            <button
              type="button"
              onClick={addFlight}
              disabled={busy}
            >
              + Add another flight
            </button>

            <button
              className="primary"
              disabled={
                busy ||
                fromId === toId ||
                !departureTime ||
                traffic.some(f =>
                  f.fromId === f.toId ||
                  !f.departureTime ||
                  Number(f.speedKmh) <= 0
                )
              }
              onClick={plan}
            >
              {busy
                ? 'Planning routes and checking forecast…'
                : 'PLAN SAFE ROUTE'}
            </button>

            <p>
              <span style={{ color: '#f57c00' }}>●</span>
              {' '}Prohibited{' '}

              <span style={{ color: '#d50000' }}>●</span>
              {' '}Danger{' '}

              <span style={{ color: '#6a1b9a' }}>●</span>
              {' '}Restricted
            </p>

            {result?.path && (

              <p>
                <b>{result.km.toFixed(1)} km</b>
                {' '}· estimated duration{' '}
                {Math.round(
                  result.km / Number(speed) * 60
                )} min
              </p>

            )}

            <ul>
              {result?.log.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>

          </>

        )}

        {/* FLIGHT SIMULATION SCREEN */}
        {screen === 'simulation' && (

          <section className="simulation-panel">

            <h2>Flight Simulation</h2>

            {!simulationBounds ? (

              <p>
                Generate a route first to start the simulation.
              </p>

            ) : (

              <>

                <p className="hint">
                  Watch the air ambulance and scheduled
                  aircraft move according to their departure
                  times and assumed speeds.
                </p>

                <div className="sim-clock">

                  <span>Current simulation time</span>

                  <strong>
                    {new Date(
                      simulationTime ?? simulationBounds.start
                    ).toLocaleString()}
                  </strong>

                </div>

                <label className="timeline-label">
                  Simulation timeline

                  <input
                    type="range"
                    min={simulationBounds.start}
                    max={simulationBounds.end}
                    step={30000}
                    value={
                      simulationTime ?? simulationBounds.start
                    }
                    onChange={e => {
                      setPlaying(false);
                      setSimulationTime(Number(e.target.value));
                    }}
                  />

                </label>

                <div className="timeline-range">

                  <span>
                    {new Date(
                      simulationBounds.start
                    ).toLocaleTimeString()}
                  </span>

                  <span>
                    {new Date(
                      simulationBounds.end
                    ).toLocaleTimeString()}
                  </span>

                </div>

                <div className="sim-controls">

                  <button
                    type="button"
                    onClick={() => {
                      if (
                        simulationTime >= simulationBounds.end
                      ) {
                        setSimulationTime(simulationBounds.start);
                      }

                      setPlaying(v => !v);
                    }}
                  >
                    {playing ? 'Pause' : 'Play'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPlaying(false);
                      setSimulationTime(simulationBounds.start);
                    }}
                  >
                    Reset
                  </button>

                </div>

                <label>
                  Playback speed

                  <select
                    value={playbackSpeed}
                    onChange={e =>
                      setPlaybackSpeed(Number(e.target.value))
                    }
                  >
                    <option value="1">1×</option>
                    <option value="2">2×</option>
                    <option value="5">5×</option>
                    <option value="10">10×</option>
                  </select>

                </label>

                <h3>Aircraft status</h3>

                {simulationFlights.map(flight => {

                  const currentTime =
                    simulationTime ?? simulationBounds.start;

                  let status = 'Not departed';

                  if (currentTime > flight.arrivalMs) {
                    status = 'Arrived';
                  } else if (
                    currentTime >= flight.departureMs
                  ) {
                    status = 'In flight';
                  }

                  return (

                    <div
                      className="sim-flight-row"
                      key={flight.id}
                    >

                      <b>{flight.id}</b>

                      <span>{status}</span>

                      <small>
                        Departure:{' '}
                        {new Date(
                          flight.departureMs
                        ).toLocaleTimeString()}
                      </small>

                    </div>

                  );

                })}

                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    setScreen('planner');
                  }}
                >
                  Back to Route Planner
                </button>

              </>

            )}

          </section>

        )}

      </aside>

      {/* Map stays visible on both screens */}
      <MapView
        from={from}
        to={to}
        zones={zones}
        result={result}
        simulationFlights={simulationFlights}
        simulationTime={simulationTime}
        simulationMode={screen === 'simulation'}
      />

    </main>

  );
}
