'use strict';

// Διορθώσεις μετά τον τρίτο έλεγχο: σύνολο που άλλαξε πριν την υποβολή, WhatsApp μόνο σε τηλέφωνο με
// βέβαιη χώρα, χρέωση χιλιομέτρων πέραν του ορίου, κωδικός κράτησης υποχρεωτικός στο αίτημα αλλαγής.

const h = require('./helpers');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');
const format = require('../src/lib/format');
const bookingsLib = require('../src/lib/bookings');
const { customerDigits } = require('../src/lib/phone');

async function adminAgent(db, app) {
  const admin = await h.createUser(db, { email: 'admin@example.com', role: 'admin' });
  const aa = h.agent(app);
  await h.login(aa, admin);
  return aa;
}

const fdwOf = (db) => db.prepare("SELECT * FROM extras WHERE kind = 'damage_waiver' ORDER BY sort_order, id").get();
const bookingCount = (db) => db.prepare('SELECT COUNT(*) n FROM bookings').get().n;
const hiddenTotal = (html) => {
  const m = /name="expected_total_cents" value="(\d+)" data-expected-total/.exec(html);
  assert.ok(m, 'κρυφό πεδίο expected_total_cents');
  return Number(m[1]);
};

// ---------------------------------------------------------------------------
// M1: το σύνολο που είδε ο πελάτης είναι αυτό που χρεώνεται
// ---------------------------------------------------------------------------

test('σύνολο κράτησης: FDW επιλεγμένη με το βασικό σύνολο στην οθόνη («Πίσω», χωρίς JavaScript) → η φόρμα ξαναεμφανίζεται με το σωστό σύνολο, χωρίς κράτηση', async () => {
  const { db, app } = h.setup();
  const fdw = fdwOf(db);
  const agent = h.agent(app);
  const params = h.searchParams();
  const form = await agent.get(`/booking/new?${new URLSearchParams(params)}`);
  const basic = hiddenTotal(form.text);
  const car = db.prepare('SELECT * FROM cars WHERE id = 1').get();
  assert.equal(basic, bookingsLib.quoteFor(db, { car, search: require('../src/lib/search').parseSearch(db, params), extras: [] }).totalCents);
  assert.match(form.text, /<script src="\/js\/app\.js" defer><\/script>/);

  // Η FDW επιλεγμένη (π.χ. την επανέφερε ο browser), αλλά ο πελάτης έβλεπε το βασικό σύνολο.
  const before = bookingCount(db);
  const res = await h.post(agent, '/booking', { ...params, ...h.driver(), [`extra_${fdw.id}`]: '1', expected_total_cents: String(basic) }, `/booking/new?${new URLSearchParams(params)}`);
  assert.equal(res.status, 422);
  assert.equal(bookingCount(db), before, 'καμία κράτηση');
  assert.match(res.text, /Το σύνολο άλλαξε· ελέγξτε το νέο ποσό πριν την κράτηση\./);
  const withFdw = basic + fdw.price_cents * 3;
  assert.equal(hiddenTotal(res.text), withFdw, 'το νέο σύνολο');
  assert.ok(res.text.includes(`<strong data-bar-total>${format.money(withFdw)}</strong>`), 'κάτω μπάρα με το σωστό σύνολο');
  assert.match(res.text, /<li data-q-row="fdw" class="">/, 'σημείωση FDW στην προσυμβατική ενημέρωση');
  assert.match(res.text, new RegExp(`name="extra_${fdw.id}" value="1" checked`));

  // Με το σύνολο που βλέπει πλέον: η κράτηση γίνεται με αυτό το ποσό.
  const ok = await h.post(agent, '/booking', { ...params, ...h.driver(), [`extra_${fdw.id}`]: '1', expected_total_cents: String(withFdw) }, `/booking/new?${new URLSearchParams(params)}`);
  assert.equal(ok.status, 303);
  assert.equal(bookingsLib.getByReference(db, h.bookingRef(ok)).total_cents, withFdw);

  // Στα αγγλικά/ισπανικά το μήνυμα μεταφράζεται· άκυρη τιμή = αλλαγμένο σύνολο.
  const en = await h.post(h.agent(app), '/en/booking', { ...h.searchParams({ car: 2 }), ...h.driver(), expected_total_cents: 'abc' }, '/en/contact');
  assert.equal(en.status, 422);
  assert.match(en.text, /The total has changed; check the new amount before booking\./);
  // Χωρίς το πεδίο (παλιά σελίδα σε ανοιχτή καρτέλα): ο server υπολογίζει όπως πριν.
  assert.equal((await h.post(h.agent(app), '/booking', { ...h.searchParams({ car: 3 }), ...h.driver() })).status, 303);
});

