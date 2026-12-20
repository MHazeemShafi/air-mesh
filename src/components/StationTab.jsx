import { MapPin } from 'lucide-react';
import MapView from './MapView';
import Accordion from './Accordion';
import { formatTime } from '../utils/formatters';
import LocationStationPicker from './LocationStationPicker';

export default function StationTab({
  stationData,
  currentCount,
  staleCount,
  invalidCount,
  latestReading,
  locationLabel,
  onChooseLocation,
  onChooseStation
}) {
  return (
    <div className="page-content" id="panel-station">
      <section className="page-title">
        <span className="eyebrow">MONITORING NETWORK</span>
        <h1>Monitoring station.</h1>
        <p>
          Details, data freshness and geographic context for the selected reporting station.
        </p>
      </section>

      <LocationStationPicker stationData={stationData} locationLabel={locationLabel} onChooseLocation={onChooseLocation} onChooseStation={onChooseStation} />

      <div className="station-detail-card">
        <div className="station-card-heading">
          <span className="station-symbol">
            <MapPin size={23} />
          </span>
          <span className="eyebrow">REGISTERED MONITORING LOCATION</span>
        </div>

        <h2>{stationData?.station || 'No monitoring station selected'}</h2>
        <p>{stationData?.locality || 'Selected OpenAQ monitoring location'}</p>

        <div className="quality-grid">
          <div>
            <small>PROVIDER</small>
            <strong>{stationData?.provider || 'Unavailable'}</strong>
          </div>
          <div>
            <small>DATA SOURCE</small>
            <strong>{stationData?.source || 'Unavailable'}</strong>
          </div>
          <div>
            <small>CURRENT</small>
            <strong>{currentCount}</strong>
          </div>
          <div>
            <small>STALE</small>
            <strong>{staleCount}</strong>
          </div>
        </div>

        <Accordion title="Technical station information">
          <div className="metadata-list">
            <div>
              <span>Invalid readings</span>
              <strong>{invalidCount}</strong>
            </div>
            <div>
              <span>Maximum reading age</span>
              <strong>{stationData?.freshness?.maximumAgeHours ?? 24} hours</strong>
            </div>
            <div>
              <span>Coordinates</span>
              <strong>{stationData?.coordinates?.latitude ?? '—'}, {stationData?.coordinates?.longitude ?? '—'}</strong>
            </div>
            <div>
              <span>Latest sensor reading</span>
              <strong>{formatTime(latestReading?.time)}</strong>
            </div>
            <div>
              <span>API fetched</span>
              <strong>{formatTime(stationData?.fetchedAt)}</strong>
            </div>
          </div>
        </Accordion>
      </div>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">LOCATION</span>
            <h2>{stationData?.station || 'No monitoring station selected'}</h2>
            <p>Geographic location of the selected reporting monitoring station.</p>
          </div>
        </div>

        <div className="map-panel">
          <div className="map-heading">
            <div>
              <strong>{stationData?.station || 'No monitoring station selected'}</strong>
              <small>{stationData?.locality || 'Selected monitoring location'}</small>
            </div>
            <span className="map-status">
              <span className="location-marker-dot" />
              MONITORING LOCATION
            </span>
          </div>

          <MapView stationData={stationData} onChooseStation={onChooseStation} />

          <div className="map-footer">
            <span>
              <MapPin size={13} />
              {stationData?.coordinates?.latitude ?? '—'}, {stationData?.coordinates?.longitude ?? '—'}
            </span>
            <span>Map data © OpenStreetMap contributors</span>
          </div>
        </div>
      </section>
    </div>
  );
}
