import { checkRateLimit, getClientIp } from './_rate-limit.js';

const DEFAULT = { lat: 12.889, lon: 74.842, id: 44513 };
const MAX_AGE = 24 * 60 * 60 * 1000;
const validTime = value => Number.isFinite(Date.parse(value ?? '')) ? Date.parse(value) : null;
const sensorsOf = location => Array.isArray(location?.sensors) ? location.sensors : [];

function distance(a, b) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
async function json(url, headers) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(9000) });
  if (!response.ok) { const error = new Error(`OpenAQ HTTP ${response.status}`); error.status = response.status; throw error; }
  return response.json();
}
function parse(location, latest, now) {
  const sensorMap = new Map(sensorsOf(location).map(s => [s.id, { parameter: s.parameter?.name?.toLowerCase() ?? 'unknown', unit: s.parameter?.units ?? null }]));
  const readings = [], staleReadings = [], invalidReadings = [];
  for (const item of latest?.results ?? []) {
    const sensor = sensorMap.get(item.sensorsId);
    const r = { parameter: sensor?.parameter ?? 'unknown', value: item.value, unit: sensor?.unit ?? null, time: item.datetime?.utc ?? null, sensorId: item.sensorsId };
    const time = validTime(r.time);
    if (typeof r.value !== 'number' || !Number.isFinite(r.value) || r.value < 0 || time === null || time > now + 300000) {
      invalidReadings.push({ ...r, reason: 'Invalid value or timestamp' });
    } else if (now - time > MAX_AGE) staleReadings.push({ ...r, reason: 'Reading older than 24 hours' });
    else readings.push(r);
  }
  readings.sort((a,b) => Date.parse(b.time)-Date.parse(a.time));
  staleReadings.sort((a,b) => Date.parse(b.time)-Date.parse(a.time));
  return { readings, staleReadings, invalidReadings };
}
async function inspect(location, headers, now, origin) {
  const detail = sensorsOf(location).length ? location : (await json(`https://api.openaq.org/v3/locations/${location.id}`, headers)).results?.[0] ?? location;
  const latest = await json(`https://api.openaq.org/v3/locations/${detail.id}/latest?limit=100`, headers);
  const parsed = parse(detail, latest, now);
  const coords = detail.coordinates ?? {};
  const metres = coords.latitude == null || coords.longitude == null ? null : distance(origin, { lat: coords.latitude, lon: coords.longitude });
  const newest = [...parsed.readings, ...parsed.staleReadings].reduce((n,r) => Math.max(n, Date.parse(r.time)), 0);
  return { location: detail, distanceMeters: metres, newest, ...parsed };
}
const statusOf = s => s.readings.length ? 'available' : s.staleReadings.length ? 'stale' : 'unavailable';
function score(s) {
  const all = [...s.readings, ...s.staleReadings];
  const has = (items, p) => items.some(r => r.parameter === p) ? 1 : 0;
  return [has(s.readings,'pm25'),has(s.readings,'pm10'),has(all,'pm25'),has(all,'pm10'),s.readings.length,s.newest,-(s.distanceMeters ?? Infinity)];
}
function better(a,b) { const x=score(a), y=score(b); for(let i=0;i<x.length;i++) if(x[i]!==y[i]) return x[i]>y[i]; return false; }
function summary(s) {
  const all=[...s.readings,...s.staleReadings], p=all.find(r=>r.parameter==='pm25') ?? null;
  return { locationId:s.location.id, station:s.location.name ?? 'Unnamed station', locality:s.location.locality ?? null, provider:s.location.provider?.name ?? 'Unknown', coordinates:s.location.coordinates ?? null, distanceMeters:s.distanceMeters, dataStatus:statusOf(s), currentReadings:s.readings.length, staleReadings:s.staleReadings.length, latestMeasurement:s.newest ? new Date(s.newest).toISOString() : null, pm25:p, measurements:s.readings.map(r => ({ parameter:r.parameter, value:r.value, unit:r.unit, time:r.time })) };
}

