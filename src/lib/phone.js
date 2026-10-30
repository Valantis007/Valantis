'use strict';

// Τηλέφωνο σε διεθνή μορφή, μόνο ψηφία (π.χ. «+30 694 123 4567» → "306941234567"), όπως το
// χρειάζεται το WhatsApp (https://wa.me/306941234567). Χωρίς εξαρτήσεις: το χρησιμοποιεί και το config.
//
//  - «+…» ή «00…»: ήδη με κωδικό χώρας.
//  - Ελληνικό κινητό ή σταθερό χωρίς κωδικό (69…, 2…, 10 ψηφία): μπαίνει το 30 μπροστά.
//  - Αριθμός που ξεκινά με 0 (εθνική μορφή άλλης χώρας, π.χ. 07700 900123): δεν ξέρουμε τη χώρα → null.
//  - Αλλιώς θεωρείται ότι γράφτηκε ήδη με κωδικό χώρας χωρίς το «+» (π.χ. 447700900123).
// Αποτέλεσμα: 8 έως 15 ψηφία (όριο του διεθνούς προτύπου E.164), αλλιώς null.

// «+44 (0)7700 900123»: το «(0)» μετά τον κωδικό χώρας δεν καλείται από το εξωτερικό.
function cleanText(raw) {
  return String(raw === undefined || raw === null ? '' : raw)
    .trim()
    .replace(/^((?:\+|00)\s*\d{1,3})[\s.-]*\(0\)/, '$1 ');
}

function internationalDigits(raw) {
  const text = cleanText(raw);
  if (!text) return null;
  const plus = /^\+/.test(text);
  let digits = text.replace(/\D/g, '');
  if (!digits) return null;
  if (!plus) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (/^(69\d{8}|2\d{9})$/.test(digits)) digits = `30${digits}`;
    else if (digits.startsWith('0')) return null;
  }
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  return digits;
}

/**
 * Τηλέφωνο ΠΕΛΑΤΗ για το WhatsApp: μόνο όταν η χώρα είναι βέβαιη, για να μην ανοίξει συνομιλία με
 * άλλον άνθρωπο (π.χ. «347 123 4567» δεν είναι +34…, «(212) 555-0123» δεν είναι +30 212…):
 *  - «+…» ή «00…» (με κωδικό χώρας· το «(0)» μετά τον κωδικό αφαιρείται),
 *  - ελληνικό κινητό 69XXXXXXXX (10 ψηφία, με ή χωρίς κενά).
 * Αλλιώς null (η διαχείριση εξηγεί ότι λείπει ο κωδικός χώρας).
 */
function customerDigits(raw) {
  const text = cleanText(raw);
  if (!text) return null;
  if (/^(\+|00)/.test(text)) return internationalDigits(text);
  if (/^69\d{8}$/.test(text.replace(/[\s.-]/g, ''))) return internationalDigits(text);
  return null;
}

module.exports = { internationalDigits, customerDigits };
