-- Run once in the Supabase SQL Editor before deploying the location-specific alert code.
ALTER TABLE public.air_alert_preferences
  ADD COLUMN IF NOT EXISTS location_id BIGINT,
  ADD COLUMN IF NOT EXISTS station_name TEXT,
  ADD COLUMN IF NOT EXISTS station_provider TEXT,
  ADD COLUMN IF NOT EXISTS station_locality TEXT,
  ADD COLUMN IF NOT EXISTS station_latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS station_longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS location_label TEXT;

-- Preserve existing subscribers' current Kadri/Mangaluru alert behaviour.
UPDATE public.air_alert_preferences
SET location_id = COALESCE(location_id, 44513),
    station_name = COALESCE(station_name, 'Kadri, Mangaluru - KSPCB'),
    station_provider = COALESCE(station_provider, 'KSPCB / OpenAQ'),
    station_locality = COALESCE(station_locality, 'Mangaluru, Karnataka, India'),
    station_latitude = COALESCE(station_latitude, 12.889),
    station_longitude = COALESCE(station_longitude, 74.842),
    location_label = COALESCE(location_label, 'Mangaluru, Karnataka, India')
WHERE location_id IS NULL
   OR station_latitude IS NULL
   OR station_longitude IS NULL;

CREATE INDEX IF NOT EXISTS air_alert_preferences_location_id_idx
  ON public.air_alert_preferences (location_id);
