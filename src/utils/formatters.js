export function formatTime(value) {
  if (!value) return 'Unavailable';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Unavailable';
  }

  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function getReading(readings = [], parameter) {
  if (!Array.isArray(readings)) return undefined;
  return readings.find(
    item => item.parameter?.toLowerCase() === parameter?.toLowerCase()
  );
}

export function getAge(timestamp) {
  if (!timestamp) return null;

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 60000)
  );
}

export function getFreshness(minutes) {
  if (minutes === null || minutes === undefined) return 'Unknown';
  if (minutes < 120) return 'Recent';
  if (minutes < 360) return 'Delayed';
  return 'Old reading';
}

export async function readJsonResponse(response) {
  const text = await response.text();

  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error('The server returned an invalid response.');
  }
}

export function getApiMessage(value, fallback) {
  if (typeof value === 'string' && value.trim()) {
    return value;
  }

  if (value && typeof value === 'object') {
    if (typeof value.message === 'string' && value.message.trim()) {
      return value.message;
    }

    if (typeof value.error === 'string' && value.error.trim()) {
      return value.error;
    }
  }

  return fallback;
}

export const AIR_CATEGORY_INFO = {
  good: {
    label: 'Good',
    slug: 'good',
    summary: 'The air is clean enough for normal outdoor activities.',
    health: 'Most people are unlikely to be affected.',
    precaution: 'It is a good time to walk, exercise or spend time outside.'
  },
  moderate: {
    label: 'Moderate',
    slug: 'moderate',
    summary: 'The air is acceptable, with a little more pollution than ideal.',
    health: 'People who are unusually sensitive may notice mild symptoms.',
    precaution: 'Outdoor activities are usually fine; sensitive people should take it easy if symptoms appear.'
  },
  poor: {
    label: 'Poor',
    slug: 'poor',
    summary: 'Pollution is increasing and may make the air uncomfortable.',
    health: 'Children, older adults and people with asthma may be affected.',
    precaution: 'Avoid heavy or prolonged outdoor exercise.'
  },
  unhealthy: {
    label: 'Unhealthy',
    slug: 'unhealthy',
    summary: 'Pollution may affect health, especially for sensitive people.',
    health: 'Breathing difficulties or irritation may affect sensitive people.',
    precaution: 'Reduce time outside and avoid strenuous outdoor activity.'
  },
  very_unhealthy: {
    label: 'Very Unhealthy',
    slug: 'very-unhealthy',
    summary: 'The air is heavily polluted and could affect more people.',
    health: 'Children, elderly people and anyone with heart or breathing problems should take extra care.',
    precaution: 'Avoid unnecessary time outdoors and consider a well-fitting protective mask.'
  },
  severe: {
    label: 'Severe',
    slug: 'severe',
    summary: 'The air pollution is at a dangerous level.',
    health: 'The pollution may cause serious health effects even in healthy people.',
    precaution: 'Stay indoors as much as possible and keep windows closed when practical.'
  }
};

const POLLUTANT_GUIDANCE = {
  pm25: {
    name: 'PM2.5',
    description: 'tiny dust and smoke particles',
    explanation: 'These very small particles can reach deep into the lungs.'
  },
  pm10: {
    name: 'PM10',
    description: 'larger dust and pollen particles',
    explanation: 'These particles can irritate the eyes, nose and throat.'
  },
  co: {
    name: 'CO',
    description: 'carbon monoxide',
    explanation: 'Carbon monoxide can reduce the amount of oxygen carried by the blood.'
  },
  no2: {
    name: 'NO2',
    description: 'nitrogen dioxide',
    explanation: 'Nitrogen dioxide can irritate the lungs and make breathing harder.'
  },
  so2: {
    name: 'SO2',
    description: 'sulphur dioxide',
    explanation: 'Sulphur dioxide can irritate the nose and airways.'
  },
  o3: {
    name: 'Ozone',
    description: 'ground-level ozone',
    explanation: 'Ground-level ozone can make breathing uncomfortable.'
  }
};

function categoryFromBands(value, bands) {
  for (const band of bands) if (value <= band.max) return band.category;
  return 'severe';
}

export function getPollutantAirInfo(parameter, reading) {
  if (!reading || typeof reading.value !== 'number' || !Number.isFinite(reading.value)) return null;
  const id = String(parameter || '').toLowerCase();
  const guidance = POLLUTANT_GUIDANCE[id];
  if (!guidance) return null;

  const value = reading.value;
  const unit = String(reading.unit || '').toLowerCase().replace(/\s/g, '');
  let category;

  if (id === 'pm25') {
    category = categoryFromBands(value, [{max:30,category:'good'},{max:60,category:'moderate'},{max:90,category:'poor'},{max:120,category:'unhealthy'},{max:250,category:'very_unhealthy'}]);
  } else if (id === 'pm10') {
    category = categoryFromBands(value, [{max:50,category:'good'},{max:100,category:'moderate'},{max:250,category:'poor'},{max:350,category:'unhealthy'},{max:430,category:'very_unhealthy'}]);
  } else if (id === 'co') {
    const ppm = unit.includes('ppm') ? value : unit.includes('ppb') ? value / 1000 : null;
    if (ppm === null) return null;
    category = categoryFromBands(ppm, [{max:4.4,category:'good'},{max:9.4,category:'moderate'},{max:12.4,category:'poor'},{max:15.4,category:'unhealthy'},{max:30.4,category:'very_unhealthy'}]);
  } else if (id === 'no2') {
    if (!unit.includes('ppb')) return null;
    category = categoryFromBands(value, [{max:53,category:'good'},{max:100,category:'moderate'},{max:360,category:'poor'},{max:649,category:'unhealthy'},{max:1249,category:'very_unhealthy'}]);
  } else if (id === 'so2') {
    if (!unit.includes('ppb')) return null;
    category = categoryFromBands(value, [{max:35,category:'good'},{max:75,category:'moderate'},{max:185,category:'poor'},{max:304,category:'unhealthy'},{max:604,category:'very_unhealthy'}]);
  } else if (id === 'o3') {
    if (!unit.includes('ppb')) return null;
    category = categoryFromBands(value, [{max:54,category:'good'},{max:70,category:'moderate'},{max:85,category:'poor'},{max:105,category:'unhealthy'},{max:200,category:'very_unhealthy'}]);
  }

  return { id, ...guidance, category, categoryInfo: AIR_CATEGORY_INFO[category], explanation: `This measures ${guidance.description}. ${guidance.explanation}` };
}

export function getOverallAirSummary(readings = []) {
  if (!Array.isArray(readings) || readings.length === 0) return null;
  const ranks = { good:0, moderate:1, poor:2, unhealthy:3, very_unhealthy:4, severe:5 };
  const supported = readings.map(reading => ({ reading, info: getPollutantAirInfo(reading.parameter, reading) })).filter(item => item.info);
  if (supported.length === 0) return null;
  supported.sort((a, b) => ranks[b.info.category] - ranks[a.info.category]);
  const main = supported[0];
  return { category: main.info.category, categoryInfo: main.info.categoryInfo, mainPollutant: main.info.name, explanation: main.info.explanation };
}
