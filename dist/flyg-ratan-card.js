// Flyg över Ratan – Home Assistant custom card v1.1
// Läser sensor.flyg_over_ratan (REST-sensor mot adsb.lol) och visar
// plan på en Leaflet-karta centrerad över Ratan, Bygdeå.
const DEFAULT_CENTER = [63.9905, 20.8833];

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (window.__flygRatanLeaflet) return window.__flygRatanLeaflet;
  window.__flygRatanLeaflet = new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(css);
    const js = document.createElement("script");
    js.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    js.onload = () => resolve(window.L);
    js.onerror = reject;
    document.head.appendChild(js);
  });
  return window.__flygRatanLeaflet;
}

const fmt = {
  alt: (ft) => (ft === "ground" ? "på marken" : ft != null ? `${Math.round(ft * 0.3048).toLocaleString("sv-SE")} m` : "–"),
  speed: (kt) => (kt != null ? `${Math.round(kt * 1.852)} km/h` : "–"),
  dist: (nm) => (nm != null ? `${Math.round(nm * 1.852)} km` : "–"),
  rate: (fpm) => (fpm == null || fpm === 0 ? "plant" : fpm > 0 ? `stiger ${Math.round(fpm * 0.3048)} m/min` : `sjunker ${Math.round(-fpm * 0.3048)} m/min`),
};

class FlygRatanCard extends HTMLElement {
  setConfig(config) {
    this._config = config || {};
    this._entity = this._config.entity || "sensor.flyg_over_ratan";
    this._center = [Number(this._config.latitude ?? DEFAULT_CENTER[0]),
                    Number(this._config.longitude ?? DEFAULT_CENTER[1])];
    this._radiusKm = Number(this._config.radius_km ?? 185);
    this._title = this._config.title || "✈️ Flyg över Ratan";
    this._place = this._config.place_name || "Ratan";
    this._maxList = Number(this._config.max_list ?? 8);
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `
      <style>
        ha-card { overflow: hidden; }
        .head { display:flex; justify-content:space-between; align-items:baseline;
                padding: 12px 16px 8px; }
        .title { font-size: 1.1em; font-weight: 600; }
        .count { color: var(--secondary-text-color); font-size: .9em; }
        #map { height: 380px; width: 100%; z-index: 0; }
        .plane { font-size: 22px; line-height: 1; text-align: center;
                 filter: drop-shadow(0 1px 2px rgba(0,0,0,.6)); }
        .list { padding: 8px 16px 12px; }
        .row { display:flex; justify-content:space-between; gap:8px;
               padding: 4px 0; border-top: 1px solid var(--divider-color);
               cursor: pointer; font-size: .95em; }
        .row b { font-weight: 600; }
        .muted { color: var(--secondary-text-color); }
        .empty { padding: 16px; color: var(--secondary-text-color); }
      </style>
      <ha-card>
        <div class="head"><div class="title" id="title"></div>
        <div class="count" id="count"></div></div>
        <div id="map"></div>
        <div class="list" id="list"></div>
      </ha-card>`;
    this._markers = new Map();
    this.shadowRoot.getElementById("title").textContent = this._title;
    loadLeaflet().then((L) => {
      if (this._map) return;
      this._map = L.map(this.shadowRoot.getElementById("map")).setView(this._center, this._radiusKm <= 50 ? 9 : 8);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap, data adsb.lol",
        maxZoom: 15,
      }).addTo(this._map);
      L.circleMarker(this._center, { radius: 6, color: "#e91e63", fillOpacity: 0.9 })
        .addTo(this._map).bindTooltip(this._place);
      this._render();
    }).catch(() => {
      this.shadowRoot.getElementById("list").innerHTML =
        '<div class="empty">Kunde inte ladda kartbiblioteket (Leaflet).</div>';
    });
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _planes() {
    const st = this._hass && this._hass.states[this._entity];
    const ac = (st && st.attributes && st.attributes.ac) || [];
    const hav = (la1, lo1, la2, lo2) => {
      const R = 6371, dLa = (la2 - la1) * Math.PI / 180, dLo = (lo2 - lo1) * Math.PI / 180;
      const a = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * Math.PI / 180) *
        Math.cos(la2 * Math.PI / 180) * Math.sin(dLo / 2) ** 2;
      return 2 * R * Math.asin(Math.sqrt(a));
    };
    return ac
      .filter((p) => p.lat != null && p.lon != null)
      .map((p) => ({ ...p, _km: hav(this._center[0], this._center[1], p.lat, p.lon) }))
      .filter((p) => p._km <= this._radiusKm)
      .sort((a, b) => a._km - b._km);
  }

  _render() {
    if (!this.shadowRoot || !this._hass) return;
    const planes = this._planes();
    const count = this.shadowRoot.getElementById("count");
    const list = this.shadowRoot.getElementById("list");
    if (count) count.textContent = planes.length ? `${planes.length} plan` : "";
    if (list) {
      list.innerHTML = planes.length
        ? planes.slice(0, this._maxList).map((p) => `
          <div class="row" data-hex="${p.hex}">
            <span><b>${(p.flight || "").trim() || p.r || p.hex}</b>
            <span class="muted">${p.t || ""} ${p.r || ""}</span></span>
            <span class="muted">${fmt.alt(p.alt_baro)} · ${Math.round(p._km)} km</span>
          </div>`).join("")
        : `<div class="empty">Inga plan inom ${this._radiusKm} km just nu.</div>`;
      list.querySelectorAll(".row").forEach((row) => {
        row.addEventListener("click", () => {
          const m = this._markers.get(row.dataset.hex);
          if (m && this._map) { this._map.panTo(m.getLatLng()); m.openPopup(); }
        });
      });
    }
    if (!this._map || !window.L) return;
    const L = window.L;
    const seen = new Set();
    for (const p of planes) {
      seen.add(p.hex);
      const label = (p.flight || "").trim() || p.r || p.hex;
      const html = `<b>${label}</b><br>${p.t || ""} ${p.r || ""}<br>` +
        `Höjd ${fmt.alt(p.alt_baro)} · ${fmt.speed(p.gs)}<br>` +
        `Kurs ${p.track != null ? Math.round(p.track) + "°" : "–"} · ${fmt.rate(p.baro_rate)}<br>` +
        `${Math.round(p._km)} km från ${this._place}`;
      let m = this._markers.get(p.hex);
      if (!m) {
        m = L.marker([p.lat, p.lon]).addTo(this._map);
        this._markers.set(p.hex, m);
      } else {
        m.setLatLng([p.lat, p.lon]);
      }
      m.setIcon(L.divIcon({
        className: "",
        html: `<div class="plane" style="transform: rotate(${(p.track || 0) - 45}deg)">✈️</div>`,
        iconSize: [24, 24], iconAnchor: [12, 12],
      }));
      m.bindPopup(html);
    }
    for (const [hex, m] of this._markers) {
      if (!seen.has(hex)) { m.remove(); this._markers.delete(hex); }
    }
  }

  getCardSize() { return 9; }
}
customElements.define("flyg-ratan-card", FlygRatanCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "flyg-ratan-card",
  name: "Flyg över Ratan",
  description: "Livekarta med flygplan över Ratan, Bygdeå (adsb.lol).",
});

