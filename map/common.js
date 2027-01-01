/* Shared by map/index.html (view only) and map/admin.html (editing). Plain JavaScript + Leaflet. */
window.FarmMap = function () {
  'use strict';
  const START_CENTER = [13.7, 121.3];   // shown only while the map is empty (the Philippines)

  const map = L.map('fm-map', { maxZoom: 22 }).setView(START_CENTER, 8);
  const satellite = L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    { maxZoom: 22, maxNativeZoom: 18, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' }
  ).addTo(map);
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    { maxZoom: 22, maxNativeZoom: 19, attribution: '&copy; OpenStreetMap contributors' });
  L.control.layers({ Satellite: satellite, Street: street }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);

  const saved = L.layerGroup().addTo(map);
  const toLatLng = (c) => [c[1], c[0]];        // GeoJSON is [lng, lat], Leaflet is [lat, lng]
  const previews = {};                         // photos just taken, before GitHub Pages has them

  const photoUrl = (path) => previews[path] || '../images/' + path.split('/').pop();

  // area of a closed ring of [lng, lat] on the round Earth, in square metres
  function area(ring) {
    const rad = Math.PI / 180;
    let sum = 0;
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i];
      sum += (b[0] - a[0]) * rad * (2 + Math.sin(a[1] * rad) + Math.sin(b[1] * rad));
    }
    return Math.abs(sum * 6378137 * 6378137 / 2);
  }

  function areaText(m2) {
    const whole = Math.round(m2).toLocaleString('en-US') + ' m²';
    return m2 < 1000 ? 'Area: about ' + whole : 'Area: about ' + whole + ' (' + (m2 / 10000).toFixed(2) + ' hectares)';
  }

  function popup(f) {
    const box = document.createElement('div');
    box.className = 'fm-popup';
    if (f.properties.photo) {
      const img = document.createElement('img');
      img.className = 'fm-photo';
      img.src = photoUrl(f.properties.photo);
      img.alt = f.properties.name;
      box.appendChild(img);
    }
    const name = document.createElement('strong');
    name.textContent = f.properties.name;      // textContent: a name can never run as code
    box.appendChild(name);
    if (f.geometry.type === 'Polygon') {
      const a = document.createElement('div');
      a.textContent = areaText(area(f.geometry.coordinates[0]));
      box.appendChild(a);
    }
    return box;
  }

  const SHAPE = { color: '#ffd60a', weight: 4, fillOpacity: 0.05 };
  const PICKED = { color: '#00e5ff', weight: 7, fillOpacity: 0.3 };

  // square degrees, only used to compare shapes with each other
  function size(ring) {
    let a = 0;
    for (let i = 1; i < ring.length; i++) a += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
    return Math.abs(a / 2);
  }

  // onPlant and onShape are called with (feature, latlng, layer) when one is tapped
  function draw(features, onPlant, onShape) {
    saved.clearLayers();
    // big shapes first, so a small one inside (a Bahay Kubo) stays on top and can be tapped
    features.filter((f) => f.geometry.type === 'Polygon')
      .sort((a, b) => size(b.geometry.coordinates[0]) - size(a.geometry.coordinates[0]))
      .forEach((f) => {
        const layer = L.polygon(f.geometry.coordinates[0].map(toLatLng),
          Object.assign({ bubblingMouseEvents: false }, SHAPE));
        layer.on('click', (e) => onShape(f, e.latlng, layer)).addTo(saved);
      });
    features.filter((f) => f.geometry.type === 'Point').forEach((f) => {
      const at = toLatLng(f.geometry.coordinates);
      L.circleMarker(at, { bubblingMouseEvents: false, radius: 10, color: '#fff', weight: 2, fillColor: '#d62828', fillOpacity: 1 })
        .on('click', () => onPlant(f, L.latLng(at)))
        .addTo(saved);
    });
  }

  // highlight a shape for as long as its popup is open
  function pickShape(layer, latlng, content) {
    const popup = showPopup(latlng, content);
    layer.setStyle(PICKED);
    popup.on('remove', () => layer.setStyle(SHAPE));
  }

  function fitAll(features) {
    const all = [];
    features.forEach((f) => {
      const g = f.geometry;
      if (g.type === 'Point') all.push(toLatLng(g.coordinates));
      else if (g.type === 'Polygon') g.coordinates[0].forEach((c) => all.push(toLatLng(c)));
    });
    if (all.length) map.fitBounds(all, { padding: [30, 30], maxZoom: 20 });
  }

  const showPopup = (latlng, content) => L.popup({ minWidth: 200 }).setLatLng(latlng).setContent(content).openOn(map);

  return { map: map, draw: draw, fitAll: fitAll, popup: popup, showPopup: showPopup, pickShape: pickShape, previews: previews, area: area, areaText: areaText, toLatLng: toLatLng };
};
