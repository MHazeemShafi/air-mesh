export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const query = String(req.query?.q ?? '').trim();
  if (query.length < 2 || query.length > 120) return res.status(400).json({ error: 'Enter a location name between 2 and 120 characters.' });
  try {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '6');
    url.searchParams.set('addressdetails', '1');
    const response = await fetch(url, {
      headers: { 'User-Agent': 'AirMesh/1.0 (air-quality dashboard)', 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return res.status(502).json({ error: 'Location search provider is temporarily unavailable.' });
    const results = (await response.json()).map(item => ({
      label: item.display_name,
      latitude: Number(item.lat),
      longitude: Number(item.lon),
      type: item.type,
      category: item.category
    })).filter(item => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ results });
  } catch (error) {
    console.error('Geocoding error:', error.message);
    return res.status(502).json({ error: 'Unable to search for this location right now.' });
  }
}