import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, MapPin } from 'lucide-react';
import L from 'leaflet';
import { STATION } from '../constants';
import { getPollutantAirInfo } from '../utils/formatters';

const POLLUTANT_OPTIONS = [
  { id: 'pm25', label: 'PM2.5' },
  { id: 'pm10', label: 'PM10' },
  { id: 'o3', label: 'Ozone' },
  { id: 'no2', label: 'Nitrogen dioxide' },
  { id: 'so2', label: 'Sulphur dioxide' },
  { id: 'co', label: 'Carbon monoxide' }
];

const CATEGORY_COLORS = {
  good: '#25845B',
  moderate: '#D5A12A',
  poor: '#E78327',
  unhealthy: '#D84C43',
  'very-unhealthy': '#A8324A',
  severe: '#70243B',
  unavailable: '#71808D'
};

function stationMeasurement(station, pollutant) {
  if (station?.dataStatus !== 'available') return null;
  return (station.measurements || []).find(item => item.parameter === pollutant) || null;
}

function stationCategory(station, pollutant) {
  const reading = stationMeasurement(station, pollutant);
  if (!reading) return { label: 'No current reading', slug: 'unavailable', color: CATEGORY_COLORS.unavailable };
  const info = getPollutantAirInfo(pollutant, reading);
  if (!info || info.category === 'not_assessed') {
    return { label: 'Not assessed', slug: 'unavailable', color: CATEGORY_COLORS.unavailable };
  }
  const slug = info.categoryInfo.slug;
  return { label: info.categoryInfo.label, slug, color: CATEGORY_COLORS[slug] || CATEGORY_COLORS.unavailable };
}

export default function MapView({ stationData, onChooseStation }) {
  const element = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const chooseStationRef = useRef(onChooseStation);
  const [pollutant, setPollutant] = useState('pm25');

  const stations = useMemo(() => {
    const items = Array.isArray(stationData?.stations) ? [...stationData.stations] : [];
    if (stationData?.locationId && !items.some(item => String(item.locationId) === String(stationData.locationId))) {
      items.unshift({
        locationId: stationData.locationId,
        station: stationData.station,
        locality: stationData.locality,
        provider: stationData.provider,
        coordinates: stationData.coordinates,
        dataStatus: stationData.dataStatus,
        measurements: stationData.readings || []
      });
    }
    return items.filter(item =>
      Number.isFinite(Number(item.coordinates?.latitude)) &&
      Number.isFinite(Number(item.coordinates?.longitude))
    );
  }, [stationData]);

  const selectedId = stationData?.locationId == null ? '' : String(stationData.locationId);
  const centerLat = stationData?.coordinates?.latitude ?? STATION.lat;
  const centerLon = stationData?.coordinates?.longitude ?? STATION.lng;

  useEffect(() => { chooseStationRef.current = onChooseStation; }, [onChooseStation]);

  useEffect(() => {
    const container = element.current;
    if (!container || mapRef.current) return undefined;

    const map = L.map(container, {
      scrollWheelZoom: false,
      zoomControl: true,
      preferCanvas: true
    }).setView([centerLat, centerLon], 11);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);

    const observer = new ResizeObserver(() => map.invalidateSize({ animate: false, pan: false }));
    observer.observe(container);
    map.whenReady(() => requestAnimationFrame(() => map.invalidateSize({ animate: false, pan: false })));

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds = [];

    stations.forEach(station => {
      const lat = Number(station.coordinates.latitude);
      const lon = Number(station.coordinates.longitude);
      const category = stationCategory(station, pollutant);
      const reading = stationMeasurement(station, pollutant);
      const selected = String(station.locationId) === selectedId;
      const marker = L.circleMarker([lat, lon], {
        radius: selected ? 10 : 7,
        color: selected ? '#173C56' : '#FFFFFF',
        weight: selected ? 3 : 2,
        fillColor: category.color,
        fillOpacity: 0.95
      }).addTo(layer);

      const popup = document.createElement('div');
      popup.className = 'airmesh-map-popup';
      const title = document.createElement('strong');
      title.textContent = station.station || 'Monitoring station';
      const place = document.createElement('div');
      place.textContent = station.locality || station.provider || 'OpenAQ station';
      const value = document.createElement('div');
      value.className = 'airmesh-map-popup-value';
      value.textContent = reading ? `${pollutant.toUpperCase()}: ${reading.value} ${reading.unit || ''}` : `${pollutant.toUpperCase()}: no current reading`;
      const status = document.createElement('div');
      status.textContent = category.label;
      popup.append(title, place, value, status);
      marker.bindPopup(popup);
      marker.on('click', () => {
        if (String(station.locationId) !== selectedId && chooseStationRef.current) {
          chooseStationRef.current(String(station.locationId));
        }
      });
      bounds.push([lat, lon]);
    });

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    } else {
      map.setView([centerLat, centerLon], 10);
    }
  }, [stations, pollutant, selectedId, centerLat, centerLon]);

  const assessedCount = stations.filter(station => stationCategory(station, pollutant).slug !== 'unavailable').length;

  return (
    <div className="pollution-map-wrap">
      <div className="pollution-map-toolbar">
        <label htmlFor="airmesh-map-pollutant">
          <Activity size={15} />
          Map pollutant
        </label>
        <select id="airmesh-map-pollutant" value={pollutant} onChange={event => setPollutant(event.target.value)}>
          {POLLUTANT_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </div>
      <div
        ref={element}
        className="map-canvas pollution-map-canvas"
        role="region"
        aria-label={`Interactive ${pollutant.toUpperCase()} pollution-level map`}
      />
      <div className="pollution-map-legend" aria-label="Pollution level map legend">
        {[
          ['good', 'Good'],
          ['moderate', 'Moderate'],
          ['poor', 'Poor'],
          ['unhealthy', 'Unhealthy'],
          ['very-unhealthy', 'Very unhealthy'],
          ['severe', 'Severe'],
          ['unavailable', 'No current data']
        ].map(([slug, label]) => (
          <span key={slug}><i style={{ backgroundColor: CATEGORY_COLORS[slug] }} />{label}</span>
        ))}
      </div>
      <div className="pollution-map-note">
        <MapPin size={13} />
        {assessedCount} of {stations.length} stations have a current, assessable {pollutant.toUpperCase()} reading. Select a marker to open that station. Categories are pollutant-specific guidance, not an official CPCB AQI.
      </div>
    </div>
  );
}
