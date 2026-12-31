/* Public map: look only. Tap a plant for its photo and name, or a shape for its name. */
(function () {
  'use strict';
  const fm = window.FarmMap();
  const status = document.getElementById('fm-status');

  fetch('map.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : { features: [] }))       // no map.json yet = empty map
    .then((data) => {
      const features = data.features || [];
      fm.draw(features, (f, at) => fm.showPopup(at, fm.popup(f)),
        (f, at, layer) => fm.pickShape(layer, at, fm.popup(f)));
      fm.fitAll(features);
      const n = features.filter((f) => f.geometry.type === 'Point').length;
      status.textContent = n ? n + (n === 1 ? ' plant' : ' plants') + '. Tap a dot or a shape to see it.' : 'No plants on the map yet.';
    })
    .catch(() => { status.textContent = 'The map could not be loaded.'; });
})();
