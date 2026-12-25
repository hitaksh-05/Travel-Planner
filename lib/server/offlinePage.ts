import { MAX_AGE_MS, STORE_KEY } from '@/lib/client/offline';
import type { Locale } from '@/lib/domain/locale';
import type offline from '@/messages/en.offline.json';

type Texts = (typeof offline)['offline'];

/*
 * The page that the service worker shows when a page cannot be loaded. It holds
 * nothing about anyone, so it can be kept on the device for everybody. Its own
 * script shows the copies of trips (`lib/client/offline.ts`), so it needs none
 * of the app's files. Everything from a copy goes in as text, never as HTML.
 */
function script(): string {
  return `
(function () {
  var t = JSON.parse(document.getElementById('texts').textContent);
  var main = document.querySelector('main');
  function saved() {
    try {
      return JSON.parse(localStorage.getItem('${STORE_KEY}')).trips.filter(function (trip) {
        return Date.now() - trip.savedAt <= ${MAX_AGE_MS};
      });
    } catch (e) { return []; }
  }
  function add(parent, name, text) {
    var element = document.createElement(name);
    element.dir = 'auto';
    if (text) element.textContent = text;
    parent.appendChild(element);
    return element;
  }
  function button(text, act) {
    var element = add(main, 'button', text);
    element.type = 'button';
    element.onclick = act;
  }
  function when(trip) {
    var time = new Intl.DateTimeFormat(document.documentElement.lang || undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(trip.savedAt);
    return t.saved + ' ' + time;
  }
  function show() {
    main.textContent = '';
    var trips = saved();
    var asked = /^\\/trips\\/([^/]+)\\/?$/.exec(location.pathname);
    var trip = asked && trips.filter(function (each) { return each.id === asked[1]; })[0];
    add(main, 'p', t.title).className = 'mark';
    if (trip) {
      add(main, 'h1', trip.title);
      add(main, 'p', when(trip)).className = 'mark';
      trip.summary.forEach(function (line) { add(main, 'p', line); });
      trip.sections.forEach(function (section) {
        add(main, 'h2', section.title);
        var list = add(main, 'ul');
        section.rows.forEach(function (row) {
          var item = add(list, 'li');
          add(item, 'strong', row[0]);
          if (row[1]) add(item, 'span', row[1]);
        });
      });
      var back = add(add(main, 'p'), 'a', t.all);
      back.href = '/trips';
    } else {
      add(main, 'h1', t.list);
      add(main, 'p', t.text);
      if (asked && asked[1] !== 'new') add(main, 'p', t.notSaved);
      if (trips.length === 0) add(main, 'p', t.none);
      var list = add(main, 'ul');
      trips.forEach(function (each) {
        var item = add(list, 'li');
        var link = add(item, 'a', each.title);
        link.href = '/trips/' + encodeURIComponent(each.id);
        add(item, 'span', when(each));
      });
    }
    button(t.retry, function () { location.reload(); });
    if (trips.length > 0) {
      add(main, 'p', t.privacy);
      button(t.remove, function () {
        localStorage.removeItem('${STORE_KEY}');
        show();
      });
    }
  }
  show();
  // Browsers can say "online" too early, so the server is asked first. A reload
  // then would only get in the way of someone who is reading.
  addEventListener('online', function () {
    fetch('/manifest.webmanifest', { method: 'HEAD', cache: 'no-store' }).then(
      function (response) { if (response.ok) location.reload(); },
      function () {},
    );
  });
})();
`;
}

const STYLE = `
body { margin: 0; background: #FDF0E7; color: #1D1A1C; font: 16px/1.5 system-ui, sans-serif; }
main { max-width: 40rem; margin: 0 auto; padding: 1.5rem 1rem; overflow-wrap: anywhere; }
h1, h2 { font-family: Georgia, serif; color: #2A1F27; line-height: 1.2; }
h2 { font-size: 1.1rem; margin-top: 1.5rem; }
body::before { content: ''; display: block; height: 9rem; background: linear-gradient(transparent 60%, #FDF0E7), radial-gradient(ellipse 30% 45% at 18% 82%, #FFF0E6cc, transparent 70%), radial-gradient(ellipse 40% 55% at 70% 88%, #FFF0E6cc, transparent 70%), radial-gradient(circle at 76% 62%, #FFE6AE 0 1.4rem, #FFE6AE00 3rem), linear-gradient(#4F3355, #D2716C 60%, #FFD89E); }
ul { list-style: none; padding: 0; }
li { background: #fff; box-shadow: 0 8px 24px rgba(120, 80, 70, .14); border: 1px solid #F3E0D5; border-radius: 1rem; padding: .75rem 1rem; margin-bottom: .5rem; }
li > span { display: block; font-size: .875rem; color: #5C5156; }
a { color: #2A1F27; font-weight: 600; display: inline-block; padding: .25rem 0; }
button { min-height: 44px; margin: 0 .5rem .5rem 0; padding: 0 1.25rem; border-radius: 999px; border: 1px solid #2A1F27; background: transparent; color: #2A1F27; font: inherit; font-weight: 600; }
.mark { font-size: .875rem; font-weight: 600; color: #9C4610; }
`;

/** Safe inside a `<script>` element. */
const inScript = (value: unknown): string => JSON.stringify(value).replace(/</g, '\\u003c');

export function offlinePage(locale: Locale, texts: Texts): string {
  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#2A1F27">
<title>${texts.title.replace(/</g, '&lt;')} | GlobeTrotter</title>
<style>${STYLE}</style>
</head>
<body>
<main></main>
<script type="application/json" id="texts">${inScript(texts)}</script>
<script>${script()}</script>
</body>
</html>`;
}
