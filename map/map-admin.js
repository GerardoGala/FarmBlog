/* Map editor: walk the farm, record the boundary and the plants with the phone's GPS. */
(function () {
  'use strict';

  // same two values as in ../admin.js
  const CLIENT_ID = '45397375888-0c26f3h05fdqrq2o9sl3tnhl7hpnd5et.apps.googleusercontent.com';
  const ENDPOINT = 'https://rollaword-blogfarm.gerardogala1959.workers.dev';

  const GPS_SECONDS = 5;          // readings are averaged over this time
  const GPS_WEAK = 15;            // metres: ask before using a position worse than this
  const DRAFT = 'farmBoundaryDraft';

  const $ = (id) => document.getElementById(id);
  const fm = window.FarmMap();
  const map = fm.map;

  let idToken = null;
  let waitingForSignIn = null;
  let features = [];
  let corners = loadDraft();      // [[lng, lat], ...] of the boundary being walked
  let busy = false;
  let movingId = null;
  let pendingSpot = null;         // position of the plant being added
  let photoData = '';             // its photo, as a data: address
  let photoPath = '';             // set once the photo is uploaded

  const drawing = L.layerGroup().addTo(map);
  const say = (t) => { $('fm-status').textContent = t; };

  /* ---------- screen state ---------- */

  const boundary = () => features.find((f) => f.geometry.type === 'Polygon');

  function buttons() {
    const has = !!boundary();
    $('fm-line').disabled = busy || has;
    $('fm-end').disabled = busy || has || corners.length < 3;
    $('fm-undo').disabled = busy || has || !corners.length;
    $('fm-del-boundary').disabled = busy || !has;
    $('fm-add').disabled = busy;
  }

  function setBusy(v) { busy = v; buttons(); }

  function refresh() {
    fm.draw(features, onPlant);
    drawing.clearLayers();
    if (!boundary()) {
      const ll = corners.map(fm.toLatLng);
      if (ll.length > 1) L.polyline(ll, { color: '#00e5ff', weight: 4, interactive: false }).addTo(drawing);
      ll.forEach((p) => L.circleMarker(p, { radius: 6, color: '#00e5ff', fillOpacity: 1, interactive: false }).addTo(drawing));
    }
    buttons();
  }

  // the unfinished boundary stays on this phone, so a reload or a locked screen loses nothing
  function loadDraft() {
    try { return JSON.parse(localStorage.getItem(DRAFT)) || []; } catch (e) { return []; }
  }
  function saveDraft() {
    try { localStorage.setItem(DRAFT, JSON.stringify(corners)); } catch (e) { /* ignore */ }
  }

  /* ---------- GPS ---------- */

  let readings = [];
  let watching = false;
  let dot = null;

  function startGps() {
    if (watching) return;
    if (!navigator.geolocation) { $('fm-gps').textContent = 'This browser has no GPS.'; return; }
    watching = true;
    let first = true;
    navigator.geolocation.watchPosition((p) => {
      const r = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
      readings = readings.filter((x) => r.at - x.at < 20000).concat(r);
      $('fm-gps').textContent = 'GPS: within about ' + Math.round(r.acc) + ' m';
      const here = [r.lat, r.lng];
      if (!dot) dot = L.circleMarker(here, { radius: 7, color: '#fff', fillColor: '#006ABC', fillOpacity: 1, interactive: false }).addTo(map);
      else dot.setLatLng(here);
      if (first) { first = false; map.setView(here, 19); }
    }, () => {
      $('fm-gps').textContent = 'No GPS. Turn on Location and allow it for this site.';
    }, { enableHighAccuracy: true, maximumAge: 0 });
  }

  // stand still: average a few seconds of readings, the better ones counting more
  async function getSpot() {
    const from = Date.now();
    say('Hold still, reading GPS…');
    await new Promise((res) => setTimeout(res, GPS_SECONDS * 1000));
    let use = readings.filter((r) => r.at >= from);
    if (!use.length) use = readings.slice(-1).filter((r) => from - r.at < 10000);   // a still phone may send nothing new
    if (!use.length) { say('No GPS position yet. Wait a moment and try again.'); return null; }
    let lat = 0, lng = 0, sum = 0;
    use.forEach((r) => {
      const w = 1 / Math.max(r.acc, 1) ** 2;
      lat += r.lat * w; lng += r.lng * w; sum += w;
    });
    const acc = Math.min.apply(null, use.map((r) => r.acc));
    if (acc > GPS_WEAK && !confirm('GPS is weak here (about ' + Math.round(acc) + ' m). Use it anyway?')) {
      say('Not added.');
      return null;
    }
    return { c: [Number((lng / sum).toFixed(7)), Number((lat / sum).toFixed(7))], acc: acc };
  }

  const metres = (a, b) => map.distance(fm.toLatLng(a), fm.toLatLng(b));

  /* ---------- talking to the Worker ---------- */

  async function api(action, data) {
    const call = () => fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ action: action, idToken: idToken }, data || {}))
    });
    let r = await call();
    if (r.status === 401) {                 // sign-in lasts about an hour: ask again, then carry on
      say('Please sign in again to continue.');
      $('fm-signin').hidden = false;
      $('fm-signin').scrollIntoView();
      await new Promise((res) => { waitingForSignIn = res; google.accounts.id.prompt(); });
      r = await call();
    }
    let j = {};
    try { j = await r.json(); } catch (e) { /* no JSON */ }
    if (!r.ok) throw new Error(j.error || ('Something went wrong (' + r.status + ')'));
    return j;
  }

  async function change(action, data) {
    setBusy(true);
    say('Saving…');
    try {
      features = (await api(action, data)).features;
      refresh();
      say('Saved. Visitors will see it in 1 to 2 minutes.');
      return true;
    } catch (e) {
      say('Not saved: ' + e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  /* ---------- the boundary ---------- */

  $('fm-line').addEventListener('click', async () => {
    setBusy(true);
    const spot = await getSpot();
    if (spot) {
      if (corners.length && metres(corners[corners.length - 1], spot.c) < 2) {
        say('You are still at the last corner. Walk to the next one.');
      } else {
        corners.push(spot.c);
        saveDraft();
        say('Corner ' + corners.length + ' added.');
      }
    }
    setBusy(false);
    refresh();
  });

  $('fm-undo').addEventListener('click', () => {
    corners.pop();
    saveDraft();
    say('Last corner removed. ' + corners.length + ' left.');
    refresh();
  });

  $('fm-end').addEventListener('click', async () => {
    const ring = corners.slice();
    // if the starting stone was recorded a second time, do not count it twice
    if (ring.length > 3 && metres(ring[0], ring[ring.length - 1]) < 5) ring.pop();
    if (!confirm('Finish the boundary with ' + ring.length + ' corners?')) return;
    ring.push(ring[0]);
    if (await change('mapAdd', { feature: { name: 'Boundary', type: 'Polygon', coordinates: [ring] } })) {
      corners = [];
      saveDraft();
      refresh();
      map.fitBounds(ring.map(fm.toLatLng));
    }
  });

  $('fm-del-boundary').addEventListener('click', () => {
    const b = boundary();
    if (b && confirm('Delete the whole boundary? You would have to walk it again.')) change('mapDelete', { id: b.id });
  });

  /* ---------- plants ---------- */

  function closeForm() {
    $('fm-form').hidden = true;
    $('fm-preview').hidden = true;
    $('fm-preview').removeAttribute('src');
    $('fm-name').value = '';
    pendingSpot = null; photoData = ''; photoPath = '';
  }

  $('fm-add').addEventListener('click', async () => {
    closeForm();
    setBusy(true);
    const spot = await getSpot();         // read the position first, while you are beside the plant
    setBusy(false);
    if (!spot) return;
    pendingSpot = spot;
    say('Position taken. Now add the photo and name.');
    $('fm-form').hidden = false;
    $('fm-form').scrollIntoView();
  });

  function shrink(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That photo could not be read.')); };
      img.src = url;
    });
  }

  ['fm-camera', 'fm-gallery'].forEach((id) => {
    $(id).addEventListener('change', async () => {
      const file = $(id).files && $(id).files[0];
      if (!file) return;
      try {
        photoData = await shrink(file);
        photoPath = '';
        $('fm-preview').src = photoData;
        $('fm-preview').hidden = false;
      } catch (e) {
        say(e.message);
      }
      $(id).value = '';
    });
  });

  $('fm-cancel').addEventListener('click', () => { closeForm(); say('Cancelled.'); });

  $('fm-save').addEventListener('click', async () => {
    const name = $('fm-name').value.trim();
    if (!pendingSpot) return;
    if (!photoData) return alert('Please add a photo of the plant.');
    if (!name) return alert('Please type the name of the plant.');
    $('fm-save').disabled = true;
    setBusy(true);
    try {
      if (!photoPath) {                    // not uploaded twice if only the second step failed
        say('Uploading photo…');
        photoPath = (await api('upload', { filename: 'plant.jpg', data: photoData.split(',')[1] })).path;
        fm.previews[photoPath] = photoData;
      }
      const feature = { name: name, type: 'Point', coordinates: pendingSpot.c, photo: photoPath };
      if (await change('mapAdd', { feature: feature })) closeForm();
    } catch (e) {
      say('Not saved: ' + e.message);      // the form stays open: tap Save again
    } finally {
      $('fm-save').disabled = false;
      setBusy(false);
    }
  });

  function onPlant(f, at) {
    if (movingId) return;
    const box = fm.popup(f);
    [['Move', () => {
      movingId = f.id;
      map.closePopup();
      say('Tap the map where “' + f.properties.name + '” should be.');
    }], ['Delete', () => {
      if (!confirm('Delete "' + f.properties.name + '"?')) return;
      map.closePopup();
      change('mapDelete', { id: f.id });
    }]].forEach((item) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = item[0];
      b.addEventListener('click', item[1]);
      box.appendChild(b);
    });
    fm.showPopup(at, box);
  }

  map.on('click', (e) => {
    if (!movingId || busy) return;
    const id = movingId;
    movingId = null;
    const p = e.latlng.wrap();
    change('mapMove', { id: id, coordinates: [Number(p.lng.toFixed(7)), Number(p.lat.toFixed(7))] });
  });

  /* ---------- Google sign-in ---------- */

  async function onCredential(resp) {
    idToken = resp.credential;
    if (waitingForSignIn) {
      const go = waitingForSignIn;
      waitingForSignIn = null;
      $('fm-signin').hidden = true;
      return go();
    }
    try {
      features = (await api('mapGet')).features;     // also checks you are on the approved list
      $('fm-signin').hidden = true;
      $('fm-editor').hidden = false;
      map.invalidateSize();
      refresh();
      fm.fitAll(features);
      startGps();
      say('');
    } catch (e) {
      idToken = null;
      say(e.message);
    }
  }

  let inited = false;
  function initGoogle() {
    if (inited || !(window.google && google.accounts && google.accounts.id)) return;
    inited = true;
    google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: true, cancel_on_tap_outside: false });
    google.accounts.id.renderButton($('fm-gsi'), { theme: 'filled_blue', size: 'large', text: 'signin_with', width: 280 });
    google.accounts.id.prompt();
  }
  window.onGoogleLibraryLoad = initGoogle;
  initGoogle();
})();
