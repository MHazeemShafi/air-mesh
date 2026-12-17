import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSupabase } from './_supabase.js';
import { sendBrevoEmail } from './_lib/send-brevo.js';

const MAX_READING_AGE_MS = 24 * 60 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

export const ALLOWED_UNITS = {
  pm25: 'µg/m³',
  pm10: 'µg/m³',
  o3: 'µg/m³',
  no2: 'ppb',
  so2: 'ppb',
  co: 'ppb',
  no: 'ppb',
  nox: 'ppb'
};

export function getIndiaDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export function generateUnsubscribeSignature(subscriberId) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.CRON_SECRET || 'airmesh-secret';
  return createHmac('sha256', secret).update(String(subscriberId)).digest('hex');
}

export function authenticateCron(req) {
  const secret = process.env.CRON_SECRET;
  const authorization = req.headers?.authorization || '';

  if (!secret || !authorization.startsWith('Bearer ')) {
    return false;
  }

  const supplied = Buffer.from(
    authorization.slice(7)
  );

  const expected = Buffer.from(secret);

  return (
    supplied.length === expected.length &&
    timingSafeEqual(supplied, expected)
  );
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

export function formatMeasurementTime(timestamp) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  }).format(new Date(timestamp));
}

export function getCurrentReadings(payload) {
  if (
    payload?.dataStatus !== 'available' ||
    !Array.isArray(payload.readings)
  ) {
    throw new Error('AirMesh readings are unavailable.');
  }

  const now = Date.now();
  const currentReadings = {};

  for (const reading of payload.readings) {
    const parameter = String(
      reading?.parameter || ''
    ).toLowerCase();

    if (!Object.hasOwn(ALLOWED_UNITS, parameter)) {
      continue;
    }

    const value = Number(reading.value);
    const unit = reading.unit;
    // CRITICAL FIX: air-quality.js returns reading.time, but reading.timestamp fallback is also supported
    const rawTime = reading.time || reading.timestamp;
    const timestamp = Date.parse(rawTime);

    if (
      !Number.isFinite(value) ||
      value < 0 ||
      unit !== ALLOWED_UNITS[parameter] ||
      !Number.isFinite(timestamp)
    ) {
      continue;
    }

    const age = now - timestamp;

    if (
      age > MAX_READING_AGE_MS ||
      age < -FUTURE_TOLERANCE_MS
    ) {
      continue;
    }

    // Keep the newest valid measurement for each pollutant.
    if (
      !currentReadings[parameter] ||
      timestamp > currentReadings[parameter].timestamp
    ) {
      currentReadings[parameter] = {
        value,
        unit,
        timestamp,
        time: rawTime
      };
    }
  }

  return currentReadings;
}

export function findExceededThresholds(preference, readings) {
  const pollutants = Array.isArray(preference.pollutants)
    ? preference.pollutants
    : [];

  const thresholds = preference.thresholds || {};
  const exceeded = [];

  for (const pollutant of pollutants) {
    if (!Object.hasOwn(ALLOWED_UNITS, pollutant)) {
      continue;
    }

    const threshold = thresholds[pollutant];
    const reading = readings[pollutant];

    if (!threshold || !reading) {
      continue;
    }

    const thresholdValue = Number(threshold.value);

    if (
      !Number.isFinite(thresholdValue) ||
      thresholdValue <= 0 ||
      threshold.unit !== ALLOWED_UNITS[pollutant]
    ) {
      continue;
    }

    if (reading.value > thresholdValue) {
      exceeded.push({
        pollutant,
        value: reading.value,
        threshold: thresholdValue,
        unit: reading.unit,
        timestamp: reading.timestamp
      });
    }
  }

  return exceeded;
}

