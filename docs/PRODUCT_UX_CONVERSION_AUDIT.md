# AirMesh — Ruthless Product & UX Audit

**Purpose:** implementation-ready audit for Claude Code.  
**Review basis:** supplied mobile screenshots (Android Chrome, narrow viewport) plus inspection of the current default-branch source.  
**Scope:** first-visit comprehension, trust, location selection, data freshness, assistant usefulness, alerts signup, responsive layout, visual system, accessibility and conversion.  
**Important product correction:** AirMesh is an air-quality information dashboard, not a subscription SaaS. Do **not** copy a “start free trial” funnel. The primary conversion is a visitor selecting a place/station and understanding the available observations. The secondary conversion is enabling useful email alerts. Do not invent a paid tier or gate public readings.

---

# Executive verdict

AirMesh has a credible visual direction—navy, restrained blue, pale neutral surfaces, technical typography—but the current experience still feels like a prototype assembled from multiple UI generations. The biggest problem is not a lack of polish. It is **trust and task completion**:

1. A visitor can see a prominent number such as PM2.5 = 57 while the global status says stale and current readings = 0. This is technically honest in places, but the hierarchy makes the number look current before the warning is understood.
2. The app advertises a local monitoring experience, but the visitor has to infer whether the selected city, station, map marker and alert subscription all refer to the same place.
3. The Pollutants screenshot shows severe narrow-column text wrapping/overlap in cards. This is a release-blocking mobile defect.
4. The assistant occupies a large portion of the mobile viewport, contains raw Markdown markers in its response, and does not make the selected place/station obvious in the conversation.
5. The health page has an oversized intro and a visually weak page ending; its content hierarchy and density are inconsistent with the rest of the app.
6. The UI has accumulated several CSS layers. The final override stylesheet redefines design tokens and component rules after the original stylesheet, while the original file still contains overlapping responsive rules. This makes regressions likely.
7. Several messages in the app still frame AirMesh as if it covers a broad/global monitoring network even though the data shown may represent one selected station. Avoid implying coverage that the available station network cannot support.

**North-star action:** “Choose a location → choose a station → understand whether the readings are current → optionally subscribe to alerts for that exact station.”

**Do not optimise for:** time-on-site, decorative map interaction, generic chatbot engagement, or newsletter signup before the user understands the data.

---

# Pass 1 — Ruthless product designer review

## CRITICAL — fix before calling the experience production-ready

### C1. Pollutant cards break at narrow widths

**Evidence:** supplied Pollutants screenshot. Names and descriptive text wrap into extremely narrow vertical columns; the PM2.5/PM10 values overlap the labels. This is not a minor spacing issue—it makes measurements unreadable and destroys trust.

**Likely implementation cause:** conflicting grid rules between `src/styles.css` and `src/layout-overrides.css`, plus nested grid/flex constraints. The current override declares `.pollutant-item-readable` as a one-column grid and `.pollutant-card-top` as a three-column grid, then changes the latter at breakpoints. Other older rules still target `.pollutant-item`, `.pollutant-copy` and descendants.

**Implement:**
- Rebuild each pollutant card as a simple, predictable vertical stack: header row (icon + name), value row, freshness/time row, optional explanation, collapsed “About this reading”.
- Use `min-width: 0` on every grid/flex child that can shrink.
- Never put a long pollutant name, timestamp or badge in a narrow auto-sized grid column.
- Use `overflow-wrap: anywhere` only for long identifiers; normal text should wrap naturally.
- At widths below 700px, use one card per row. Do not force a two-column pollutant layout.
- At desktop, use two columns only when each card has enough minimum width (e.g. `minmax(min(100%, 320px), 1fr)`).
- Keep numeric values on their own line when necessary; never allow the value to overlap the pollutant title.

**Acceptance:** test 320, 360, 390, 430, 768, 1024 and 1440 CSS-pixel widths. No overlap, clipped labels, horizontal page scroll or one-character-per-line wrapping.