test('σύνολο κράτησης: ο έλεγχος γίνεται και μέσα στη συναλλαγή της κράτησης', () => {
  const { db } = h.setup();
  const car = db.prepare('SELECT * FROM cars WHERE id = 1').get();
  const search = require('../src/lib/search').parseSearch(db, h.searchParams());
  const driver = { ...h.driver(), payment_method: 'pay_at_pickup' };
  assert.throws(
    () => bookingsLib.createBooking(db, { car, search, extras: [], driver, expectedTotalCents: 1 }),
    (err) => err instanceof bookingsLib.BookingError && err.code === 'total_changed',
  );
  assert.equal(bookingCount(db), 0);
});

test('σύνολο κράτησης: το JavaScript ενημερώνει το κρυφό πεδίο και ξαναϋπολογίζει την τιμή στο «Πίσω» (pageshow)', () => {
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
  assert.match(js, /\[data-expected-total\][\s\S]*expected\.value = String\(data\.totalCents\)/);
  assert.match(js, /addEventListener\('pageshow', function \(\) \{\s*refreshQuote\(\);/);
});

// ---------------------------------------------------------------------------
// M2: WhatsApp στον πελάτη μόνο σε αριθμό με βέβαιη χώρα
// ---------------------------------------------------------------------------

test('τηλέφωνο πελάτη για το WhatsApp: μόνο +…, 00… ή ελληνικό κινητό 69…', async (t) => {
  assert.equal(customerDigits('347 123 4567'), null, 'όχι +34…');
  assert.equal(customerDigits('(212) 555-0123'), null, 'όχι +30 212…');
  assert.equal(customerDigits('7700900123'), null, 'όχι +7…');
  assert.equal(customerDigits('2310 123456'), null, 'σταθερό');
  assert.equal(customerDigits('+44 (0)7700 900123'), '447700900123', 'χωρίς το (0)');
  assert.equal(customerDigits('0044 (0) 7700 900123'), '447700900123');
  assert.equal(customerDigits('+1 (212) 555-0123'), '12125550123');
  assert.equal(customerDigits('694 123 4567'), '306941234567');
  assert.equal(customerDigits('6941234567'), '306941234567');
  assert.equal(customerDigits('+30 694 123 4567'), '306941234567');

  const before = config.company.whatsapp;
  config.company.whatsapp = '306941234567';
  t.after(() => {
    config.company.whatsapp = before;
  });
  const { db, app } = h.setup();
  const aa = await adminAgent(db, app);
  for (const [phone, link] of [['347 123 4567', null], ['+44 (0)7700 900123', '447700900123']]) {
    const res = await h.post(h.agent(app), '/booking', { ...h.searchParams({ car: phone.startsWith('+') ? 2 : 1 }), ...h.driver({ phone }) });
    const b = bookingsLib.getByReference(db, h.bookingRef(res));
    const page = await aa.get(`/admin/bookings/${b.id}`);
    if (link) {
      assert.match(page.text, new RegExp(`https://wa\\.me/${link}\\?text=`));
      assert.match(page.text, new RegExp(`<strong>\\+${link}</strong>`), 'ο αριθμός που θα ανοίξει');
    } else {
      assert.doesNotMatch(page.text, /https:\/\/wa\.me\/\d+\?text=Γεια σας Γιώργος/);
      assert.match(page.text, /Το τηλέφωνο «347 123 4567» δεν έχει κωδικό χώρας/);
    }
  }
  // Οδηγία στη φόρμα κράτησης, μεταφρασμένη.
  const en = await h.request(app).get(`/en/booking/new?${new URLSearchParams(h.searchParams({ car: 3 }))}`);
  assert.match(en.text, /With the country code for foreign numbers \(e\.g\. \+44\)\./);
  const es = await h.request(app).get(`/es/booking/new?${new URLSearchParams(h.searchParams({ car: 3 }))}`);
  assert.match(es.text, /Con el prefijo del país para teléfonos extranjeros \(p\. ej\., \+44\)\./);
});

// ---------------------------------------------------------------------------
// M3: χρέωση πέραν του ορίου χιλιομέτρων
// ---------------------------------------------------------------------------

test('χιλιόμετρα με όριο: η χρέωση ανά επιπλέον χλμ. (ή «χωρίς χρέωση») πριν την κράτηση και στους όρους', async (t) => {
  const fee = config.tariff.extraKmCents;
  t.after(() => {
    config.tariff.extraKmCents = fee;
  });
  const { db, app } = h.setup();
  db.prepare("UPDATE cars SET mileage_limit_km = 200, mileage_policy = 'Όριο: 200 χλμ. ανά ημέρα' WHERE id = 1").run();
  const q = new URLSearchParams(h.searchParams()).toString();
  const get = (url) => h.request(app).get(url).then((r) => r.text);

  config.tariff.extraKmCents = 25;
  assert.match(await get(`/cars/1?${q}`), /Όριο: 200 χλμ\. ανά ημέρα· κάθε επιπλέον χλμ\. 0,25\s€/);
  assert.match(await get(`/cars?${q}`), /Όριο: 200 χλμ\. ανά ημέρα· κάθε επιπλέον χλμ\. 0,25\s€/);
  const form = await get(`/booking/new?${q}`);
  assert.match(form.text || form, /<strong>Χιλιόμετρα:<\/strong> έως 200 χλμ\. ανά ημέρα· κάθε επιπλέον χλμ\. 0,25\s€\./);
  // Πριν το κουμπί «Κράτηση με υποχρέωση πληρωμής».
  assert.ok(form.indexOf('<strong>Χιλιόμετρα:</strong>') < form.indexOf('Κράτηση με υποχρέωση πληρωμής</button>'));
  assert.match(await get(`/en/cars/1?${q}`), /Limit: 200 km per day; each extra km €0\.25/);
  assert.match(await get(`/en/booking/new?${q}`), /<strong>Mileage:<\/strong> up to 200 km per day; each extra km €0\.25\./);
  assert.match(await get(`/es/booking/new?${q}`), /<strong>Kilometraje:<\/strong> hasta 200 km al día; cada km adicional 0,25\s€\./);
  assert.match(await get('/terms'), /Επιπλέον χιλιόμετρα \(για αυτοκίνητα με όριο χιλιομέτρων\)<\/td><td>0,25\s€ ανά χλμ\./);
  assert.match(await get('/en/terms'), /Extra kilometres \(for cars with a mileage limit\)<\/td><td>€0\.25 per km/);
  assert.match(await get('/es/terms'), /Kilómetros adicionales \(para coches con límite de kilometraje\)<\/td><td>0,25\s€ por km/);

  config.tariff.extraKmCents = 0;
  assert.match(await get(`/booking/new?${q}`), /έως 200 χλμ\. ανά ημέρα· χωρίς χρέωση για επιπλέον χιλιόμετρα\./);
  assert.match(await get(`/en/cars/1?${q}`), /Limit: 200 km per day; no charge for extra kilometres/);
  assert.match(await get(`/es/cars/1?${q}`), /Límite: 200 km al día; sin cargo por los kilómetros adicionales/);
  assert.match(await get('/terms'), /Επιπλέον χιλιόμετρα \(για αυτοκίνητα με όριο χιλιομέτρων\)<\/td><td>Χωρίς χρέωση/);
  assert.match(await get('/en/terms'), /<td>No charge<\/td>/);
  assert.match(await get('/es/terms'), /<td>Sin cargo<\/td>/);

  // Απεριόριστα χιλιόμετρα: καμία γραμμή χρέωσης.
  const other = await get(`/booking/new?${new URLSearchParams(h.searchParams({ car: 2 }))}`);
  assert.doesNotMatch(other, /<strong>Χιλιόμετρα:<\/strong>/);

  // Διαχείριση → αυτοκίνητο: υπενθύμιση της χρέωσης δίπλα στο όριο.
  const aa = await adminAgent(db, app);
  assert.match((await aa.get('/admin/cars/1')).text, /ορίστε και τη χρέωση ανά επιπλέον χλμ\. \(<code>EXTRA_KM_FEE<\/code>/);
  // .env.example και .env.local.example με ελληνικό σχόλιο.
  for (const f of ['.env.example', '.env.local.example']) {
    assert.match(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /# [^\n]*επιπλέον χ[^\n]*\n(#[^\n]*\n)*EXTRA_KM_FEE=0/);
  }
});

// ---------------------------------------------------------------------------
// L11: κωδικός κράτησης υποχρεωτικός στο αίτημα αλλαγής
// ---------------------------------------------------------------------------

test('αίτημα αλλαγής: ο κωδικός κράτησης χωρίς «(αν υπάρχει)» και υποχρεωτικός (και χωρίς JavaScript)', async () => {
  const { app } = h.setup();
  const cr = await h.request(app).get('/contact?kind=change_request');
  assert.match(cr.text, /<span data-kind-only="change_request" >Κωδικός κράτησης \*<\/span><span data-kind-except="change_request" hidden>Κωδικός κράτησης \(αν υπάρχει\)<\/span>/);
  assert.match(cr.text, /data-required-for="change_request" required>/);
  const q = await h.request(app).get('/contact');
  assert.match(q.text, /<span data-kind-only="change_request" hidden>Κωδικός κράτησης \*<\/span><span data-kind-except="change_request" >Κωδικός κράτησης \(αν υπάρχει\)<\/span>/);
  assert.doesNotMatch(q.text, /data-required-for="change_request" required>/);
  assert.match((await h.request(app).get('/en/contact?kind=change_request')).text, /Booking reference \*/);
  assert.match((await h.request(app).get('/es/contact?kind=change_request')).text, /Código de reserva \*/);
  // Με JavaScript η ετικέτα και το «υποχρεωτικό» αλλάζουν μαζί με το είδος.
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');
  assert.match(js, /\[data-kind-except\][\s\S]*\[data-required-for\][\s\S]*el\.required = /);
});
