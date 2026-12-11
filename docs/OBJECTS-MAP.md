# Ландшафтний острів — карта об’єктів (окрема гілка)
No production deployment is authorized. Base: main at 9c4a3ad. Only feature branch wiring changes existing files; live dictionaries, trip flow, permissions, existing CSS and Google Sheets are unchanged.

## What works without a Google key
- Admin-only screen, active objects loaded from the same dictionary (ID, name, group/address). Search and filter all / located / missing.
- New independent `object_locations` table with FK to object ID; migration 0022 is additive; it must only be applied to an isolated test database until release approval.
- Admin can save exact coordinates manually, edit or delete a location independently of the object. No location guessing from group labels.
- Once a point is saved, Google Maps navigation link works without a Maps API key. It opens external Maps, not an in-app route calculation. Actual mileage stays in the current odometer workflow. No GPS tracking, no automatic distance write.

## Google Cloud setup (do tomorrow)
1. Open https://console.cloud.google.com/google/maps-apis/overview in your chosen Cloud project (or create Landscape Island Maps). Link billing, review quotas and set budget alerts (alerts are not a hard spending cap).
2. Enable **Maps JavaScript API**. Enable Geocoding API for address search. No Places API or Routes API required. See https://developers.google.com/maps/documentation/javascript/advanced-markers/start.
3. Create a browser API key. Application restriction: Websites (HTTP referrers), initially `https://greenhand-test-test.up.railway.app/*` only if this domain is the actual isolated test service chosen for deployment. Do not allow wildcards for all hosts. API restriction: Maps JavaScript API and Geocoding API. For production, use a separate restricted key and the verified production hostname. Browser keys are intentionally visible to the browser; restrictions are essential, never use the service account key.
4. Create a JavaScript map ID under Maps Management (vector or raster). For testing only, `DEMO_MAP_ID` is accepted. The map ID is required for Advanced Markers.
5. Configure the separate test service environment variables (not production):
   - `GOOGLE_MAPS_BROWSER_KEY`
   - `GOOGLE_MAPS_MAP_ID`
   These come from the authenticated server's map config response, not the repository.
6. Apply migration 0022 to test DB through the existing migration procedure. Deploy the feature branch only to an isolated test service/DB (do not change the existing production deployment or its DB). Verify the real Google map, markers, click-to-select location, manual edits, navigation links, iOS/Android Telegram, light/dark and role restriction. Test with restricted key in actual WebView; if referrer rejected, inspect headers and restrict correctly, do not remove restrictions.
7. After test approval, promote only feature changes with a production key and the additive migration; no separate business data migration is needed.

Official references:
- https://developers.google.com/maps/api-security-best-practices
- https://developers.google.com/maps/documentation/javascript/advanced-markers/start
- https://developers.google.com/maps/documentation/urls/get-started

## Boundary
No direct in-app route polyline, calculated road distance or GPS tracking yet; those require a separate explicitly approved feature and Routes API or GPS permissions. External Google Maps provides driving directions; the app records mileage via existing workflow.

## Object-card UX update
Migration 0023 adds independent street address and notes and allows missing coordinates. Geocoding API must also be enabled and permitted by the browser key for address search; geocoding only centers the map. User-selected pin and user-entered verified address/notes are saved; provider search results are not stored as shared Google content. No production dictionary address is overwritten. The overview map and inline editor use the same MapCanvas.
