import {
  Activity, AlertCircle, AlertTriangle, ArrowUpRight,
  Clock, Cloud, Database, HeartPulse, Info, MapPin, Radio, RefreshCw
} from 'lucide-react';
import MapView from './MapView';
import LocationStationPicker from './LocationStationPicker';
import Accordion from './Accordion';
import { POLLUTANTS, WEATHER } from '../constants';
import './SkeletonUI.css';
import { formatTime, getReading, getOverallAirSummary, getPollutantAirInfo } from '../utils/formatters';

function SkeletonBlock({ className = '' }) {
  return <span className={`airmesh-skeleton-block ${className}`} aria-hidden="true" />;
}

function OverviewSkeleton() {
  return (
    <div className="airmesh-overview-skeleton" role="status" aria-label="Loading air quality dashboard">
      <span className="airmesh-skeleton-sr">Loading monitoring data and dashboard layout…</span>
      <section className="airmesh-skeleton-hero">
        <div className="airmesh-skeleton-hero-copy">
          <SkeletonBlock className="sk-line sk-line-short" />
          <SkeletonBlock className="sk-title" />
          <SkeletonBlock className="sk-title sk-title-medium" />
          <SkeletonBlock className="sk-line sk-line-wide" />
          <SkeletonBlock className="sk-line sk-line-medium" />
          <SkeletonBlock className="sk-button" />
        </div>
        <div className="airmesh-skeleton-reading">
          <SkeletonBlock className="sk-line sk-line-medium" />
          <SkeletonBlock className="sk-reading-value" />
          <SkeletonBlock className="sk-line sk-line-short" />
          <SkeletonBlock className="sk-line sk-line-wide" />
        </div>
      </section>
      <div className="airmesh-skeleton-stats">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="airmesh-skeleton-stat" key={index}>
            <SkeletonBlock className="sk-stat-icon" />
            <div><SkeletonBlock className="sk-line sk-line-short" /><SkeletonBlock className="sk-stat-value" /></div>
          </div>
        ))}
      </div>
      <section className="airmesh-skeleton-section">
        <div className="airmesh-skeleton-section-heading">
          <div><SkeletonBlock className="sk-line sk-line-short" /><SkeletonBlock className="sk-section-title" /><SkeletonBlock className="sk-line sk-line-medium" /></div>
          <SkeletonBlock className="sk-button sk-button-small" />
        </div>
        <div className="airmesh-skeleton-measurement">
          <SkeletonBlock className="sk-line sk-line-short" />
          <SkeletonBlock className="sk-reading-value sk-reading-value-small" />
          <SkeletonBlock className="sk-line sk-line-wide" />
          <SkeletonBlock className="sk-line sk-line-medium" />
        </div>
      </section>
      <section className="airmesh-skeleton-section">
        <div className="airmesh-skeleton-section-heading">
          <div><SkeletonBlock className="sk-line sk-line-short" /><SkeletonBlock className="sk-section-title" /></div>
        </div>
        <div className="airmesh-skeleton-map">
          <SkeletonBlock className="sk-map-road sk-map-road-one" />
          <SkeletonBlock className="sk-map-road sk-map-road-two" />
          <SkeletonBlock className="sk-map-marker" />
        </div>
      </section>
    </div>
  );
}