### C2. Make stale data impossible to mistake for live data

**Evidence:** Overview screenshot displays a large “57 µg/m³” while the header says STALE, and the card labels it “Historical measurement / OLD READING”. The warning exists, but the large number dominates.

**Implement:**
- Replace ambiguous “Latest available PM2.5” with **“Last recorded PM2.5”** whenever stale.
- Put a clear stale banner immediately above the value: “Historical reading · recorded [timestamp]”.
- For stale data, use a neutral/amber treatment—not the same visual emphasis as a current measurement.
- For unavailable data, show “No recent reading available” and do not display an old number as the main hero metric. Historical values belong in a separate, explicitly labelled history panel.
- Distinguish three states consistently: **Current**, **Historical**, **Unavailable**. Do not use “live” or “today” unless verified by timestamps.
- The top-level status indicator must match the selected station's actual data status.
- Explain that a browser refresh time is not the sensor measurement time.

**Acceptance:** stale state never looks like a live dashboard; unavailable state never shows a numeric zero; current state requires a valid timestamp within the server freshness threshold.

### C3. Fix the location/station mental model across the whole app

**Evidence:** screenshots show Mangaluru in the sidebar, Kadri in the Station page and older copy elsewhere. The code passes `locationLabel` and `stationData` into `AIHelper`, and HealthTab derives the selected station name. The alert form has its own station selection metadata. There are multiple opportunities for mismatch.

**Implement one canonical selected-monitoring-context object** in App state:
- `locationLabel`
- `latitude`, `longitude`
- `stationId`
- `stationName`
- `provider`
- `source`
- `dataStatus`
- `lastMeasurementAt`

Use this object for:
- top bar/sidebar location
- location selector
- Overview
- Pollutants
- Station page and map
- Health page explanatory note
- Assistant system/context payload
- Email alert subscription preview and saved station metadata

Do not independently reconstruct the station from a string fallback in each component. If the city is selected but no station is available, say **“No monitoring station found near [place]”**. If a station is selected, show **“[Station] · [City]”**.

**Acceptance:** changing location updates every relevant surface. There is no residual Kadri/Mangaluru label after selecting another city. The map pin, displayed station, assistant context and new alert subscription all match.

### C4. Assistant is visually dominant, technically rough and contextually under-specified

**Evidence:** supplied screenshot. The expanded assistant covers most of the screen, the reply displays literal `**bold**` markers, and the chat header does not visibly confirm the selected location/station. It uses a large navy header, a separate status strip and a large white conversation surface. The close/minimise/delete icons are visually crowded.

**Source observation:** `App.jsx` passes `pageContext`, `locationLabel`, `stationData` and `dataStatus` to `AIHelper`. `api/ai-assistant.js` includes a default Mangaluru fallback in its context-building path (around the location fallback). The system prompt also needs to ensure it never assumes Mangaluru if another location is selected.

**Implement:**
- Make the assistant a secondary tool, not the primary page content. Default to a small floating launcher.
- On mobile, open a near-full-screen sheet with a clear close button, safe-area handling and a compact header. Do not leave the dashboard visible behind a large, awkwardly clipped window.
- Header should say **“AirMesh Assistant”** and show a compact context line: **“Viewing: [station] · [location]”**. If no station is selected, say so.
- Add a “Change location” action that closes or minimises the assistant and focuses the location selector; do not pretend the assistant itself changed the data location unless it invokes the real location-selection flow.
- Render Markdown safely: bold, lists and line breaks should be formatted, not shown as raw asterisks. Do not use unsafe raw HTML.
- Remove the redundant “Live readings checked when relevant” promise if the assistant cannot guarantee a live provider fetch on every answer. Use accurate wording such as “Answers use the selected AirMesh station context when available.”
- Do not claim live readings when data is stale/unavailable. Put the timestamp and status into assistant context.
- Add a compact “Context used” line for measurement questions: station, source, measurement timestamp, freshness.
- Make delete-history distinct from close/minimise; do not place three equally prominent icons side-by-side without labels/tooltips.
- Keep the input/send control visible above mobile navigation and safe-area insets.
- Ensure assistant messages do not overflow horizontally and long replies are scrollable inside the transcript, not the page.

