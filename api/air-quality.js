import { checkRateLimit, getClientIp } from './_rate-limit.js';

const ORIGIN = { latitude: 12.889, longitude: 74.842 };
const ORIGINAL_LOCATION_ID = 44513;
const SEARCH_RADIUS_METERS = 25000;
const MAX_AGE_HOURS = 24;
const FUTURE_TOLERANCE_MINUTES = 5;
const MAX_STATIONS_TO_CHECK = 8;

function validTimestamp(value) {
  const timestamp = Date.parse(value ?? '');
  return Number.isFinite(timestamp) ? timestamp : null;
}

function getLocationSensors(location) {
  return Array.isArray(location?.sensors) ? location.sensors : [];
}

function getLatestTime(location) {
  return validTimestamp(location?.datetimeLast?.utc);
}

function distanceMeters(a, b) {
  const radians = value => value * Math.PI / 180;
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const lat1 = radians(a.latitude);
  const lat2 = radians(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function classifyLocation(location) {
  const coordinates = location?.coordinates;
  const distance = coordinates?.latitude != null && coordinates?.longitude != null
    ? distanceMeters(ORIGIN, coordinates)
    : null;

  return {
    ...location,
    distanceMeters: distance,
    sensors: getLocationSensors(location)
  };
}

function parseLocationReadings(location, latestData, now) {
  const sensorMap = new Map(
    getLocationSensors(location).map(sensor => [
      sensor.id,
      {
        parameter: sensor.parameter?.name?.toLowerCase() ?? 'unknown',
        unit: sensor.parameter?.units ?? null
      }
    ])
  );

  const readings = [];
  const staleReadings = [];
  const invalidReadings = [];
  const maxAgeMs = MAX_AGE_HOURS * 60 * 60 * 1000;
  const futureToleranceMs = FUTURE_TOLERANCE_MINUTES * 60 * 1000;

  for (const item of latestData?.results ?? []) {
    const sensor = sensorMap.get(item.sensorsId);
    const reading = {
      parameter: sensor?.parameter ?? 'unknown',
      value: item.value,
      unit: sensor?.unit ?? null,
      time: item.datetime?.utc ?? null,
      sensorId: item.sensorsId
    };

    if (typeof item.value !== 'number' || !Number.isFinite(item.value) || item.value < 0) {
      invalidReadings.push({ ...reading, reason: 'Invalid or negative sensor value' });
      continue;
    }

    const timestamp = validTimestamp(reading.time);
    if (timestamp === null) {
      invalidReadings.push({ ...reading, reason: 'Missing or invalid timestamp' });
      continue;
    }

    if (timestamp > now + futureToleranceMs) {
      invalidReadings.push({ ...reading, reason: 'Future timestamp' });
      continue;
    }

    if (now - timestamp > maxAgeMs) {
      staleReadings.push({ ...reading, reason: 'Reading older than 24 hours' });
      continue;
    }

    readings.push(reading);
  }

  readings.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  staleReadings.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));

  return { readings, staleReadings, invalidReadings };
}

async function fetchJson(url, headers) {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(9000)
  });

  if (!response.ok) {
    const error = new Error(`OpenAQ request failed: ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

async function fetchStationData(location, headers, now) {
  const locationId = location.id;
  const [detailData, latestData] = await Promise.all([
    location.sensors?.length
      ? Promise.resolve({ results: [location] })
      : fetchJson(`https://api.openaq.org/v3/locations/${locationId}`, headers),
    fetchJson(`https://api.openaq.org/v3/locations/${locationId}/latest?limit=100`, headers)
  ]);

  const details = detailData.results?.[0] ?? location;
  const classified = classifyLocation({
    ...details,
    distance: location.distance ?? details.distance,
    distanceMeters: location.distanceMeters ?? details.distanceMeters
  });
  const parsed = parseLocationReadings(classified, latestData, now);
  const newest = [...parsed.readings, ...parsed.staleReadings]
    .reduce((value, item) => Math.max(value, Date.parse(item.time)), 0);

  return {
    location: classified,
    ...parsed,
    newest
  };
}

function stationScore(station) {
  // Prefer stations with the greatest number of fresh readings.
  // Break ties using recency, then proximity to Kadri.
  const allReadings = [...station.readings, ...station.staleReadings];
  const freshPm25 = station.readings.some(reading => reading.parameter === 'pm25') ? 1 : 0;
  const freshPm10 = station.readings.some(reading => reading.parameter === 'pm10') ? 1 : 0;
  const hasPm25 = allReadings.some(reading => reading.parameter === 'pm25') ? 1 : 0;
  const hasPm10 = allReadings.some(reading => reading.parameter === 'pm10') ? 1 : 0;
  return [
    freshPm25,
    freshPm10,
    hasPm25,
    hasPm10,
    station.readings.length,
    station.newest,
    -(station.location.distanceMeters ?? Number.MAX_SAFE_INTEGER)
  ];
}

