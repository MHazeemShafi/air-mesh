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
    precaution: 'Enjoy outdoor activities as usual. No pollution mask is normally needed; if you notice irritation or breathing discomfort, ease off and move somewhere with cleaner air.'
  },
  moderate: {
    label: 'Moderate',
    slug: 'moderate',
    summary: 'The air is acceptable, with a little more pollution than ideal.',
    health: 'People who are unusually sensitive may notice mild symptoms.',
    precaution: 'Most people can continue usual activities, but sensitive groups should limit long or strenuous time outdoors. If PM2.5 or PM10 is elevated, a well-fitted N95/FFP2 can reduce particle exposure; it does not protect against gases.'
  },
  poor: {
    label: 'Poor',
    slug: 'poor',
    summary: 'Pollution is increasing and may make the air uncomfortable.',
    health: 'Children, older adults and people with asthma may be affected.',
    precaution: 'Avoid jogging and strenuous outdoor exercise, especially for children, older adults and people with heart or lung conditions. If particle pollution is high and you must go out, wear a well-fitted N95/FFP2; it will not protect against gases.'
  },
  unhealthy: {
    label: 'Unhealthy',
    slug: 'unhealthy',
    summary: 'Pollution may affect health, especially for sensitive people.',
    health: 'Breathing difficulties or irritation may affect sensitive people.',
    precaution: 'Limit time outdoors and move exercise indoors; sensitive groups should avoid outdoor exertion. If you cannot avoid going out during high PM2.5/PM10, wear a well-fitted N95/FFP2. It does not filter gases, so reduce exposure and follow local health advice.'
  },
  very_unhealthy: {
    label: 'Very Unhealthy',
    slug: 'very-unhealthy',
    summary: 'The air is heavily polluted and could affect more people.',
    health: 'Children, elderly people and anyone with heart or breathing problems should take extra care.',
    precaution: 'Avoid outdoor exercise and postpone non-essential trips. Keep windows closed when outdoor air is polluted and run a HEPA purifier if available. If going out during high particle pollution is unavoidable, wear a well-fitted N95/FFP2; it does not protect against gases.'
  },
  severe: {
    label: 'Severe',
    slug: 'severe',
    summary: 'The air pollution is at a dangerous level.',
    health: 'The pollution may cause serious health effects even in healthy people.',
    precaution: 'Stay indoors and avoid outdoor exercise; postpone non-essential travel. Close windows and use a HEPA purifier if available. If you must go out during high PM2.5/PM10, wear a well-fitted N95/FFP2. It does not protect against gases; follow local health alerts and seek medical help for chest pain or breathing difficulty.'
  },
  not_assessed: {
    label: 'Not assessed',
    slug: 'unavailable',
    summary: 'Measurement available. A health category is not calculated for this pollutant and unit.',
    health: 'This reading is a measured concentration, not a standalone diagnosis or complete assessment of health risk.',
    precaution: 'Check the reported value, unit and timestamp, and consult pollutant-specific guidance. No severity-based action is assigned until a valid health category can be calculated.'
  }
};

