/* Tag cloud for the blog listing page. Plain browser JavaScript, no build step.
   The cloud builds itself from the data-tags on each post, so there is no list to maintain. */
(function () {
  'use strict';
  var list = document.querySelector('.sjc-list');
  if (!list) return;                       // not the listing page

  var items = Array.prototype.slice.call(list.querySelectorAll('.sjc-item'));
  var tagsOf = items.map(function (li) {
    return (li.getAttribute('data-tags') || '').split('|').filter(Boolean);
  });

  var counts = Object.create(null);
  tagsOf.forEach(function (tags) {
    tags.forEach(function (t) { counts[t] = (counts[t] || 0) + 1; });
  });
  var names = Object.keys(counts).sort();
  if (!names.length) return;
  var max = Math.max.apply(null, names.map(function (t) { return counts[t]; }));

  var current = new URLSearchParams(location.search).get('tag') || '';
  if (!counts[current]) current = '';

  var cloud = document.createElement('div');
  cloud.className = 'sjc-filter sjc-cloud';    // search.js watches .sjc-filter to update its count
  cloud.setAttribute('aria-label', 'Tags');

  var buttons = names.map(function (t) {
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    // more-used tags are bigger: 1rem up to 1.6rem
    b.style.fontSize = (1 + 0.6 * (max > 1 ? (counts[t] - 1) / (max - 1) : 0)).toFixed(2) + 'rem';
    b.title = counts[t] + (counts[t] === 1 ? ' post' : ' posts');
    b.addEventListener('click', function () {
      current = current === t ? '' : t;        // tap again to show everything
      try {
        history.replaceState(null, '', current ? location.pathname + '?tag=' + encodeURIComponent(current) : location.pathname);
      } catch (e) { /* ignore */ }
      apply();
    });
    cloud.appendChild(b);
    return b;
  });

  function apply() {
    var shown = 0;
    items.forEach(function (li, i) {
      var match = !current || tagsOf[i].indexOf(current) >= 0;
      li.style.display = match ? '' : 'none';
      if (match && !li.classList.contains('sjc-nomatch')) shown++;
    });
    buttons.forEach(function (b, i) {
      var on = names[i] === current;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var count = document.getElementById('sjc-count');
    if (count) count.textContent = '(' + shown + ')';
  }

  list.parentNode.insertBefore(cloud, list);
  apply();
})();