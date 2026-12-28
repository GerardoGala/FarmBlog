/* Search box for the blog listing page. Plain browser JavaScript, no build step.
   Searches title, summary, date, author and the full text of every post. */
(function () {
  'use strict';
  var list = document.querySelector('.sjc-list');
  if (!list) return;                       // not the listing page (e.g. a single post)

  var items = Array.prototype.slice.call(list.querySelectorAll('.sjc-item'));

  // lower case, and ignore accents so "jalapeno" finds "jalapeño"
  function norm(s) {
    return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  var texts = items.map(function (li) { return norm(li.textContent); });

  var style = document.createElement('style');
  style.textContent =
    '.sjc-search{display:block;box-sizing:border-box;width:100%;margin:0 0 .5rem;padding:.8rem;' +
    'font:inherit;font-size:1.05rem;border:2px solid #006ABC;border-radius:8px}' +
    '.sjc-item.sjc-nomatch{display:none!important}';
  document.head.appendChild(style);

  var input = document.createElement('input');
  input.type = 'search';
  input.className = 'sjc-search';
  input.placeholder = 'Search posts…';
  input.setAttribute('aria-label', 'Search posts');

  var status = document.createElement('p');
  status.setAttribute('role', 'status');

  list.parentNode.insertBefore(input, list);
  list.parentNode.insertBefore(status, list);

  function apply() {
    var words = norm(input.value).split(/\s+/).filter(Boolean);
    var shown = 0;
    items.forEach(function (li, i) {
      var match = words.every(function (w) { return texts[i].indexOf(w) >= 0; });
      li.classList.toggle('sjc-nomatch', !match);
      if (match && li.style.display !== 'none') shown++;   // respects a section filter, if any
    });
    var count = document.getElementById('sjc-count');
    if (count) count.textContent = '(' + shown + ')';
    status.textContent = words.length && !shown ? 'No posts match your search.' : '';
  }

  // Read the post pages the first time the box is used, so normal visits stay fast.
  var loaded = false;
  function loadFullText() {
    if (loaded) return;
    loaded = true;
    items.forEach(function (li, i) {
      var a = li.querySelector('h2 a');
      if (!a) return;
      // "posts/<file>" relative to this page works on GitHub Pages and on Live Server
      fetch('posts/' + a.getAttribute('href').split('/').pop())
        .then(function (r) { return r.ok ? r.text() : ''; })
        .then(function (html) {
          var body = new DOMParser().parseFromString(html, 'text/html').querySelector('.content__entry');
          if (!body) return;
          texts[i] += ' ' + norm(body.textContent);
          if (input.value) apply();
        })
        .catch(function () { /* title and summary search still works */ });
    });
  }

  input.addEventListener('focus', loadFullText);
  input.addEventListener('input', function () { loadFullText(); apply(); });
  document.addEventListener('click', function (e) {
    if (e.target.closest('.sjc-filter')) setTimeout(apply, 0);
  });
})();