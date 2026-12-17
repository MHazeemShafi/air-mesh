import { useState } from 'react';
import { Globe2, MapPin, Search, Radio, ChevronDown } from 'lucide-react';

export default function LocationStationPicker({ stationData, locationLabel, onChooseLocation, onChooseStation, busy, selectedStationId }) {
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    setError('');
    setPlaces([]);
    try {
      const response = await fetch(`/api/geocode?q=${encodeURIComponent(query.trim())}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Location search failed.');
      if (!data.results?.length) throw new Error('No matching places found. Try a city, district or landmark.');
      setPlaces(data.results);
    } catch (err) {
      setError(err.message || 'Unable to search for this location.');
    } finally {
      setSearching(false);
    }
  }

  const stations = stationData?.stations || [];
  const selectedId = selectedStationId || (stationData?.locationId ? String(stationData.locationId) : '');
  const selectedStation = stations.find(item => String(item.locationId) === String(selectedId));
  const currentName = selectedStation?.station || stationData?.station || 'Choose a monitoring station';

  return (
    <details className="location-picker">
      <summary className="location-picker-summary">
        <span className="location-picker-summary-icon"><Globe2 size={18} /></span>
        <span className="location-picker-summary-copy">
          <strong>Monitoring location</strong>
          <small>{locationLabel || 'Mangaluru, Karnataka, India'} · {currentName}</small>
        </span>
        <span className="location-picker-summary-action">Change location <ChevronDown size={16} /></span>
      </summary>

      <div className="location-picker-body">
        <p className="location-picker-help">Search for a city or place, then select a nearby reporting station.</p>
        <form className="location-search-form" onSubmit={submit}>
          <label htmlFor="airmesh-location-search">Search city or place</label>
          <div className="location-search-row">
            <input id="airmesh-location-search" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. Bengaluru, India" maxLength={120} />
            <button className="solid-button" type="submit" disabled={searching || query.trim().length < 2}>
              <Search size={15} /> {searching ? 'Searching…' : 'Search'}
            </button>
          </div>
        </form>

        {error && <p className="location-picker-error" role="alert">{error}</p>}

        {places.length > 0 && (
          <div className="location-search-results">
            <strong>Choose a place</strong>
            {places.map((place, index) => (
              <button key={`${place.latitude}-${place.longitude}-${index}`} type="button" onClick={() => { setPlaces([]); setQuery(place.label.split(',').slice(0, 2).join(',')); onChooseLocation(place); }}>
                <MapPin size={15} /><span>{place.label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="station-picker-row">
          <div className="station-picker-current">
            <Radio size={16} />
            <div><small>SELECTED AREA</small><strong>{locationLabel || 'Mangaluru, Karnataka, India'}</strong></div>
          </div>
          <label className="station-select-label" htmlFor="airmesh-station-select">Monitoring station</label>
          <select id="airmesh-station-select" value={selectedId} disabled={busy || !stations.length} onChange={event => onChooseStation(event.target.value)}>
            {!stations.length && <option value="">No stations found nearby</option>}
            {stations.map(station => (
              <option key={station.locationId} value={String(station.locationId)}>
                {station.station}{station.distanceMeters != null ? ` · ${(station.distanceMeters / 1000).toFixed(1)} km` : ''} · {station.dataStatus === 'available' ? 'Fresh' : station.dataStatus === 'stale' ? 'Stale' : 'No readings'}
              </option>
            ))}
          </select>
        </div>
        <div className="location-picker-foot">
          <span>{stations.length} stations checked</span>
          <span>OpenAQ measurements · OpenStreetMap search</span>
        </div>
      </div>
    </details>
  );
}
