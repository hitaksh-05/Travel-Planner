/**
 * Loaded into the app's server before anything else during browser tests. Stands
 * in for Geoapify, Wikimedia and the provider of the trip assistant, so that tests
 * depend on none. Only the town of Tromsø has places and pictures.
 */
const realFetch = globalThis.fetch;
const PHOTO = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Town.jpg/960px-Town.jpg';
const isNear = (text) => /\b(69\.6\d*,18\.9\d*|18\.9\d*,69\.6\d*)\b/.test(text);

const place = (id, name, more) => ({
  type: 'Feature',
  properties: { place_id: id, name, lat: 69.65, lon: 18.96, address_line2: 'Example Street 1', ...more },
});
const PLACES = {
  'entertainment.museum': [place('e2e-1', 'Polar Museum', { opening_hours: 'Mo-Su 11:00-17:00' })],
  'tourism.sights': [place('e2e-2', 'Harbour Church', { lat: 69.66 })],
};

/** The same for every question. Its second suggestion is not possible. */
const CHAT = {
  kind: 'answer',
  answer: `You have a free day in Paris. <b>Maybe</b> https://example.test ${'W'.repeat(80)}`,
  changes: [
    { do: 'addActivity', stop: 's2', name: 'Picnic by the river', day: 2 },
    { do: 'deleteTrip' },
    { do: 'removeStop', stop: 's1' },
    { do: 'addStop', town: 'Tromsø', countryCode: 'NO', nights: 3 },
  ],
};

function answer(url) {
  const { hostname, searchParams } = url;
  if (hostname === 'api.geoapify.com') {
    const features = isNear(searchParams.get('filter')) ? (PLACES[searchParams.get('categories')] ?? []) : [];
    return { type: 'FeatureCollection', features };
  }
  if (hostname === 'assistant.example.test') return { choices: [{ message: { content: JSON.stringify(CHAT) } }] };
  if (hostname === 'www.wikidata.org') return { entities: {} };
  if (hostname === 'en.wikipedia.org') {
    if (!isNear(searchParams.get('gsrsearch'))) return { batchcomplete: true };
    return { query: { pages: [{ title: 'Tromsø', index: 1, pageimage: 'Town.jpg', coordinates: [{ lat: 69.65, lon: 18.96 }] }] } };
  }
  if (hostname === 'commons.wikimedia.org') {
    const extmetadata = { Artist: { value: '<b>Ana Example</b>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } };
    return { query: { pages: [{ title: 'File:Town.jpg', imageinfo: [{ thumburl: PHOTO, url: PHOTO, mime: 'image/jpeg', extmetadata }] }] } };
  }
  return undefined;
}

globalThis.fetch = async (input, init) => {
  const found = answer(new URL(input instanceof Request ? input.url : String(input)));
  return found ? Response.json(found) : realFetch(input, init);
};
