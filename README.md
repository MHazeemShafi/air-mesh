# AirMesh

**Location-aware air-quality monitoring and respiratory alerts**

AirMesh is a web application for viewing air-quality measurements from monitoring stations indexed by OpenAQ. Users can search an area, review available nearby stations, inspect reported pollutant concentrations, and configure email alerts for a selected station.

The default search area is Kadri, Mangaluru. Other locations depend on the stations and observations available through OpenAQ. AirMesh displays source-reported measurements and identifies data that is stale or unavailable. It does not generate substitute readings.

## Features

### Air-quality dashboard
- Displays available measurements for PM2.5, PM10, ozone, nitrogen dioxide, sulphur dioxide, carbon monoxide, nitric oxide and nitrogen oxides.
- Shows station details, provider information, units and observation timestamps when supplied by the source.
- Separates current, stale and unavailable measurements.
- Uses Leaflet for the station map and Recharts for data visualisation.

### Location and station discovery
- Searches for OpenAQ-indexed monitoring stations near the selected coordinates.
- Evaluates nearby stations and prioritises those with usable particulate measurements, followed by other current observations and recency.
- Supports selecting a returned station and requesting its measurements by station ID.
- Station coverage depends on the upstream data provider.

### Data validation
- Classifies observations older than 24 hours as stale.
- Rejects timestamps more than five minutes in the future.
- Rejects negative, non-numeric and malformed values.
- Resolves sensor parameters against station metadata to retain the reported pollutant and unit.

### Email alerts
- Supports respiratory-sensitive, general and custom alert preferences.
- Allows users to select pollutants and configure thresholds.
- Saves the selected station ID and station details with the alert preferences.
- Runs a scheduled check once per day at 09:00 IST.
- Sends an email when an eligible current measurement exceeds a configured threshold.

Email alerts are scheduled checks, not real-time notifications. Delivery depends on the availability of station data and the email provider.

### AirMesh assistant
- Provides information about AirMesh, pollutants, displayed readings, health guidance and alert settings.
- Uses a server-side Groq integration.
- Keeps the Groq API key out of the client application.
- Distinguishes current, stale and unavailable readings when responding to questions about dashboard data.

### Loading and accessibility
- Displays a skeleton layout while the initial dashboard request is loading.
- Keeps location and station controls available during loading.
- Retains existing readings during background refreshes.
- Includes a screen-reader loading status and reduced-motion support.

## Architecture

```mermaid
flowchart TD
    A[Selected location] --> B[OpenAQ API v3]
    B --> C[api/air-quality.js]
    C --> D[Validate observations and station metadata]
    D --> E[React dashboard]
    E --> F[Leaflet map and measurement charts]

    G[Vercel daily cron] --> H[api/daily-respiratory-alerts.js]
    H --> I[Load saved alert preferences]
    I --> J[Fetch selected station measurements]
    J --> K[Evaluate configured thresholds]
    K --> L[Brevo email API]

    M[Subscription and settings API routes] --> N[(Supabase PostgreSQL)]
    H --> N
```

## Technology

| Area | Technology |
|---|---|
| Frontend | React 18, Vite 6, JavaScript |
| Styling | CSS and CSS variables |
| Maps | Leaflet, OpenStreetMap |
| Charts | Recharts |
| Icons | Lucide React |
| Backend | Node.js serverless functions on Vercel |
| Database | Supabase PostgreSQL |
| Air-quality data | OpenAQ API v3 |
| Email | Brevo API |
| Assistant | Groq SDK |
| Hosting and scheduled jobs | Vercel |

## Data and limitations

AirMesh retrieves observations through OpenAQ. The original monitoring provider is displayed when the station metadata identifies it. CPCB or KSPCB attribution therefore applies only to stations identified as such by the source.

Coverage is determined by the stations indexed by OpenAQ. A location may have no nearby station, and a station may not report every pollutant. The latest API response does not guarantee that the underlying observation is recent; AirMesh checks the observation timestamp before treating a value as current.

