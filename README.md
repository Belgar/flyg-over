# Flyg över Ratan – HA-kort 1.1

Livekarta inne i Home Assistant med flygplan över Ratan, Bygdeå.
Data från adsb.lol (gratis, ingen nyckel), hämtad server-side av HA
eftersom adsb.lol saknar CORS för webbläsare.

## Installation via HACS (rekommenderas)

1. HACS → ⋮ → Custom repositories → lägg till detta repo, kategori **Dashboard**.
2. Installera **Flyg över Ratan** – HACS lägger kortfilen i `/config/www/community/`
   och registrerar resursen. Uppdateringar kommer sedan via HACS.
3. Lägg in REST-sensorn enligt nedan (steg 2 i manuell installation).

## Manuell installation

1. Kopiera `www/flyg-ratan-card.js` till `/config/www/flyg-ratan-card.js`
   i Home Assistant (via Samba `\\homeassistant\config\www\` eller File editor).
2. Lägg in innehållet i `configuration-snippet.yaml` i `configuration.yaml`.
   Har du redan `rest:` eller `recorder:` lägger du bara till delarna under dem.
3. Kontrollera konfigurationen: **Settings → System → Restart →
   Check configuration**, starta sedan om HA.
4. Registrera kortet som resurs:
   **Settings → Dashboards → ⋮ (uppe till höger) → Resources → Add resource**
   - URL: `/local/flyg-ratan-card.js`
   - Resource type: **JavaScript module**
5. Säg till Q att det är klart, så byter Q ut iframe-kortet i vyn TEST
   mot `custom:flyg-ratan-card`. Eller lägg in kortet själv med YAML:

   ```yaml
   type: custom:flyg-ratan-card
   ```

## Så fungerar det

- REST-sensorn `sensor.flyg_over_ratan` hämtar plan inom 100 nm (185 km)
  från Ratan var 15:e sekund.
- Kortet visar karta (OpenStreetMap/Leaflet), plan som markörer vridna
  efter kurs, klick för detaljer och en lista med närmaste planen.
- Recorder-undantaget i snippet håller de stora attributen utanför
  historikdatabasen.