**Acceptance:** ask “What is the air quality here?” after selecting a different city. The answer must name the selected station/location or clearly say no station is available. It must never fall back to Kadri. Markdown is rendered cleanly.

### C5. Remove misleading “global” positioning until coverage supports it

**Evidence:** Overview footer and older app copy have used “global air monitoring” / universal language while current UI shows one station and one city. The current Overview footer is more careful (“LOCAL AIR MONITORING”), but audit all headings, metadata, SEO copy and assistant responses.

**Implement:** position AirMesh as **“Local air-quality observations from monitoring networks”**. Say “nearby stations” only when the returned station list actually contains multiple nearby stations. Do not imply continuous coverage, street-level measurements, indoor readings, or universal availability. A map marker is a station location, not a pollution surface.

**Acceptance:** no copy claims global coverage or real-time monitoring unless the product demonstrably supports it in the selected region.

## HIGH IMPACT — materially improve completion and trust

### H1. Make the first screen explain the product in five seconds

The current hero is atmospheric but generic (“Breathe with awareness”). It does not immediately answer:
- Which place am I viewing?
- Which monitoring station is supplying the data?
- Is this current?
- What can I do next?

**Implement:** replace the generic hero with a compact “Air quality near [location]” header, selected station/source line, freshness status, and one primary action (“Change location”). Keep the brand voice, but lead with utility rather than slogan. Move the slogan lower or remove it.

### H2. Make location selection the first-class action

The selector is currently a collapsed details control. It is easy to miss and its summary competes with the hero.

**Implement:**
- Use a visible, compact location control near the page title on all tabs, not only Overview.
- Show the selected city and selected station separately.
- When the user changes city, show station discovery/loading state, then present the actual stations found.
- If no station is available, preserve the selected city but explain the limitation and offer a nearby-area search.
- Do not imply that geocoding a place guarantees a sensor exists there.
- Keep the last selected location consistent while navigating tabs.

### H3. Rebuild the Health page hierarchy and ending

**Evidence:** screenshot has a large editorial title, oversized intro panel, repeated white cards and a final information note that visually feels appended. The page ends without a clear next action. The earlier desktop screenshot showed the guidance content in a narrow side-by-side arrangement with awkward whitespace.

**Implement:**
- Page title: compact and left-aligned, with a one-sentence explanation.
- Intro callout: smaller, horizontal icon + copy card; avoid a large empty image-like panel.
- “Why PM2.5 matters” content: three equal cards on desktop, one column on mobile, consistent icon/title/body alignment.
- Practical checklist: use one consistent numbered list style, not four unrelated heavy bordered boxes.
- End with a **contextual footer card**: “These are outdoor observations from [station] in [location]. They do not represent indoor air or every street.” Include a secondary link back to current measurements.
- Remove duplicate caveats if the same limitation is already stated earlier on the page.
- Ensure the floating assistant does not cover the final note or the bottom navigation.

**Acceptance:** page ending looks intentional, has a visible bottom margin above the mobile nav, and includes one clear path back to measurements.

### H4. Reduce alerts form friction and make the station commitment explicit

The email page currently has a substantial form with profile choices, thresholds and settings-management content. This is a lot before the visitor understands what will be monitored.

**Implement:**
- Step 1: email + selected monitoring station preview.
- Step 2: choose a simple profile (Respiratory-sensitive / General / Custom).
- Step 3: reveal advanced pollutant thresholds only for Custom or via “Advanced settings”.
- Show cadence and limitations before submit: one scheduled daily check, no instant notifications, and no email when readings are stale/unavailable.
- The station preview must display the exact station name, city, provider and source being saved.
- Add a clear confirmation state: “Daily alerts will monitor [station] · [location]”.
- Existing subscriber settings should be visually separated from new subscription and collapsed by default under “Already subscribed?”
- Do not make “Enable daily notifications” look like a second submit action.