function isBetterStation(candidate, current) {
  const a = stationScore(candidate);
  const b = stationScore(current);
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = getClientIp(req);
  if (!checkRateLimit(`air-quality:${ip}`, 30, 60 * 1000)) {
    return res.status(429).json({
      error: 'Rate limit exceeded. Please wait a minute before requesting data again.'
    });
  }

  const apiKey = process.env.OPENAQ_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'OpenAQ API key is not configured' });
  }

  const headers = {
    'X-API-Key': apiKey,
    Accept: 'application/json'
  };
  const now = Date.now();

  try {
    // Discover nearby OpenAQ locations instead of relying only on Kadri (44513).
    const [nearbyResult, originalResult] = await Promise.allSettled([
      fetchJson(
        `https://api.openaq.org/v3/locations?coordinates=${ORIGIN.latitude},${ORIGIN.longitude}&radius=${SEARCH_RADIUS_METERS}&iso=IN&limit=100`,
        headers
      ),
      fetchJson(`https://api.openaq.org/v3/locations/${ORIGINAL_LOCATION_ID}`, headers)
    ]);

    // Keep the original Kadri station as a fallback if nearby discovery fails.
    const nearbyData = nearbyResult.status === 'fulfilled'
      ? nearbyResult.value
      : { results: [] };
    const originalData = originalResult.status === 'fulfilled'
      ? originalResult.value
      : { results: [] };
    const original = originalData.results?.[0];
    const discovered = (nearbyData.results ?? []).map(classifyLocation);

    if (!original && discovered.length === 0) {
      throw new Error('OpenAQ station discovery and Kadri fallback both failed');
    }
    const allLocations = new Map();

    if (original) allLocations.set(original.id, classifyLocation(original));
    for (const location of discovered) {
      if (location.id != null && getLocationSensors(location).length > 0) {
        allLocations.set(location.id, location);
      }
    }

    const candidates = [...allLocations.values()]
      .filter(location => getLocationSensors(location).length > 0)
      .sort((a, b) => {
        const timeDifference = (getLatestTime(b) ?? 0) - (getLatestTime(a) ?? 0);
        return timeDifference || (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity);
      })
      .slice(0, MAX_STATIONS_TO_CHECK);

    const results = await Promise.allSettled(
      candidates.map(location => fetchStationData(location, headers, now))
    );

    const stations = results
      .filter(result => result.status === 'fulfilled')
      .map(result => result.value);

    if (!stations.length) {
      console.error('OpenAQ: no nearby station latest-data requests succeeded');
      return res.status(502).json({
        error: 'Unable to retrieve measurements from nearby OpenAQ stations',
        source: 'OpenAQ',
        fetchedAt: new Date(now).toISOString()
      });
    }

    let selected = stations[0];
    for (const station of stations.slice(1)) {
      if (isBetterStation(station, selected)) selected = station;
    }

    const location = selected.location;
    const dataStatus = selected.readings.length > 0
      ? 'available'
      : selected.staleReadings.length > 0
        ? 'stale'
        : 'unavailable';

    res.setHeader('Cache-Control', 's-maxage=120, stale-while-revalidate=300');

    return res.status(200).json({
      station: location.name ?? 'Unknown monitoring station',
      provider: location.provider?.name ?? 'Unknown',
      source: 'OpenAQ',
      locationId: location.id,
      coordinates: location.coordinates ?? null,
      distanceMeters: location.distanceMeters ?? null,
      stationsChecked: stations.length,
      stationsDiscovered: discovered.length,
      fetchedAt: new Date(now).toISOString(),
      dataStatus,
      freshness: {
        maximumAgeHours: MAX_AGE_HOURS,
        currentReadings: selected.readings.length,
        staleReadings: selected.staleReadings.length,
        invalidReadings: selected.invalidReadings.length
      },
      readings: selected.readings,
      staleReadings: selected.staleReadings,
      invalidReadings: selected.invalidReadings
    });
  } catch (error) {
    console.error('Air quality API error:', {
      message: error.message,
      status: error.status ?? null
    });

    return res.status(502).json({
      error: 'Failed to retrieve air-quality data from OpenAQ',
      detail: error.status ? `OpenAQ returned HTTP ${error.status}` : 'Network or timeout error'
    });
  }
}