export default function OverviewTab({
  stationData,
  status,
  error,
  refreshing,
  fetchData,
  lastFetch,
  latestReading,
  pm25,
  freshness,
  currentCount,
  staleCount,
  invalidCount,
  changeTab,
  renderPollutantGrid,
  locationLabel,
  onChooseLocation,
  onChooseStation
}) {
  // Exclude PM2.5 from the "other pollutants" list so it's not redundantly shown
  const otherPollutants = POLLUTANTS.filter(p => p.id !== 'pm25');
  const airSummary = getOverallAirSummary(stationData?.readings || []);
  // Historical observations must never receive a current air-quality category.
  const pm25Info = pm25?.isStale ? null : getPollutantAirInfo('pm25', pm25);

  if (status === 'loading' && !stationData) {
    return (
      <div className="page-content" role="tabpanel" id="panel-overview" aria-labelledby="tab-overview">
        <LocationStationPicker stationData={stationData} locationLabel={locationLabel} onChooseLocation={onChooseLocation} onChooseStation={onChooseStation} busy={refreshing} />
        <OverviewSkeleton />
      </div>
    );
  }

  return (
    <div className="page-content" role="tabpanel" id="panel-overview" aria-labelledby="tab-overview">
      <LocationStationPicker stationData={stationData} locationLabel={locationLabel} onChooseLocation={onChooseLocation} onChooseStation={onChooseStation} busy={refreshing} />
      <section className="hero">
        <div className="hero-atmosphere" />

        <div className="hero-topline">
          <span className="hero-kicker">
            <span className="hero-status-mark" />
            LOCAL ENVIRONMENTAL MONITORING
          </span>

          <span className="hero-location">
            <MapPin size={14} />
            {locationLabel || 'Choose a monitoring area'}
          </span>
        </div>

        <div className="hero-main">
          <div className="hero-copy">
            <span className="hero-overline">
              A CLEARER VIEW OF THE AIR AROUND YOU
            </span>

            <h1>
              Breathe with<br />
              <span>awareness.</span>
            </h1>

            <p>
              Understand local air measurements, explore environmental
              conditions, and make more informed everyday decisions.
            </p>

            <button
              type="button"
              className="hero-link"
              onClick={() => changeTab('Pollutants')}
            >
              View station measurements <ArrowUpRight size={16} />
            </button>
          </div>

          <div className="hero-reading">
            <div className="reading-heading">
              <span className="reading-indicator" />
              {status === 'stale' ? 'LAST RECORDED PM2.5' : status === 'available' ? 'CURRENT PM2.5 MEASUREMENT' : 'PM2.5 MEASUREMENT'}
            </div>

            <div className="hero-reading-number">
              {pm25 ? pm25.value : '--'}
              <span>{pm25?.unit || 'µg/m³'}</span>
            </div>

            {pm25Info && (
              <div className={`hero-reading-status category-${pm25Info.categoryInfo.slug}`}>
                <strong>{pm25Info.categoryInfo.label}</strong>
                <span>{pm25Info.categoryInfo.summary}</span>
              </div>
            )}

            <div className="reading-meta">
              <span>{pm25?.isStale ? 'Historical measurement' : 'Reported measurement'}</span>
              <span className={`freshness-label ${freshness.toLowerCase().replaceAll(' ', '-')}`}>
                {freshness}
              </span>
            </div>

            <div className="reading-timestamp">
              <Clock size={13} />
              {pm25
                ? formatTime(pm25.time)
                : 'Waiting for readings'}
            </div>
          </div>
        </div>

        <div className="hero-footer">
          <span>
            <Radio size={14} />
            {stationData?.provider || 'CPCB'} / {stationData?.source || 'OpenAQ'}
          </span>

          <span>
            {latestReading
              ? `Latest sensor reading: ${formatTime(latestReading.time)}`
              : 'Waiting for sensor data'}
          </span>
        </div>
      </section>

      {status === 'available' && airSummary ? (
        <section className={`today-air-summary category-${airSummary.categoryInfo.slug}`} aria-labelledby="today-air-heading">
          <div className="today-air-heading">
            <span className="eyebrow">TODAY'S AIR QUALITY</span>
            <h2 id="today-air-heading">What Does Today’s Air Mean?</h2>
          </div>
          <div className="today-air-status">
            <span className="today-air-label">Overall guide</span>
            <strong>{airSummary.categoryInfo.label}</strong>
            <p>{airSummary.categoryInfo.summary}</p>
          </div>
          <div className="today-air-details">
            <div>
              <small>Main pollutant</small>
              <strong>{airSummary.mainPollutant}</strong>
              <p>{airSummary.explanation}</p>
            </div>
            <div>
              <small>Who should be careful</small>
              <strong>{airSummary.categoryInfo.health}</strong>
            </div>
          </div>
          <div className="today-air-action">
            <span>What should I do?</span>
            <strong>{airSummary.categoryInfo.precaution}</strong>
          </div>
        </section>
      ) : status === 'available' ? (
        <section className="today-air-summary category-unavailable" aria-label="Air quality summary unavailable">
          <div className="today-air-heading">
            <span className="eyebrow">TODAY'S AIR QUALITY</span>
            <h2>What Does Today’s Air Mean?</h2>
          </div>
          <div className="today-air-status">
            <strong>Reading details unavailable</strong>
            <p>A simple category cannot be calculated until a supported, current pollutant reading is available.</p>
          </div>
        </section>
      ) : null}

      <section className="quick-stats" aria-label="Summary statistics">
        <div className="quick-stat">
          <span className="stat-icon">
            <MapPin size={17} />
          </span>
          <div>
            <small>MONITORING STATIONS</small>
            <strong>{stationData?.stationsChecked ?? 1}</strong>
          </div>
        </div>

        <div className="quick-stat">
          <span className="stat-icon">
            <Activity size={17} />
          </span>
          <div>
            <small>CURRENT READINGS</small>
            <strong>{currentCount}</strong>
          </div>
        </div>

        <div className="quick-stat">
          <span className="stat-icon">
            <Clock size={17} />
          </span>
          <div>
            <small>LAST SENSOR UPDATE</small>
            <strong className="stat-time">
              {latestReading
                ? formatTime(latestReading.time)
                : 'Unavailable'}
            </strong>
          </div>
        </div>

        <div className="quick-stat">
          <span className="stat-icon">
            <Database size={17} />
          </span>
          <div>
            <small>DATA PROVIDER</small>
            <strong>{stationData?.provider || 'OpenAQ'}</strong>
          </div>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">01 / STATION MEASUREMENTS</span>
            <h2>What is the air reporting?</h2>
            <p>{stationData?.station || 'Monitoring station not selected'}</p>
          </div>

          <button
            type="button"
            className="outline-button"
            onClick={fetchData}
            disabled={refreshing}
            aria-label="Refresh air quality sensor data"
          >
            <RefreshCw
              size={14}
              className={refreshing ? 'spin' : ''}
            />
            {refreshing ? 'Updating' : 'Refresh data'}
          </button>
        </div>

        {status === 'loading' && (
          <div className="notice-card" role="status">
            <RefreshCw className="spin" size={18} />
            Retrieving monitoring station data...
          </div>
        )}

        {status === 'error' && (
          <div className="notice-card error-card" role="alert">
            <AlertCircle size={20} />
            <div>
              <strong>Unable to retrieve sensor data</strong>
              <p>{error}</p>
              <button type="button" className="text-button" onClick={fetchData}>
                Try again
              </button>
            </div>
          </div>
        )}

        {status === 'stale' && (
          <div className="notice-card" role="status">
            <AlertTriangle size={20} />
            <div>
              <strong>Showing last available observations — not live conditions</strong>
              <p>These are genuine OpenAQ measurements, but they are older than 24 hours. Check each timestamp before interpreting the values.</p>
            </div>
          </div>
        )}

        {status === 'unavailable' && (
          <div className="notice-card" role="status">
            <AlertTriangle size={20} />
            No valid OpenAQ measurements are currently available from nearby stations.
          </div>
        )}

        {(status === 'available' || status === 'stale') && (
          <>
            <div className="measurement-feature">
              <div className="measurement-feature-top">
                <div>
                  <span className="eyebrow">FINE PARTICULATE MATTER</span>
                  <h3>PM2.5 concentration</h3>
                </div>

                <span className="measurement-icon">
                  <Cloud size={24} />
                </span>
              </div>

              <div className="measurement-number">
                <strong>{pm25 ? pm25.value : '--'}</strong>
                <span>{pm25?.unit || 'µg/m³'}</span>
              </div>

              {pm25Info && (
                <div className={`measurement-explanation category-${pm25Info.categoryInfo.slug}`}>
                  <strong>{pm25Info.categoryInfo.label}</strong>
                  <p>{pm25Info.categoryInfo.summary} {pm25Info.explanation}</p>
                  <p><strong>What to do:</strong> {pm25Info.categoryInfo.precaution}</p>
                </div>
              )}

              <div className="measurement-bottom">
                <span>Sensor-reported value</span>
                <span>
                  {pm25
                    ? formatTime(pm25.time)
                    : 'No PM2.5 reading'}
                </span>
              </div>
            </div>

            <div className="info-note">
              <Info size={18} />
              <p>
                This is a PM2.5 measurement, not an official CPCB AQI.
                Official AQI calculation requires relevant pollutant
                sub-indices and prescribed averaging periods.
              </p>
            </div>

            <Accordion
              title="Other pollutant measurements"
              subtitle="Expand to explore additional chemical and particulate readings"
            >
              {renderPollutantGrid(otherPollutants)}
            </Accordion>

            <Accordion
              title="Weather and environmental conditions"
              subtitle="Temperature, humidity and wind measurements"
            >
              {renderPollutantGrid(WEATHER)}
            </Accordion>
          </>
        )}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">02 / GEOGRAPHIC CONTEXT</span>
            <h2>Pollution levels around this area.</h2>
            <p>Compare current pollutant readings across nearby monitoring stations.</p>
          </div>

          <span className="small-tag">{stationData?.stationsChecked ?? 1} STATIONS CHECKED</span>
        </div>

        <div className="map-panel">
          <div className="map-heading">
            <div>
              <strong>{stationData?.station || 'Monitoring station not selected'}</strong>
              <small>{locationLabel || 'Choose a monitoring area'}</small>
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

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">03 / DATA TRANSPARENCY</span>
            <h2>Know where the numbers come from.</h2>
            <p>Measurement age, validation and source information.</p>
          </div>
        </div>

        <Accordion
          title="Data quality and timestamps"
          subtitle="View current, stale and invalid reading counts"
        >
          <div className="quality-grid">
            <div><small>CURRENT</small><strong>{currentCount}</strong></div>
            <div><small>STALE</small><strong>{staleCount}</strong></div>
            <div><small>INVALID</small><strong>{invalidCount}</strong></div>
            <div><small>MAXIMUM AGE</small><strong>24h</strong></div>
          </div>

          <div className="metadata-list">
            <div>
              <span>API fetched</span>
              <strong>{formatTime(stationData?.fetchedAt)}</strong>
            </div>
            <div>
              <span>Latest measurement</span>
              <strong>{formatTime(latestReading?.time)}</strong>
            </div>
            <div>
              <span>Last browser fetch</span>
              <strong>{formatTime(lastFetch)}</strong>
            </div>
            <div>
              <span>Provider</span>
              <strong>{stationData?.provider || 'Unavailable'}</strong>
            </div>
            <div>
              <span>Source</span>
              <strong>{stationData?.source || 'Unavailable'}</strong>
            </div>
          </div>
        </Accordion>
      </section>

      <section className="cta-panel">
        <div className="cta-icon">
          <HeartPulse size={23} />
        </div>

        <div>
          <span className="eyebrow">HEALTH & ENVIRONMENT</span>
          <h2>Understand what air measurements can tell you.</h2>
          <p>
            Learn how to interpret observations, check measurement age and understand general exposure considerations.
          </p>
        </div>

        <button
          type="button"
          className="solid-button"
          onClick={() => changeTab('Health guidance')}
        >
          Health guidance <ArrowUpRight size={16} />
        </button>
      </section>

      <footer className="page-footer">
        <span>AIRMESH / LOCAL AIR MONITORING</span>
        <span>OBSERVATIONS / {stationData?.source || 'SOURCE NOT AVAILABLE'}</span>
      </footer>
    </div>
  );
}
