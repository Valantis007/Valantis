'use strict';

// Διορθώσεις μετά τον τρίτο έλεγχο: σύνολο κράτησης που άλλαξε πριν την υποβολή, χιλιόμετρα πέραν
// του ορίου (χρέωση ανά χλμ.), τηλέφωνο με κωδικό χώρας, κωδικός κράτησης στο αίτημα αλλαγής.
// Ορολογία (docs/i18n.md): κράτηση = booking / reserva, τιμοκατάλογος = price list / tarifas.

module.exports = {
  en: {
    // Φόρμα κράτησης: το σύνολο που είδε ο πελάτης διαφέρει από αυτό που θα χρεωθεί (src/routes/booking.js)
    'Το σύνολο άλλαξε· ελέγξτε το νέο ποσό πριν την κράτηση.': 'The total has changed; check the new amount before booking.',
    // Χιλιόμετρα με όριο και χρέωση πέραν του ορίου (src/lib/mileage.js, EXTRA_KM_FEE)
    'Όριο: {km} χλμ. ανά ημέρα· κάθε επιπλέον χλμ. {price}': 'Limit: {km} km per day; each extra km {price}',
    'Όριο: {km} χλμ. ανά ημέρα· χωρίς χρέωση για επιπλέον χιλιόμετρα': 'Limit: {km} km per day; no charge for extra kilometres',
    'έως {km} χλμ. ανά ημέρα· κάθε επιπλέον χλμ. {price}': 'up to {km} km per day; each extra km {price}',
    'έως {km} χλμ. ανά ημέρα· χωρίς χρέωση για επιπλέον χιλιόμετρα': 'up to {km} km per day; no charge for extra kilometres',
    '<strong>Χιλιόμετρα:</strong> {mileage}.': '<strong>Mileage:</strong> {mileage}.',
    // Φόρμα κράτησης: τηλέφωνο (για το WhatsApp του γραφείου χρειάζεται ο κωδικός χώρας)
    'Με κωδικό χώρας για ξένα τηλέφωνα (π.χ. +44).': 'With the country code for foreign numbers (e.g. +44).',
  },
  es: {
    'Το σύνολο άλλαξε· ελέγξτε το νέο ποσό πριν την κράτηση.': 'El total ha cambiado; compruebe el nuevo importe antes de reservar.',
    'Όριο: {km} χλμ. ανά ημέρα· κάθε επιπλέον χλμ. {price}': 'Límite: {km} km al día; cada km adicional {price}',
    'Όριο: {km} χλμ. ανά ημέρα· χωρίς χρέωση για επιπλέον χιλιόμετρα': 'Límite: {km} km al día; sin cargo por los kilómetros adicionales',
    'έως {km} χλμ. ανά ημέρα· κάθε επιπλέον χλμ. {price}': 'hasta {km} km al día; cada km adicional {price}',
    'έως {km} χλμ. ανά ημέρα· χωρίς χρέωση για επιπλέον χιλιόμετρα': 'hasta {km} km al día; sin cargo por los kilómetros adicionales',
    '<strong>Χιλιόμετρα:</strong> {mileage}.': '<strong>Kilometraje:</strong> {mileage}.',
    'Με κωδικό χώρας για ξένα τηλέφωνα (π.χ. +44).': 'Con el prefijo del país para teléfonos extranjeros (p. ej., +44).',
  },
};