**Acceptance:** a new visitor can subscribe without needing to understand every pollutant threshold. The saved station is visible before confirmation.

### H5. Fix navigation behavior and mobile page framing

**Evidence:** mobile bottom nav is fixed; screenshots show it coexisting with the browser's own bottom UI and assistant launcher. Sidebar drawer is very wide on mobile and has a heavy navy right edge/shadow.

**Implement:**
- Reserve bottom padding in every page equal to bottom-nav height + safe-area inset + assistant launcher clearance.
- Ensure floating assistant launcher never overlaps the selected tab label, a form submit button or a critical note.
- Drawer should be ~min(88vw, 360px), use a soft scrim, subtle divider and no thick offset shadow.
- Close the drawer after navigation and on Escape; lock background scroll while open.
- Use consistent icon sizes/strokes and active-state shape across desktop sidebar and mobile bottom nav.
- Test at 320px wide and landscape mobile.

### H6. Establish one coherent colour and component system

**Evidence:** screenshots mix pale blue gradients, bright cobalt buttons, navy blocks, thin grey cards, thick navy outlines and amber/green status indicators. Some individual choices are fine; together they compete. CSS currently contains design-token declarations and repeated component rules across two stylesheets.

**Implement one token source:**
- Canvas: warm/cool neutral near-white, not a full-page saturated blue gradient.
- Surface: white.
- Secondary surface: very light blue-grey.
- Text: deep navy for headings, charcoal for body, muted slate for metadata.
- Primary action: one restrained blue.
- Status colours: green only for current/available, amber for stale, red for errors/unavailable only where meaningful.
- Borders: thin low-contrast neutral; reserve strong borders for focus and critical callouts.
- Avoid large navy filled surfaces except the assistant header or one deliberate brand anchor.
- Avoid decorative shadows on every card. Use elevation only for floating surfaces.
- Keep corner radii to a small scale (e.g. 8, 12, 16px); do not mix many radii.
- Use one spacing scale and one typography scale.
- Remove the competing gradient-wave background or restrict it to a very subtle top-level accent; no gradient should reduce text contrast.

**Acceptance:** a screenshot of every tab should look like the same product. Colour should communicate hierarchy/status, not decorate every section.

### H7. Simplify the Overview page

Current Overview has location picker, hero, stats, current-reading section, map, pollutant/weather accordions, data quality and health CTA. This is too many competing modules.

**Recommended order:**
1. Compact selected location/station bar.
2. Main reading card (or honest unavailable state).
3. Three key facts: station, freshness/measurement time, source.
4. Nearby station map/list only if multiple stations exist; otherwise a compact station map.
5. “Other measurements” collapsed by default.
6. “Weather conditions” collapsed by default.
7. “Data quality and source” collapsed by default.
8. Small Health guidance link.
9. Minimal footer.

Remove duplicate station/source/timestamp details repeated in multiple sections.

### H8. Clarify the meaning of the map

A single blue marker on an OpenStreetMap tile is a station locator, not a pollution map. Do not call it a pollution-density or radar map.

**Implement:** title it “Selected monitoring station”, include station name and source, and state “Marker shows the sensor location; it does not represent street-level pollution.” If there are multiple stations, show them as selectable markers with a matching list. Do not draw heatmaps/interpolated surfaces without enough real observations and a documented method.

### H9. Improve typography and text density

- Reserve mono/uppercase letter-spaced text for small labels, timestamps and technical metadata.
- Use sentence case for user-facing titles and buttons.
- Avoid long all-caps labels in narrow mobile headers.
- Body line-height should be comfortable (about 1.45–1.65).
- Keep metadata legible; do not reduce essential status/time labels to tiny 9–10px text.
- Use consistent title scales; avoid very large headings that push useful readings below the fold.
- Do not use raw Markdown syntax in assistant messages or plain text status messages.

