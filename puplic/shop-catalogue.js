/* Shop settings: change currency, delivery charge or WhatsApp number here. */
const SF_SETTINGS = {
  currency: 'USD',
  locale: 'en-US',
  deliveryFee: 2,
  taxPercent: 5,
  whatsappNumber: '256727267634',
  storageKey: 'somafish-shop1-cart-v1'
};
function shopTaxCents(subtotalCents) {
  return Math.round(subtotalCents * SF_SETTINGS.taxPercent / 100);
}
if (typeof module === 'object' && module.exports) module.exports = { SF_SETTINGS, shopTaxCents };