class FlygRatanCardEditor extends HTMLElement {
  setConfig(config) { this._config = { ...config }; this._render(); }
  set hass(hass) { this._hass = hass; }
  _render() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const c = this._config || {};
    const field = (key, label, type = "text", ph = "") => `
      <label style="display:block;margin:8px 0">${label}<br>
      <input data-key="${key}" type="${type}" placeholder="${ph}"
        value="${c[key] ?? ""}" style="width:100%;padding:8px;box-sizing:border-box">
      </label>`;
    this.shadowRoot.innerHTML = `
      ${field("title", "Titel", "text", "✈️ Flyg över Ratan")}
      ${field("place_name", "Home – platsnamn (startplats)", "text", "Ratan")}
      ${field("latitude", "Home – latitud", "number", "63.9905")}
      ${field("longitude", "Home – longitud", "number", "20.8833")}
      ${field("radius_km", "Radie (km)", "number", "185")}
      ${field("max_list", "Max antal i listan", "number", "8")}
      ${field("entity", "Sensor", "text", "sensor.flyg_over_ratan")}
      <p style="color:var(--secondary-text-color);font-size:.9em">
      Sensorn hämtar plan runt sin egen punkt – sätt samma koordinater
      och minst samma radie i REST-sensorn i configuration.yaml.</p>`;
    this.shadowRoot.querySelectorAll("input").forEach((input) => {
      input.addEventListener("change", () => {
        const key = input.dataset.key;
        const numeric = ["latitude", "longitude", "radius_km", "max_list"].includes(key);
        const value = input.value === "" ? undefined
          : numeric ? Number(input.value) : input.value;
        this._config = { ...this._config, [key]: value };
        if (value === undefined) delete this._config[key];
        this.dispatchEvent(new CustomEvent("config-changed", {
          detail: { config: this._config }, bubbles: true, composed: true,
        }));
      });
    });
  }
}
customElements.define("flyg-ratan-card-editor", FlygRatanCardEditor);
FlygRatanCard.getConfigElement = () => document.createElement("flyg-ratan-card-editor");
FlygRatanCard.getStubConfig = () => ({
  title: "✈️ Flyg över Ratan", place_name: "Ratan",
  latitude: 63.9905, longitude: 20.8833, radius_km: 185,
});
