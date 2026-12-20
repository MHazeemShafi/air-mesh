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

const CATEGORY_INTENSITY = {
  good: 0.12,
  moderate: 0.3,
  poor: 0.48,
  unhealthy: 0.68,
  'very-unhealthy': 0.86,
  severe: 1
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
  const canvasRef = useRef(null);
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

    const canvas = document.createElement('canvas');
    canvas.className = 'airmesh-heat-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);
    canvasRef.current = canvas;

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false, pan: false });
      drawHeat();
    });
    function drawHeat() {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      stationsRef.current.forEach(station => {
        const reading = stationMeasurement(station, pollutantRef.current);
        if (!reading) return;
        const category = stationCategory(station, pollutantRef.current);
        const intensity = CATEGORY_INTENSITY[category.slug];
        if (!intensity) return;
        const point = map.latLngToContainerPoint([
          Number(station.coordinates.latitude),
          Number(station.coordinates.longitude)
        ]);
        const radius = Math.max(48, Math.min(92, 48 + intensity * 42));
        const gradient = ctx.createRadialGradient(point.x, point.y, 2, point.x, point.y, radius);
        gradient.addColorStop(0, category.color + 'D9');
        gradient.addColorStop(0.28, category.color + 'A8');
        gradient.addColorStop(0.68, category.color + '45');
        gradient.addColorStop(1, category.color + '00');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    const stationsRef = { current: stations };
    const pollutantRef = { current: pollutant };
    map.on('moveend zoomend', drawHeat);
    observer.observe(container);
    map.whenReady(() => requestAnimationFrame(() => {
      map.invalidateSize({ animate: false, pan: false });
      drawHeat();
    }));

    return () => {
      observer.disconnect();
      map.off('moveend zoomend', drawHeat);
      map.remove();
      canvasRef.current = null;
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  const stationsRef = useRef(stations);
  const pollutantRef = useRef(pollutant);
  useEffect(() => { stationsRef.current = stations; pollutantRef.current = pollutant; }, [stations, pollutant]);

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
        radius: selected ? 6 : 4,
        color: '#FFFFFF',
        weight: selected ? 2 : 1.5,
        fillColor: category.color,
        fillOpacity: 1
      }).addTo(layer);

      const popup = document.createElement('div');
      popup.className = 'airmesh-map-popup';
      const title = document.createElement('strong');
      title.textContent = station.station || 'Monitoring station';
      const place = document.createElement('div');
      place.textContent = station.locality || station.provider || 'OpenAQ station';
      const value = document.createElement('div');
      value.className = 'airmesh-map-popup-value';
      value.textContent = reading ? pollutant.toUpperCase() + ': ' + reading.value + ' ' + (reading.unit || '') : pollutant.toUpperCase() + ': no current reading';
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

    if (bounds.length > 1) map.fitBounds(bounds, { padding: [24, 24], maxZoom: 12 });
    else if (bounds.length === 1) map.setView(bounds[0], 12);
    else map.setView([centerLat, centerLon], 10);

    requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const width = element.current.clientWidth;
      const height = element.current.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      stations.forEach(station => {
        const reading = stationMeasurement(station, pollutant);
        if (!reading) return;
        const category = stationCategory(station, pollutant);
        if (!CATEGORY_INTENSITY[category.slug]) return;
        const point = map.latLngToContainerPoint([Number(station.coordinates.latitude), Number(station.coordinates.longitude)]);
        const radius = Math.max(48, Math.min(92, 48 + CATEGORY_INTENSITY[category.slug] * 42));
        const gradient = ctx.createRadialGradient(point.x, point.y, 2, point.x, point.y, radius);
        gradient.addColorStop(0, category.color + 'D9');
        gradient.addColorStop(0.28, category.color + 'A8');
        gradient.addColorStop(0.68, category.color + '45');
        gradient.addColorStop(1, category.color + '00');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }, [stations, pollutant, selectedId, centerLat, centerLon]);

  const assessedCount = stations.filter(station => stationCategory(station, pollutant).slug !== 'unavailable').length;

  return (
    <div className="pollution-map-wrap">
      <div className="pollution-map-toolbar">
        <label htmlFor="airmesh-map-pollutant"><Activity size={15} />Map pollutant</label>
        <select id="airmesh-map-pollutant" value={pollutant} onChange={event => setPollutant(event.target.value)}>
          {POLLUTANT_OPTIONS.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </div>
      <div ref={element} className="map-canvas pollution-map-canvas" role="region" aria-label={'Interactive ' + pollutant.toUpperCase() + ' pollution heat map'} />
      <div className="pollution-map-legend" aria-label="Pollution level map legend">
        {[
          ['good', 'Good'], ['moderate', 'Moderate'], ['poor', 'Poor'],
          ['unhealthy', 'Unhealthy'], ['very-unhealthy', 'Very unhealthy'],
          ['severe', 'Severe'], ['unavailable', 'No current data']
        ].map(([slug, label]) => (
          <span key={slug}><i style={{ backgroundColor: CATEGORY_COLORS[slug] }} />{label}</span>
        ))}
      </div>
      <div className="pollution-map-note">
        <MapPin size={13} />
        {assessedCount}/{stations.length} stations have current {pollutant.toUpperCase()} data. Coloured areas show indicative station-level severity, not measured pollution between stations or official CPCB AQI.
      </div>
    </div>
  );
}
