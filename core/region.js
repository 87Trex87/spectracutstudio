'use strict';
/* Spectra region: country standards (dialling code, currency, VAT/sales tax) and money and phone formatting.
   The profile picks the default country (P.units.country); Settings › Country changes it per workspace. */
const COUNTRIES = [
  { id: 'ZA', spaced: true, name: 'South Africa', dial: '27', currency: 'ZAR', symbol: 'R', vat: 15, locale: 'en-ZA' },
  { id: 'NA', spaced: true, name: 'Namibia', dial: '264', currency: 'NAD', symbol: 'N$', vat: 15, locale: 'en-NA' },
  { id: 'BW', spaced: true, name: 'Botswana', dial: '267', currency: 'BWP', symbol: 'P', vat: 14, locale: 'en-BW' },
  { id: 'GB', name: 'United Kingdom', dial: '44', currency: 'GBP', symbol: '£', vat: 20, locale: 'en-GB' },
  { id: 'IE', name: 'Ireland', dial: '353', currency: 'EUR', symbol: '€', vat: 23, locale: 'en-IE' },
  { id: 'US', name: 'United States', dial: '1', currency: 'USD', symbol: '$', vat: 0, locale: 'en-US' },
  { id: 'CA', name: 'Canada', dial: '1', currency: 'CAD', symbol: '$', vat: 5, locale: 'en-CA' },
  { id: 'AU', name: 'Australia', dial: '61', currency: 'AUD', symbol: '$', vat: 10, locale: 'en-AU' },
  { id: 'NZ', name: 'New Zealand', dial: '64', currency: 'NZD', symbol: '$', vat: 15, locale: 'en-NZ' },
  { id: 'DE', name: 'Germany', dial: '49', currency: 'EUR', symbol: '€', vat: 19, locale: 'de-DE' },
  { id: 'NL', name: 'Netherlands', dial: '31', currency: 'EUR', symbol: '€', vat: 21, locale: 'nl-NL' }
];
Settings.groups.find(g => g.id === 'general').keys.push('country', 'country_code', 'currency_symbol');

const Region = {
  country() { return COUNTRIES.find(c => c.id === (Settings.get('country') || P.units.country)) || COUNTRIES[0]; },
  /* A new workspace starts on the profile's country. */
  async ensure() { if (Settings.get('country')) return; await this.apply(P.units.country || 'ZA'); },
  /* Switches every country standard at once; each can still be changed by hand after. */
  async apply(id) { const c = COUNTRIES.find(x => x.id === id); if (!c) return;
    await Settings.set('country', c.id); await Settings.set('country_code', c.dial); await Settings.set('currency', c.currency);
    await Settings.set('currency_symbol', c.symbol); await Settings.set('vat_rate', String(c.vat)); },
  dial: () => (Settings.get('country_code') || Region.country().dial).replace(/\D/g, ''),
  vat: () => { const v = parseFloat(Settings.get('vat_rate')); return isFinite(v) ? v / 100 : Region.country().vat / 100; },
  symbol: () => Settings.get('currency_symbol') || Region.country().symbol
};
/* R 1 234.50 (the country's own grouping and decimals). */
function money(n) { if (n == null || n === '' || !isFinite(+n)) return ''; const c = Region.country();
  /* Southern Africa: space between thousands and a decimal point (R 1 234.50), as on most local invoices. */
  const t = (+n).toLocaleString(c.spaced ? 'en-US' : c.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return Region.symbol() + ' ' + (c.spaced ? t.replace(/,/g, ' ') : t); }

/* Phone numbers are kept in international form (+27 82 123 4567) so WhatsApp and links work.
   A local number starting with 0 gets the workspace's dialling code. Returns null when the country can't be told. */
function intlPhone(v) {
  const t = String(v || '').trim(); if (!t) return '';
  if (t.startsWith('+')) return t;
  if (t.startsWith('00')) return '+' + t.slice(2);
  if (/^0\d/.test(t) && Region.dial()) return `+${Region.dial()} ${t.slice(1)}`;
  return null;
}
const phoneHint = () => `+${Region.dial()} 82 123 4567`;
document.addEventListener('focusin', (e) => { if (e.target.matches?.('input[type=tel]') && !e.target.placeholder && Boot.booted) e.target.placeholder = phoneHint(); });
document.addEventListener('focusout', (e) => {
  const i = e.target; if (!i.matches?.('input[type=tel]') || !Boot.booted) return;
  const v = intlPhone(i.value);
  if (v === null) { i.classList.add('bad'); toast(`Start the number with 0 or with + and the country code (e.g. ${phoneHint()}).`, 4000); return; }
  i.classList.remove('bad');
  if (v !== i.value.trim()) { i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }
}, true);
/* Digits for wa.me links. */
const waDigits = (p) => { const v = intlPhone(p); return v ? v.replace(/\D/g, '') : ''; };