### H10. Improve accessibility and interaction affordances

- Every icon-only button needs an accessible name and visible focus style.
- Use real buttons for actions, links for navigation, and details/summary only for genuinely collapsible content.
- Ensure collapsed controls communicate state and have at least 44px touch targets on mobile.
- Check text contrast against pale blue backgrounds.
- Announce loading/error/success updates with appropriate live regions.
- Do not use colour alone to distinguish Current/Historical/Unavailable.
- Map controls must remain usable with keyboard and touch.
- Respect reduced-motion preferences.

## NICE TO HAVE — after core trust and usability are fixed

### N1. Add a “How to read this page” explainer
A short, dismissible first-visit explanation of station vs location, timestamp vs refresh time, and current vs historical readings.

### N2. Add station comparison only when real coverage exists
A small list sorted by distance and freshness can be more useful than a large map. Never fabricate station density.

### N3. Add measurement history
A compact trend chart for a pollutant is valuable only when there are enough timestamped observations. Show gaps honestly and identify the source.

### N4. Add saved places
Allow a visitor to save multiple places locally or through an account only if there is a real need. Do not add account creation as a blocker for basic use.

### N5. Add empty-state guidance
When no station is available, explain why, suggest a wider search radius and let the visitor retry. Do not leave a blank card or indefinite spinner.

---

# Pass 2 — First-time end-user walkthrough

This pass assumes I have never seen AirMesh and arrive on a phone. My goal is simple: check the air around a place I care about and decide whether to receive alerts.

## Step 1: I land on Overview

**What I think:** “Is this actually showing my location, or is it a demo for Mangaluru?”

The hero says “Breathe with awareness” before it tells me which station supplied the data. The location picker is present, but it looks like a secondary settings control.

**Where I hesitate:** I see 57 µg/m³. Is that current? The stale badge is at the top of the page, but the number is visually dominant.

**Fix:** put location, station and freshness before the number. If stale, say “Last recorded” and make the timestamp impossible to miss.

## Step 2: I try to change my location

**What I expect:** searching a city should show me which real monitoring stations are available there.

**What can confuse me:** a place result is not the same thing as a station result. If I select a city and the app still shows a station from the previous city, I assume the app is broken.

**Fix:** separate the two steps in the UI:
1. Search/select area.
2. Choose from the actual stations found near that area.

Show loading, no-station and station-selected states explicitly. Do not silently keep the previous station.

## Step 3: I open Pollutants

**What happens:** on the supplied phone screenshot, the pollutant cards become unreadable. Names and descriptions stack vertically and values overlap.

**My reaction:** I leave. If the measurement card cannot lay out text correctly, I do not trust its measurements.

**Fix:** one-column mobile cards, clean title/value/time hierarchy and no cramped multi-column header.

## Step 4: I open Station

**What I want:** “Where is this sensor, how far is it from the place I searched, and who operates it?”

The map is visually clear, but a single marker does not tell me whether this is the only station or the closest station. “Nearby stations” in the heading implies a network, while the summary shows one.

**Fix:** show “1 station found near [location]” when that is true. Include distance only if calculated. Use “Selected monitoring station” when only one exists. Explain that the pin is the sensor location, not a pollution heatmap.

## Step 5: I open Health guidance

**What I want:** understand what the numbers mean and what actions are sensible.

The intro card is large and the content feels like an article template. The page ending is weak; it gives me a caveat but not a clear next action.

**Fix:** concise title, compact intro, scannable PM2.5 explanation, practical checklist, then one contextual note and a button back to measurements. Keep caveats once, not repeatedly.

## Step 6: I open Email alerts

**What I want:** “Tell me if the air near my selected place gets bad.”

