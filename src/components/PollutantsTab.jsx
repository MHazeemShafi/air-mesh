import { Info, MapPin } from 'lucide-react';
import { POLLUTANTS, WEATHER } from '../constants';
import { formatTime } from '../utils/formatters';
import LocationStationPicker from './LocationStationPicker';

export default function PollutantsTab({
  currentCount,
  latestReading,
  freshness,
  renderPollutantGrid,
  stationData,
  locationLabel,
  onChooseLocation,
  onChooseStation
}) {
  const stationName = stationData?.station || 'No station selected';
  const sourceName = stationData?.source || stationData?.provider || 'Data source unavailable';

  return (
    <div className="page-content" id="panel-pollutants">
      <section className="page-title">
        <span className="eyebrow">SENSOR MEASUREMENTS</span>
        <h1>Explore the readings.</h1>
        <p>Individual observations from your selected monitoring station. Historical values remain labelled as stale and are not presented as current conditions.</p>
      </section>

      <LocationStationPicker stationData={stationData} locationLabel={locationLabel} onChooseLocation={onChooseLocation} onChooseStation={onChooseStation} />

      <div className="measurement-context">
        <MapPin size={17} />
        <div><strong>{stationName}</strong><small>{locationLabel || stationData?.locality || 'Selected area'} · {sourceName}</small></div>
      </div>

      <div className="measurement-summary">
        <div><span className="eyebrow">FRESH MEASUREMENTS</span><strong>{currentCount}</strong><small>Available within the freshness window</small></div>
        <div><span className="eyebrow">LATEST OBSERVATION</span><strong className="summary-time">{latestReading ? formatTime(latestReading.time) : 'Unavailable'}</strong><small>{freshness}</small></div>
      </div>

      <section className="section-block">
        <div className="section-heading">
          <div><span className="eyebrow">01 / AIR POLLUTANTS</span><h2>Pollutant measurements</h2><p>Particulate matter and gaseous observations reported by the station.</p></div>
        </div>
        {renderPollutantGrid(POLLUTANTS)}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><span className="eyebrow">02 / ENVIRONMENT</span><h2>Weather measurements</h2><p>Additional atmospheric and meteorological observations.</p></div>
        </div>
        {renderPollutantGrid(WEATHER)}
      </section>

      <div className="info-note">
        <Info size={18} />
        <p>Missing readings are not treated as zero. Values retain the units supplied by the source. This page presents individual sensor observations and does not calculate an official composite CPCB AQI.</p>
      </div>
    </div>
  );
}