AirMesh displays pollutant concentrations and source-reported units. It does not present instantaneous measurements as an official CPCB Air Quality Index.

## Project structure

```text
air-mesh/
├── api/
│   ├── _lib/
│   │   └── send-brevo.js
│   ├── _rate-limit.js
│   ├── _supabase.js
│   ├── air-quality.js
│   ├── ai-assistant.js
│   ├── daily-respiratory-alerts.js
│   ├── manage-alert-settings.js
│   ├── request-alert-settings.js
│   ├── subscribe.js
│   ├── unsubscribe.js
│   └── verify-subscription.js
├── src/
│   ├── components/
│   │   ├── AIHelper/
│   │   ├── AlertsTab.jsx
│   │   ├── Accordion.jsx
│   │   ├── GradientWave.jsx
│   │   ├── HealthTab.jsx
│   │   ├── MapView.jsx
│   │   ├── OverviewTab.jsx
│   │   ├── PollutantsTab.jsx
│   │   ├── Sidebar.jsx
│   │   ├── SkeletonUI.css
│   │   ├── StationTab.jsx
│   │   └── Topbar.jsx
│   ├── constants/
│   ├── utils/
│   ├── App.jsx
│   ├── alerts.css
│   ├── main.jsx
│   └── styles.css
├── supabase/
│   └── schema.sql
├── .env.example
├── index.html
├── package.json
├── vercel.json
└── vite.config.js
```

## Local setup

### Requirements
- Node.js 18 or later
- npm
- Supabase project
- OpenAQ API key
- Brevo API key and verified sender address
- Groq API key for the assistant

### 1. Clone the repository

```bash
git clone https://github.com/MHazeemShafi/air-mesh.git
cd air-mesh
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Copy `.env.example` to `.env.local` and provide the required values.

```ini
OPENAQ_API_KEY=your_openaq_api_key
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
BREVO_API_KEY=your_brevo_api_key
BREVO_FROM_EMAIL=alerts@yourdomain.com
BREVO_FROM_NAME=AirMesh
GROQ_API_KEY=your_groq_api_key
APP_URL=http://localhost:3000
CRON_SECRET=your_random_cron_secret
```

Keep service-role credentials and API keys on the server. Do not expose them through variables prefixed with `VITE_`.

### 4. Set up Supabase

1. Open the Supabase project dashboard.
2. Go to the SQL Editor.
3. Run the SQL in `supabase/schema.sql`.
4. Confirm that the subscriber and alert-preference tables and their row-level security policies have been created.

### 5. Run the application

Start the Vite development server:

```bash
npm run dev
```

For local testing of Vercel API routes, install the Vercel CLI and run:

```bash
vercel dev
```

## Deployment

1. Import the GitHub repository into Vercel.
2. Add the environment variables listed in `.env.example` to the Vercel project.
3. Set `APP_URL` to the deployed application URL.
4. Deploy the project.
5. Confirm that the daily cron job is enabled in the Vercel project.

The scheduled job is configured in `vercel.json` to run at 03:30 UTC, which is 09:00 IST.

To invoke the alert endpoint manually:

```bash
curl -X GET "https://your-app.vercel.app/api/daily-respiratory-alerts" \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

## Technical notes

- Verification and management tokens are stored as SHA-256 hashes.
- Cron authentication uses timing-safe token comparison.
- Unsubscribe links are signed and verified by the backend.
- Public API routes use rate limiting.
- Supabase service-role credentials and provider API keys are used only by server-side functions.
- Alert preferences are associated with a selected station rather than a single hard-coded location.

## Health information

AirMesh provides environmental information for general awareness. Alert thresholds are configurable and should not be interpreted as medical advice, diagnosis or an individual health assessment. People with respiratory or cardiovascular conditions should follow guidance from their healthcare professional and relevant public-health authorities.

## License

This project is distributed under the MIT License. See [LICENSE](LICENSE) for details.