export default async function handler(req,res) {
  if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
  const ip=getClientIp(req);
  if(!checkRateLimit(`air-quality:${ip}`,30,60000)) return res.status(429).json({error:'Rate limit exceeded'});
  const key=process.env.OPENAQ_API_KEY;
  if(!key) return res.status(500).json({error:'OpenAQ API key is not configured'});
  const lat=req.query?.lat===undefined?DEFAULT.lat:Number(req.query.lat);
  const lon=req.query?.lon===undefined?DEFAULT.lon:Number(req.query.lon);
  const radius=req.query?.radius===undefined?25000:Number(req.query.radius);
  const requestedId=req.query?.locationId?Number(req.query.locationId):null;
  if(!Number.isFinite(lat)||lat < -90||lat>90||!Number.isFinite(lon)||lon < -180||lon>180) return res.status(400).json({error:'Invalid coordinates'});
  if(!Number.isInteger(radius)||radius<1000||radius>25000) return res.status(400).json({error:'Radius must be between 1,000 and 25,000 metres'});
  const origin={lat,lon}, headers={'X-API-Key':key,Accept:'application/json'}, now=Date.now();
  try {
    const nearby=await json(`https://api.openaq.org/v3/locations?coordinates=${lat},${lon}&radius=${radius}&limit=100`,headers);
    const map=new Map((nearby.results??[]).filter(x=>x.id&&sensorsOf(x).length).map(x=>[x.id,x]));
    if(Math.abs(lat-DEFAULT.lat)<0.001&&Math.abs(lon-DEFAULT.lon)<0.001&&!map.has(DEFAULT.id)) {
      const fallback=await json(`https://api.openaq.org/v3/locations/${DEFAULT.id}`,headers).catch(()=>null);
      if(fallback?.results?.[0]) map.set(DEFAULT.id,fallback.results[0]);
    }
    if(requestedId && !map.has(requestedId)) {
      const explicit=await json(`https://api.openaq.org/v3/locations/${requestedId}`,headers).catch(()=>null);
      if(explicit?.results?.[0]) map.set(requestedId,explicit.results[0]);
    }
    const sortedCandidates=[...map.values()].sort((a,b)=>(validTime(b.datetimeLast?.utc)??0)-(validTime(a.datetimeLast?.utc)??0));
    const candidates=requestedId && map.has(requestedId)
      ? [map.get(requestedId),...sortedCandidates.filter(x=>x.id!==requestedId).slice(0,11)]
      : sortedCandidates.slice(0,12);
    const results=await Promise.allSettled(candidates.map(x=>inspect(x,headers,now,origin)));
    const stations=results.filter(x=>x.status==='fulfilled').map(x=>x.value);
    if(!stations.length) return res.status(200).json({station:null,source:'OpenAQ',fetchedAt:new Date(now).toISOString(),dataStatus:'unavailable',freshness:{maximumAgeHours:24,currentReadings:0,staleReadings:0,invalidReadings:0},readings:[],staleReadings:[],invalidReadings:[],stations:[],stationsDiscovered:nearby.results?.length??0});
    let selected=requestedId?stations.find(x=>x.location.id===requestedId):null;
    if(!selected) { selected=stations[0]; for(const s of stations.slice(1)) if(better(s,selected)) selected=s; }
    const loc=selected.location;
    res.setHeader('Cache-Control','s-maxage=90, stale-while-revalidate=180');
    return res.status(200).json({
      station:loc.name??'Unknown monitoring station',provider:loc.provider?.name??'Unknown',source:'OpenAQ',
      locationId:loc.id,coordinates:loc.coordinates??null,distanceMeters:selected.distanceMeters,
      searchCenter:{latitude:lat,longitude:lon},searchRadiusMeters:radius,stationsDiscovered:nearby.results?.length??0,
      stationsChecked:stations.length,stations:stations.map(summary).sort((a,b)=>(a.distanceMeters??Infinity)-(b.distanceMeters??Infinity)),
      fetchedAt:new Date(now).toISOString(),dataStatus:statusOf(selected),
      freshness:{maximumAgeHours:24,currentReadings:selected.readings.length,staleReadings:selected.staleReadings.length,invalidReadings:selected.invalidReadings.length},
      readings:selected.readings,staleReadings:selected.staleReadings,invalidReadings:selected.invalidReadings
    });
  } catch(error) {
    console.error('Air quality API error:',error.message);
    return res.status(502).json({error:'Failed to retrieve air-quality data from OpenAQ',detail:error.status?`OpenAQ HTTP ${error.status}`:'Network or timeout error'});
  }
}