I see a long form with several choices. I need confidence about which station the email will monitor. I also need to know how often alerts arrive and what happens when sensor data is old.

**Fix:** show a clear station preview before the email field or submit action. Start with a simple profile. Hide advanced thresholds unless I ask for them. Confirm the exact station saved.

## Step 7: I open the assistant

**What I expect:** ask a question about the place I am viewing.

**What breaks confidence:** the assistant does not visibly identify the current station/location, its reply can expose raw Markdown markers, and it consumes too much of the screen. If it says it has no current data, I still need it to tell me which location it checked and when.

**Fix:** compact mobile sheet, clear context label, formatted messages, timestamp-aware answers, and a “change location” shortcut. If data is stale, the assistant should explain that it cannot assess current conditions from historical observations.

## Step 8: I navigate between tabs

**What I expect:** my chosen location stays selected.

**Potential failure:** the sidebar, map, assistant and alert form can each appear to refer to different location state.

**Fix:** one shared source of truth for selected location/station and a persistent compact context indicator on every tab.

## Step 9: I decide whether to subscribe

I will only give AirMesh my email if:
- I know exactly which station it will monitor.
- I know it is a daily check, not an instant alert.
- I know stale/unavailable data does not trigger misleading alerts.
- I can change or pause preferences.
- The subscription confirmation repeats the station and location.

If any of these are unclear, I leave without subscribing.

---

# Implementation order for Claude Code

## Phase 0 — Baseline and safety
1. Inspect current branch and preserve unrelated user changes.
2. Run the existing build and record baseline errors.
3. Do not change data freshness thresholds to make the dashboard look populated.
4. Do not replace missing values with zero or invent station readings.
5. Do not remove provider attribution or historical timestamps.

## Phase 1 — Critical layout and trust
1. Fix pollutant card responsive layout.
2. Rework stale/current/unavailable visual states.
3. Create canonical selected location/station context and remove stale fixed-location fallbacks.
4. Pass the selected context to assistant and ensure the backend never defaults to Mangaluru when a selected location exists.
5. Fix assistant Markdown rendering, mobile sheet sizing and location context.

## Phase 2 — First-visit conversion
1. Reorder Overview around selected place, station and freshness.
2. Make location/station selection obvious and consistent across tabs.
3. Rework Health page hierarchy and contextual ending.
4. Simplify email signup and show the exact monitored station before submit.
5. Clarify station map semantics.

## Phase 3 — Visual system cleanup
1. Consolidate tokens into one source of truth.
2. Remove duplicate/conflicting responsive rules from the two stylesheets.
3. Standardise surfaces, borders, radii, spacing and typography.
4. Tune mobile navigation, assistant launcher and safe-area spacing.
5. Remove unsupported global/live claims.

## Phase 4 — QA and acceptance
Test these viewport widths: **320, 360, 390, 430, 768, 1024, 1440**.

Test every tab:
- Overview
- Pollutants
- Station
- Health guidance
- Email alerts
- Assistant open/minimised

Test these data states:
- Fresh data available
- Stale data only
- No station found
- Station found but no recent readings
- API error
- Location changed while assistant is open
- Location changed before creating a new alert subscription
- Existing alert subscription with a saved station different from current dashboard station

**Release blockers:**
- Any horizontal page overflow.
- Any overlapping/clipped text.
- Any stale reading presented as current.
- Any incorrect station/location label.
- Any assistant answer using the wrong location.
- Any alert subscription saved against a station other than the one shown in its confirmation.
- Any fake zero or fabricated observation.
- Any floating UI covering a primary action or important content.

## Definition of done

AirMesh should feel like a trustworthy environmental utility, not a landing-page template. A first-time visitor should be able to identify the place, station, source and age of a reading within seconds; understand the difference between historical and current data; navigate every tab on a phone without layout defects; and subscribe to alerts with confidence about exactly which station is monitored.

**The priority is not making AirMesh look more impressive. It is making it harder to misunderstand.**
