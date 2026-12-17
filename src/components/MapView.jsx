import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { STATION } from '../constants';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

export default function MapView({ stationData }) {
  const element = useRef(null);
  const mapRef = useRef(null);
  const latitude = stationData?.coordinates?.latitude ?? STATION.lat;
  const longitude = stationData?.coordinates?.longitude ?? STATION.lng;
  const stationName = stationData?.station || STATION.name;
  const provider = stationData?.provider || 'CPCB';

  useEffect(() => {
    const container = element.current;
    if (!container || mapRef.current) return;

    let map;
    try {
      map = L.map(container, {
        scrollWheelZoom: false,
        zoomControl: true,
        preferCanvas: true
      }).setView([latitude, longitude], 14);
      mapRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      const marker = L.marker([latitude, longitude]).addTo(map);
      const popup = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = stationName;
      const details = document.createElement('div');
      details.textContent = `${provider} · OpenAQ`;
      popup.append(title, details);
      marker.bindPopup(popup);

      const resizeMap = () => {
        if (map && mapRef.current === map) {
          map.invalidateSize({ animate: false, pan: false });
        }
      };
      const observer = new ResizeObserver(resizeMap);
      observer.observe(container);
      map.whenReady(() => requestAnimationFrame(resizeMap));

      return () => {
        observer.disconnect();
        map.remove();
        if (mapRef.current === map) mapRef.current = null;
      };
    } catch (error) {
      console.error('AirMesh map initialization failed:', error);
      if (map) map.remove();
      mapRef.current = null;
    }
  }, [latitude, longitude, stationName, provider]);

  return (
    <div
      ref={element}
      className="map-canvas"
      role="region"
      aria-label={`${stationName} air quality monitoring station interactive map`}
    />
  );
}
