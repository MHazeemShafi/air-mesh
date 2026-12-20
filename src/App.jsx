import { useEffect, useMemo, useRef, useState } from 'react';
import GradientWave from './components/GradientWave';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import OverviewTab from './components/OverviewTab';
import LocationStationPicker from './components/LocationStationPicker';
import PollutantsTab from './components/PollutantsTab';
import StationTab from './components/StationTab';
import HealthTab from './components/HealthTab';
import AlertsTab from './components/AlertsTab';
import AIHelper from './components/AIHelper/AIHelper.jsx';

import {
  API_URL, REFRESH_INTERVAL, DEFAULT_THRESHOLDS,
  POLLUTANT_UNITS, NAV_ITEMS
} from './constants';
import {
  getReading, getAge, getFreshness,
  readJsonResponse, getApiMessage,
  getPollutantAirInfo, getPollutantGuidance, formatTime
} from './utils/formatters';

import './alerts.css';

export default function App() {
  const [stationData, setStationData] = useState(null);
  const initialCenter = { lat: 12.889, lon: 74.842, label: 'Mangaluru, Karnataka, India' };
  const searchCenterRef = useRef(initialCenter);
  const [locationLabel, setLocationLabel] = useState(initialCenter.label);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [lastFetch, setLastFetch] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState('Overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [email, setEmail] = useState('');
  const [profile, setProfile] = useState('respiratory_sensitive');
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [selectedPollutants, setSelectedPollutants] = useState(['pm25']);
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);
  const [alertStationId, setAlertStationId] = useState('');
  const [alertStationMeta, setAlertStationMeta] = useState(null);

  const [subscribeStatus, setSubscribeStatus] = useState('');
  const [subscribeLoading, setSubscribeLoading] = useState(false);

  const [settingsEmail, setSettingsEmail] = useState('');
  const [settingsRequestStatus, setSettingsRequestStatus] = useState('');
  const [settingsRequestLoading, setSettingsRequestLoading] = useState(false);

  const [manageToken, setManageToken] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (
      params.get('manageAlerts') ||
      params.get('alert-settings') ||
      ''
    );
  });

  const [manageLoading, setManageLoading] = useState(false);
  const [manageSaving, setManageSaving] = useState(false);
  const [manageStatus, setManageStatus] = useState('');
  const [manageError, setManageError] = useState('');

  const requestRef = useRef(false);

  const freshReadings = stationData?.readings || [];
  const staleReadings = stationData?.staleReadings || [];
  const readings = [
    ...freshReadings,
    ...staleReadings
      .filter(stale => !freshReadings.some(fresh => fresh.parameter === stale.parameter))
      .map(reading => ({ ...reading, isStale: true }))
  ];

  const latestReading = useMemo(() => {
    if (!readings.length) return null;
    return readings.reduce((latest, current) => {
      return new Date(current.time) > new Date(latest.time) ? current : latest;
    });
  }, [readings]);

  const pm25 = getReading(readings, 'pm25');
  const currentCount = stationData?.freshness?.currentReadings ?? readings.length;
  const staleCount = stationData?.freshness?.staleReadings ?? 0;
  const invalidCount = stationData?.freshness?.invalidReadings ?? 0;

  const sensorAge = getAge(latestReading?.time);
  const freshness = getFreshness(sensorAge);

  const fetchData = async (options = {}) => {
    if (requestRef.current) return;

    requestRef.current = true;
    setRefreshing(true);

    try {
      const center = options.center || searchCenterRef.current;
      const params = new URLSearchParams({ lat: String(center.lat), lon: String(center.lon), radius: '25000' });
      if (options.locationId) params.set('locationId', String(options.locationId));
      const response = await fetch(`${API_URL}?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });

      if (!response.ok) {
        throw new Error(`Server returned HTTP ${response.status}`);
      }

      const data = await response.json();

      if (!Array.isArray(data.readings)) {
        throw new Error('Invalid API response: readings are missing');
      }

      setStationData(data);
      setLastFetch(new Date());
      setError('');
      setStatus(data.readings.length ? 'available' : data.staleReadings?.length ? 'stale' : 'unavailable');
    } catch (err) {
      setError(err.message || 'Unable to retrieve station data');
      setStatus('error');
    } finally {
      requestRef.current = false;
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, REFRESH_INTERVAL);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!manageToken) return;

    let cancelled = false;

    const loadSettings = async () => {
      setActiveTab('Email alerts');
      setManageLoading(true);
      setManageError('');
      setManageStatus('');

      try {
        const response = await fetch(
          `/api/manage-alert-settings?token=${encodeURIComponent(manageToken)}`,
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
            cache: 'no-store'
          }
        );

        const data = await readJsonResponse(response);

        if (!response.ok) {
          throw new Error(
            getApiMessage(data.error, 'Unable to load your settings.')
          );
        }

        if (cancelled) return;

        setProfile(data.profile || 'respiratory_sensitive');
        setAlertsEnabled(data.enabled === true);

        const validPollutants = Array.isArray(data.pollutants)
          ? data.pollutants.filter(id => Object.hasOwn(POLLUTANT_UNITS, id))
          : ['pm25'];

        setSelectedPollutants(validPollutants);

        const nextThresholds = { ...DEFAULT_THRESHOLDS };
        for (const id of validPollutants) {
          const val = data.thresholds?.[id]?.value;
          if (val !== undefined && val !== null) {
            nextThresholds[id] = String(val);
          }
        }

        setThresholds(nextThresholds);
        setAlertStationId(data.locationId ? String(data.locationId) : '');
        setAlertStationMeta(data.locationId ? { locationId: data.locationId, station: data.stationName || 'Saved monitoring station', provider: data.stationProvider || 'OpenAQ', locality: data.stationLocality || '', coordinates: data.stationCoordinates || null, locationLabel: data.locationLabel || '' } : null);
        setManageStatus('Your current notification settings have loaded.');
      } catch (err) {
        if (!cancelled) {
          setManageError(err.message || 'Unable to load settings.');
        }
      } finally {
        if (!cancelled) {
          setManageLoading(false);
        }
      }
    };

    loadSettings();
    return () => { cancelled = true; };
  }, [manageToken]);

  const buildPreferences = () => {
    const cleanThresholds = {};

    if (selectedPollutants.length === 0) {
      throw new Error('Select at least one pollutant.');
    }

    for (const id of selectedPollutants) {
      const val = Number(thresholds[id]);
      if (!Number.isFinite(val) || val <= 0 || val > 100000) {
        throw new Error(`Enter a valid threshold for ${id.toUpperCase()}.`);
      }
      cleanThresholds[id] = {
        value: val,
        unit: POLLUTANT_UNITS[id]
      };
    }

    const effectiveStationId = alertStationId || stationData?.locationId;
    const listedStation = (stationData?.stations || []).find(item => String(item.locationId) === String(effectiveStationId));
    const currentStation = listedStation || (stationData?.locationId && String(stationData.locationId) === String(effectiveStationId) ? { locationId: stationData.locationId, station: stationData.station, provider: stationData.provider, locality: stationData.locality, coordinates: stationData.coordinates } : null);
    const chosenStation = currentStation || alertStationMeta;
    if (!chosenStation?.locationId || chosenStation?.coordinates?.latitude == null || chosenStation?.coordinates?.longitude == null) throw new Error('Choose a monitoring station with valid coordinates before subscribing.');
    return { profile, enabled: alertsEnabled, pollutants: selectedPollutants, thresholds: cleanThresholds, frequency: 'important', locationId: Number(chosenStation.locationId), stationName: chosenStation.station || 'Monitoring station', stationProvider: chosenStation.provider || 'OpenAQ', stationLocality: chosenStation.locality || '', stationCoordinates: chosenStation.coordinates, locationLabel: chosenStation.locationLabel || locationLabel || chosenStation.locality || '' };
  };

  const handleSubscribe = async event => {
    event.preventDefault();
    setSubscribeStatus('');
    setSubscribeLoading(true);

    try {
      const preferences = buildPreferences();

      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          email,
          preferences
        })
      });

      const data = await readJsonResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiMessage(
            data.error || data.message,
            `Subscription failed (${response.status}).`
          )
        );
      }

      setSubscribeStatus(
        getApiMessage(
          data.message,
          'Check your inbox to confirm your subscription.'
        )
      );
      setEmail('');
    } catch (err) {
      setSubscribeStatus(err.message || 'Unable to subscribe.');
    } finally {
      setSubscribeLoading(false);
    }
  };

  const handleRequestSettings = async event => {
    event.preventDefault();
    setSettingsRequestStatus('');
    setSettingsRequestLoading(true);

    try {
      const response = await fetch('/api/request-alert-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ email: settingsEmail })
      });

      const data = await readJsonResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiMessage(data.error || data.message, 'Unable to request a settings link.')
        );
      }

      setSettingsRequestStatus(
        getApiMessage(
          data.message,
          'If your verified subscription exists, a settings link will be sent to your email.'
        )
      );
      setSettingsEmail('');
    } catch (err) {
      setSettingsRequestStatus(err.message || 'Unable to request a settings link.');
    } finally {
      setSettingsRequestLoading(false);
    }
  };

  const handleSaveSettings = async event => {
    event.preventDefault();
    setManageStatus('');
    setManageError('');
    setManageSaving(true);

    try {
      const preferences = buildPreferences();

      const response = await fetch('/api/manage-alert-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({
          token: manageToken,
          ...preferences
        })
      });

      const data = await readJsonResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiMessage(data.error, 'Unable to save your preferences.')
        );
      }

      setManageStatus(
        getApiMessage(data.message, 'Your notification settings have been saved.')
      );
    } catch (err) {
      setManageError(err.message || 'Unable to save settings.');
    } finally {
      setManageSaving(false);
    }
  };

  const closeManageSettings = () => {
    setManageToken('');
    setManageStatus('');
    setManageError('');

    const url = new URL(window.location.href);
    url.searchParams.delete('manageAlerts');
    url.searchParams.delete('alert-settings');
    window.history.replaceState({}, '', url);

    setActiveTab('Email alerts');
  };

  const togglePollutant = id => {
    setSelectedPollutants(current => (
      current.includes(id)
        ? current.filter(item => item !== id)
        : [...current, id]
    ));
  };

  const changeTab = name => {
    setActiveTab(name);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderPollutantGrid = items => (
    <div className="pollutant-grid">
      {items.map(item => {
        const reading = getReading(readings, item.id);
        const Icon = item.icon;
        const airInfo = reading?.isStale ? null : getPollutantAirInfo(item.id, reading);
        const pollutantGuidance = getPollutantGuidance(item.id);

        if (item.id === 'temperature' || item.id === 'relativehumidity' || item.id === 'wind_speed' || item.id === 'wind_direction') {
          return (
            <article className="pollutant-item weather-item" key={item.id}>
              <span className="pollutant-icon"><Icon size={18} /></span>
              <div className="pollutant-copy">
                <strong>{item.name}</strong>
                <small>{item.description || 'Weather measurement'}</small>
              </div>
              <div className="pollutant-value">
                <strong>{reading ? reading.value : '—'}</strong>
                <small>{reading ? `${reading.unit || ''}${reading.isStale ? ` · STALE (${formatTime(reading.time)})` : ''}` : 'No data'}</small>
              </div>
            </article>
          );
        }

        return (
          <article
            className={`pollutant-item pollutant-item-readable ${airInfo ? `air-category-${airInfo.categoryInfo.slug}` : 'air-category-unavailable'}`}
            key={item.id}
          >
            <div className="pollutant-card-top">
              <span className="pollutant-icon"><Icon size={18} /></span>
              <div className="pollutant-copy">
                <strong>{item.name}</strong>
                <small>{item.description}</small>
              </div>
              {airInfo && (
                <span className={`air-category-badge category-${airInfo.categoryInfo.slug}`}>
                  {airInfo.categoryInfo.label}
                </span>
              )}
            </div>

            <div className="pollutant-readable-value">
              <strong>{reading ? reading.value : '—'}</strong>
              <span>{reading ? `${reading.unit || ''}${reading.isStale ? ` · STALE (${formatTime(reading.time)})` : ''}` : 'No data'}</span>
              {reading?.isStale ? <small>Historical measurement · not used for current severity</small> : airInfo ? <small>{airInfo.categoryInfo.summary}</small> : reading ? <small>Measurement available; health category not assessed.</small> : <small>No recent measurement available.</small>}
            </div>

            <details className="pollutant-guidance-details">
              <summary>{reading ? 'Understand this measurement' : 'About this pollutant'}</summary>
              <div className="pollutant-guidance">
                {reading?.isStale && (
                  <p><strong>Reading status</strong>This is a historical measurement and is not used to assess current air quality. Check its timestamp before interpreting it.</p>
                )}
                {!reading && (
                  <p><strong>Reading status</strong>No sufficiently recent measurement is available for this pollutant. The information below explains the pollutant, not current exposure at this station.</p>
                )}
                <p><strong>What it measures</strong>{pollutantGuidance?.explanation || item.description}</p>
                <p><strong>Common sources</strong>{pollutantGuidance?.sources || 'Sources vary by location and activity.'}</p>
                <p><strong>Health impact</strong>{pollutantGuidance?.healthImpact || airInfo?.categoryInfo.health || 'Health effects depend on concentration and exposure duration.'}</p>
                <p><strong>What to do</strong>{pollutantGuidance?.advice || airInfo?.categoryInfo.precaution || 'Check local public-health guidance and reduce exposure if you notice symptoms.'}</p>
                <p><strong>Mask note</strong>{pollutantGuidance?.maskNote || 'Choose protection based on the pollutant; particulate respirators do not remove gases.'}</p>
              </div>
            </details>
          </article>
        );
      })}
    </div>
  );

  return (
    <>
      <GradientWave />

      <div className="airmesh-content">
        <div className="app-shell">
          <Sidebar
            sidebarOpen={sidebarOpen}
            setSidebarOpen={setSidebarOpen}
            activeTab={activeTab}
            changeTab={changeTab}
            status={status}
            locationLabel={locationLabel}
          />

          <main className="main-area">
            <Topbar
              activeTab={activeTab}
              status={status}
              refreshing={refreshing}
              fetchData={fetchData}
              setSidebarOpen={setSidebarOpen}
            />

            {activeTab === 'Overview' && (
              <OverviewTab
                stationData={stationData}
                status={status}
                error={error}
                refreshing={refreshing}
                fetchData={fetchData}
                lastFetch={lastFetch}
                latestReading={latestReading}
                pm25={pm25}
                freshness={freshness}
                currentCount={currentCount}
                staleCount={staleCount}
                invalidCount={invalidCount}
                changeTab={changeTab}
                renderPollutantGrid={renderPollutantGrid}
                locationLabel={locationLabel}
                onChooseLocation={place => { const center = { lat: place.latitude, lon: place.longitude, label: place.label }; searchCenterRef.current = center; setLocationLabel(place.label); fetchData({ center }); }}
                onChooseStation={locationId => fetchData({ locationId })}
              />
            )}

            {activeTab === 'Pollutants' && (
              <PollutantsTab
                currentCount={currentCount}
                latestReading={latestReading}
                freshness={freshness}
                renderPollutantGrid={renderPollutantGrid}
                stationData={stationData}
                locationLabel={locationLabel}
                onChooseLocation={place => { const center = { lat: place.latitude, lon: place.longitude, label: place.label }; searchCenterRef.current = center; setLocationLabel(place.label); fetchData({ center }); }}
                onChooseStation={locationId => fetchData({ locationId })}
              />
            )}

            {activeTab === 'Station' && (
              <StationTab
                stationData={stationData}
                currentCount={currentCount}
                staleCount={staleCount}
                invalidCount={invalidCount}
                latestReading={latestReading}
                locationLabel={locationLabel}
                onChooseLocation={place => { const center = { lat: place.latitude, lon: place.longitude, label: place.label }; searchCenterRef.current = center; setLocationLabel(place.label); fetchData({ center }); }}
                onChooseStation={locationId => fetchData({ locationId })}
              />
            )}

            {activeTab === 'Health guidance' && (
              <HealthTab stationData={stationData} locationLabel={locationLabel} onChooseLocation={place => { const center = { lat: place.latitude, lon: place.longitude, label: place.label }; searchCenterRef.current = center; setLocationLabel(place.label); fetchData({ center }); }} onChooseStation={locationId => fetchData({ locationId })} />
            )}

            {activeTab === 'Email alerts' && (
              <AlertsTab
                manageToken={manageToken}
                manageLoading={manageLoading}
                manageSaving={manageSaving}
                manageStatus={manageStatus}
                manageError={manageError}
                handleSaveSettings={handleSaveSettings}
                closeManageSettings={closeManageSettings}
                profile={profile}
                setProfile={setProfile}
                alertsEnabled={alertsEnabled}
                setAlertsEnabled={setAlertsEnabled}
                selectedPollutants={selectedPollutants}
                togglePollutant={togglePollutant}
                thresholds={thresholds}
                setThresholds={setThresholds}
                email={email}
                setEmail={setEmail}
                subscribeLoading={subscribeLoading}
                subscribeStatus={subscribeStatus}
                handleSubscribe={handleSubscribe}
                settingsEmail={settingsEmail}
                setSettingsEmail={setSettingsEmail}
                settingsRequestLoading={settingsRequestLoading}
                settingsRequestStatus={settingsRequestStatus}
                handleRequestSettings={handleRequestSettings}
                selectedStationId={alertStationId || (stationData?.locationId ? String(stationData.locationId) : '')}
                savedStation={alertStationMeta}
                alertLocationLabel={locationLabel}
                stationData={stationData}
                stationPickerBusy={refreshing}
                onAlertLocationChoose={place => { const center = { lat: place.latitude, lon: place.longitude, label: place.label }; searchCenterRef.current = center; setLocationLabel(place.label); setAlertStationId(''); setAlertStationMeta(null); fetchData({ center }); }}
                onAlertStationChange={id => { setAlertStationId(String(id)); const match = (stationData?.stations || []).find(item => String(item.locationId) === String(id)); if (match) setAlertStationMeta(match); fetchData({ locationId: id }); }}
              />
            )}
          </main>

          <nav className="mobile-bottom-nav" role="navigation" aria-label="Mobile Navigation">
            {NAV_ITEMS.map(({ name, icon: Icon }) => (
              <button
                key={name}
                type="button"
                className={activeTab === name ? 'active' : ''}
                onClick={() => changeTab(name)}
                aria-label={name}
              >
                <Icon size={18} aria-hidden="true" />
                <span>
                  {name === 'Health guidance'
                    ? 'Health'
                    : name === 'Email alerts'
                      ? 'Alerts'
                      : name}
                </span>
              </button>
            ))}
          </nav>
        </div>
        <AIHelper pageContext={activeTab} locationLabel={locationLabel} stationData={stationData} dataStatus={status} />
      </div>
    </>
  );
}