const POLLUTANT_GUIDANCE = {
  pm25: {
    name: 'PM2.5',
    description: 'fine particulate matter',
    explanation: 'These very small particles can reach deep into the lungs.',
    sources: 'Combustion, vehicle exhaust, industry, smoke and secondary particles in the air.'
  },
  pm10: {
    name: 'PM10',
    description: 'coarse particulate matter',
    explanation: 'These particles can irritate the eyes, nose and throat.',
    sources: 'Road and construction dust, soil, industrial activity, pollen and other coarse particles.'
  },
  co: {
    name: 'Carbon monoxide (CO)',
    description: 'carbon monoxide gas',
    explanation: 'Carbon monoxide can reduce the amount of oxygen carried by the blood.',
    sources: 'Incomplete fuel combustion, vehicle exhaust, generators and other combustion sources.'
  },
  no2: {
    name: 'Nitrogen dioxide (NO₂)',
    description: 'nitrogen dioxide gas',
    explanation: 'Nitrogen dioxide can irritate the lungs and make breathing harder.',
    sources: 'Vehicle engines, power generation and other high-temperature fuel combustion.'
  },
  so2: {
    name: 'Sulphur dioxide (SO₂)',
    description: 'sulphur dioxide gas',
    explanation: 'Sulphur dioxide can irritate the nose and airways.',
    sources: 'Burning sulphur-containing fuels and some industrial processes.'
  },
  o3: {
    name: 'Ground-level ozone (O₃)',
    description: 'ground-level ozone',
    explanation: 'Ground-level ozone can make breathing uncomfortable.',
    sources: 'Forms in the atmosphere when nitrogen oxides and volatile organic compounds react in sunlight.'
  },
  no: {
    name: 'Nitric oxide (NO)',
    description: 'nitric oxide gas',
    explanation: 'Nitric oxide is a reactive nitrogen oxide associated with combustion and can contribute to the formation of nitrogen dioxide.',
    sources: 'Vehicle engines, power generation and other combustion processes.'
  },
  nox: {
    name: 'Nitrogen oxides (NOₓ)',
    description: 'a group of nitrogen oxide gases',
    explanation: 'Nitrogen oxides contribute to ozone and particle formation and can affect the respiratory system.',
    sources: 'Vehicle engines, power stations and industrial fuel combustion.'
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
  const unit = String(reading.unit || '').toLowerCase().replace(/\\s/g, '');
  let category;

  if (id === 'pm25') {
    category = categoryFromBands(value, [{max:30,category:'good'},{max:60,category:'moderate'},{max:90,category:'poor'},{max:120,category:'unhealthy'},{max:250,category:'very_unhealthy'}]);
  } else if (id === 'pm10') {
    category = categoryFromBands(value, [{max:50,category:'good'},{max:100,category:'moderate'},{max:250,category:'poor'},{max:350,category:'unhealthy'},{max:430,category:'very_unhealthy'}]);
  } else if (id === 'co') {
    const ppm = unit.includes('ppm') ? value : unit.includes('ppb') ? value / 1000 : null;
    if (ppm !== null) category = categoryFromBands(ppm, [{max:4.4,category:'good'},{max:9.4,category:'moderate'},{max:12.4,category:'poor'},{max:15.4,category:'unhealthy'},{max:30.4,category:'very_unhealthy'}]);
  } else if (id === 'no2') {
    if (unit.includes('ppb')) category = categoryFromBands(value, [{max:53,category:'good'},{max:100,category:'moderate'},{max:360,category:'poor'},{max:649,category:'unhealthy'},{max:1249,category:'very_unhealthy'}]);
  } else if (id === 'so2') {
    if (unit.includes('ppb')) category = categoryFromBands(value, [{max:35,category:'good'},{max:75,category:'moderate'},{max:185,category:'poor'},{max:304,category:'unhealthy'},{max:604,category:'very_unhealthy'}]);
  } else if (id === 'o3') {
    if (unit.includes('ppb')) category = categoryFromBands(value, [{max:54,category:'good'},{max:70,category:'moderate'},{max:85,category:'poor'},{max:105,category:'unhealthy'},{max:200,category:'very_unhealthy'}]);
  }

  const assessed = Boolean(category);
  const categoryInfo = assessed ? AIR_CATEGORY_INFO[category] : AIR_CATEGORY_INFO.not_assessed;
  return {
    id,
    ...guidance,
    category: assessed ? category : 'not_assessed',
    categoryInfo,
    explanation: `This measures ${guidance.description}. ${guidance.explanation} Common sources include: ${guidance.sources}`
  };
}

export function getOverallAirSummary(readings = []) {
  if (!Array.isArray(readings) || readings.length === 0) return null;
  const ranks = { good:0, moderate:1, poor:2, unhealthy:3, very_unhealthy:4, severe:5 };
  const supported = readings.map(reading => ({ reading, info: getPollutantAirInfo(reading.parameter, reading) })).filter(item => item.info && item.info.category !== 'not_assessed');
  if (supported.length === 0) return null;
  supported.sort((a, b) => ranks[b.info.category] - ranks[a.info.category]);
  const main = supported[0];
  return { category: main.info.category, categoryInfo: main.info.categoryInfo, mainPollutant: main.info.name, explanation: main.info.explanation };
}