export function buildEmailHtml(exceeded, unsubscribeUrl, appUrl, station = {}) {
  const rows = exceeded.map(item => `
    <tr>
      <td style="padding:12px;border-bottom:1px solid #e5ebe5">
        <strong>${escapeHtml(item.pollutant.toUpperCase())}</strong>
      </td>
      <td style="padding:12px;border-bottom:1px solid #e5ebe5">
        ${escapeHtml(item.value)} ${escapeHtml(item.unit)}
      </td>
      <td style="padding:12px;border-bottom:1px solid #e5ebe5">
        ${escapeHtml(item.threshold)} ${escapeHtml(item.unit)}
      </td>
      <td style="padding:12px;border-bottom:1px solid #e5ebe5">
        ${escapeHtml(formatMeasurementTime(item.timestamp))}
      </td>
    </tr>
  `).join('');

  return `
    <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;color:#26382b;line-height:1.6">
      <div style="padding:24px;background:#203d2a;color:white;border-radius:10px 10px 0 0">
        <h1 style="margin:0;font-size:23px">AirMesh</h1>
        <p style="margin:5px 0 0;color:#c7dfca">Daily air-quality notification</p>
      </div>

      <div style="padding:24px;border:1px solid #e1e9e1;border-top:0">
        <h2 style="font-size:19px">Your selected thresholds were exceeded</h2>

        <p>
          The latest eligible measurements from
          <strong>${escapeHtml(station.stationName || 'Selected monitoring station')}</strong>
          ${station.stationLocality ? `(${escapeHtml(station.stationLocality)})` : ''} exceeded one or more thresholds in your notification settings.
        </p>

        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;font-size:13px">
            <thead>
              <tr style="background:#f0f5ef;text-align:left">
                <th style="padding:12px">Pollutant</th>
                <th style="padding:12px">Measured</th>
                <th style="padding:12px">Your threshold</th>
                <th style="padding:12px">Measurement time</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
            </tbody>
          </table>
        </div>

        <p style="margin-top:22px;font-size:13px;color:#647267">
          These notifications compare measurements with the thresholds
          you selected. They are not official CPCB AQI readings,
          medical advice, or a prediction of health effects.
        </p>

        <p style="font-size:13px;color:#647267">
          Measurements are from your selected station${station.stationProvider ? ` (${escapeHtml(station.stationProvider)})` : ''}. Station measurements may not represent conditions at your exact location.
        </p>

        <p style="margin-top:24px">
          <a href="${escapeHtml(appUrl)}"
             style="display:inline-block;padding:11px 18px;background:#315b3d;color:white;text-decoration:none;border-radius:6px;font-weight:600">
            Open AirMesh
          </a>
        </p>

        <hr style="border:0;border-top:1px solid #e1e9e1;margin:28px 0 16px" />

        <p style="font-size:12px;color:#849087;line-height:1.5">
          AirMesh · Breathe with awareness<br/>
          You received this email because you subscribed to daily threshold notifications from AirMesh.<br/>
          <a href="${escapeHtml(unsubscribeUrl)}" style="color:#b35456;text-decoration:underline">
            Unsubscribe from all alerts
          </a>
        </p>
      </div>
    </div>
  `;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({
      error: 'Method not allowed'
    });
  }

  if (!authenticateCron(req)) {
    return res.status(401).json({
      error: 'Unauthorized'
    });
  }

  try {
    const appUrl = process.env.APP_URL;

    if (!appUrl) {
      throw new Error('APP_URL is not configured.');
    }

    const supabase = getSupabase();

    const today = getIndiaDate();

    const { data: preferences, error: preferencesError } =
      await supabase
        .from('air_alert_preferences')
        .select(`
          subscriber_id,
          profile,
          enabled,
          pollutants,
          thresholds,
          frequency,
          location_id,
          station_name,
          station_provider,
          station_locality,
          station_latitude,
          station_longitude,
          location_label,
          last_notification_date
        `)
        .eq('enabled', true);

    if (preferencesError) throw preferencesError;

    if (!preferences || preferences.length === 0) {
      return res.status(200).json({
        message: 'No enabled notification preferences.',
        sent: 0,
        skipped: 0,
        failed: 0
      });
    }

    const subscriberIds = preferences.map(
      preference => preference.subscriber_id
    );

    const { data: subscribers, error: subscribersError } =
      await supabase
        .from('email_subscribers')
        .select('id, email')
        .in('id', subscriberIds)
        .eq('is_verified', true)
        .eq('is_active', true);

    if (subscribersError) throw subscribersError;

    const subscriberMap = new Map(
      (subscribers || []).map(subscriber => [
        subscriber.id,
        subscriber
      ])
    );

    let sent = 0;
    let skipped = 0;
    let failed = 0;
    const stationReadingCache = new Map();

    for (const preference of preferences) {
      const subscriber = subscriberMap.get(
        preference.subscriber_id
      );

      if (
        !subscriber ||
        preference.last_notification_date === today
      ) {
        skipped++;
        continue;
      }

      const stationId = Number(preference.location_id || 44513);
      const stationLatitude = Number(preference.station_latitude ?? 12.889);
      const stationLongitude = Number(preference.station_longitude ?? 74.842);
      if (!Number.isInteger(stationId) || stationId <= 0 || !Number.isFinite(stationLatitude) || !Number.isFinite(stationLongitude)) {
        skipped++;
        console.warn('Skipping alert with invalid saved station:', preference.subscriber_id);
        continue;
      }

      const cacheKey = `${stationId}:${stationLatitude}:${stationLongitude}`;
      try {
        if (!stationReadingCache.has(cacheKey)) {
          stationReadingCache.set(cacheKey, (async () => {
            const url = new URL('/api/air-quality', appUrl);
            url.searchParams.set('lat', String(stationLatitude));
            url.searchParams.set('lon', String(stationLongitude));
            url.searchParams.set('radius', '25000');
            url.searchParams.set('locationId', String(stationId));
            const response = await fetch(url, {
              headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
            });
            if (!response.ok) throw new Error(`Air-quality API returned HTTP ${response.status}.`);
            const payload = await response.json();
            if (Number(payload.locationId) !== stationId) throw new Error('The saved station is no longer available in the nearby station results.');
            return { payload, readings: getCurrentReadings(payload) };
          })());
        }
        const stationResult = await stationReadingCache.get(cacheKey);
        const readings = stationResult.readings;
        if (Object.keys(readings).length === 0) {
          skipped++;
          continue;
        }
        const exceeded = findExceededThresholds(preference, readings);
        if (exceeded.length === 0) {
          skipped++;
          continue;
        }

        const station = {
          stationName: preference.station_name || stationResult.payload.station || 'Selected monitoring station',
          stationProvider: preference.station_provider || stationResult.payload.provider || 'OpenAQ',
          stationLocality: preference.station_locality || preference.location_label || ''
        };

      const sig = generateUnsubscribeSignature(subscriber.id);
      const unsubscribeUrl = `${appUrl.replace(/\/$/, '')}/api/unsubscribe?id=${subscriber.id}&sig=${sig}`;

      try {
        await sendBrevoEmail({
          to: subscriber.email,
          subject: 'AirMesh: Your selected air-quality threshold was exceeded',
          htmlContent: buildEmailHtml(exceeded, unsubscribeUrl, appUrl, station),
          textContent: [
            'AirMesh daily air-quality notification',
            '',
            `Station: ${station.stationName}${station.stationLocality ? `, ${station.stationLocality}` : ''}`,
            `Provider: ${station.stationProvider}`,
            'One or more of your selected thresholds were exceeded.',
            '',
            ...exceeded.map(item =>
              `${item.pollutant.toUpperCase()}: ${item.value} ${item.unit} (your threshold: ${item.threshold} ${item.unit}). Measured: ${formatMeasurementTime(item.timestamp)}`
            ),
            '',
            'These are threshold notifications, not official CPCB AQI readings or medical advice.',
            `Open AirMesh: ${appUrl}`,
            '',
            `Unsubscribe: ${unsubscribeUrl}`
          ].join('\n')
        });

        // Record the date only after Brevo accepts the email.
        const { error: updateError } = await supabase
          .from('air_alert_preferences')
          .update({
            last_notification_date: today,
            updated_at: new Date().toISOString()
          })
          .eq('subscriber_id', preference.subscriber_id);

        if (updateError) throw updateError;

        await supabase
          .from('email_subscribers')
          .update({
            last_alert_sent_at: new Date().toISOString()
          })
          .eq('id', subscriber.id);

        sent++;
      } catch (emailOrUpdateError) {
        failed++;

        console.error(
          'AirMesh notification failed for subscriber:',
          subscriber.id,
          emailOrUpdateError
        );
      }
      } catch (stationError) {
        skipped++;
        stationReadingCache.delete(cacheKey);
        console.warn('AirMesh station alert check skipped:', stationId, stationError.message);
      }
    }

    return res.status(200).json({
      message: 'Daily AirMesh notification check completed.',
      date: today,
      sent,
      skipped,
      failed
    });

  } catch (error) {
    console.error(
      'Daily AirMesh notification error:',
      error
    );

    return res.status(500).json({
      error: 'The daily notification check could not be completed.'
    });
  }
}
