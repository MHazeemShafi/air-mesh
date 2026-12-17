import { Clock, Cloud, HeartPulse, Info, Leaf, MapPin } from 'lucide-react';
import LocationStationPicker from './LocationStationPicker';

export default function HealthTab({ stationData, locationLabel, onChooseLocation, onChooseStation }) {
  const stationName = stationData?.station || 'No monitoring station selected';
  const selectedLocation = locationLabel || stationData?.locality || 'Selected area';
  const source = stationData?.source || stationData?.provider || 'Source unavailable';

  return (
    <div className="page-content health-page" id="panel-health">
      <section className="page-title">
        <span className="eyebrow">ENVIRONMENT & WELLBEING</span>
        <h1>Understand your exposure.</h1>
        <p>Practical information for interpreting outdoor air-quality measurements. This is educational guidance, not a personal medical assessment.</p>
      </section>

      <LocationStationPicker stationData={stationData} locationLabel={locationLabel} onChooseLocation={onChooseLocation} onChooseStation={onChooseStation} />

      <div className="health-context" aria-label="Selected monitoring context">
        <span className="health-context-icon"><MapPin size={17} /></span>
        <div>
          <span className="eyebrow">YOUR SELECTED MONITORING AREA</span>
          <strong>{selectedLocation}</strong>
          <small>{stationName} · {source}</small>
        </div>
      </div>

      <div className="guidance-intro">
        <div className="guidance-intro-icon"><Leaf size={24} /></div>
        <div>
          <span className="eyebrow">A MORE INFORMED APPROACH</span>
          <h2>Air quality can affect people differently.</h2>
          <p>Children, older adults, and people with respiratory or cardiovascular conditions may be more sensitive to air pollution. Individual responses vary.</p>
        </div>
      </div>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">01 / UNDERSTANDING PM2.5</span>
            <h2>Why fine particles matter</h2>
            <p>Three useful things to know when reviewing particle measurements.</p>
          </div>
        </div>
        <div className="guidance-grid">
          <article className="guidance-card">
            <span className="guidance-card-icon"><Cloud size={19} /></span>
            <h3>Fine particles</h3>
            <p>PM2.5 describes airborne particles 2.5 micrometres wide or smaller. They can travel deep into the respiratory system.</p>
          </article>
          <article className="guidance-card">
            <span className="guidance-card-icon"><HeartPulse size={19} /></span>
            <h3>Individual sensitivity</h3>
            <p>Some people are more sensitive to pollution. Personal health needs and professional medical advice should guide decisions.</p>
          </article>
          <article className="guidance-card">
            <span className="guidance-card-icon"><Clock size={19} /></span>
            <h3>Measurement time</h3>
            <p>Check when the sensor recorded a value. A delayed observation may not represent current outdoor conditions.</p>
          </article>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <span className="eyebrow">02 / PRACTICAL AWARENESS</span>
            <h2>How to read the information</h2>
            <p>Use these checks when reviewing local measurements.</p>
          </div>
        </div>
        <div className="guidance-list">
          <div><span>01</span><section><strong>Check the timestamp</strong><p>Use the sensor measurement time, not the time this page was refreshed.</p></section></div>
          <div><span>02</span><section><strong>Look beyond one pollutant</strong><p>Different pollutants have different sources and health considerations.</p></section></div>
          <div><span>03</span><section><strong>Consider your surroundings</strong><p>Traffic, construction, weather and indoor sources can affect exposure.</p></section></div>
          <div><span>04</span><section><strong>Follow professional advice</strong><p>People with existing health conditions should follow guidance from their healthcare professional.</p></section></div>
        </div>
      </section>

      <div className="info-note health-disclaimer">
        <Info size={18} />
        <p>
          Measurements shown here come from <strong>{stationName}</strong> in <strong>{selectedLocation}</strong>. A monitoring station represents its own sampling location, not every street, neighbourhood or indoor environment. AirMesh does not diagnose, predict or treat health conditions.
        </p>
      </div>
    </div>
  );
}
