const giftboxButton = document.getElementById('giftbox-buy');
const giftboxStatus = document.getElementById('giftbox-status');
const giftcardButton = document.getElementById('giftcard-buy');
const giftcardStatus = document.getElementById('giftcard-status');
const giftboxPrice = document.getElementById('giftbox-price');
const giftcardPrice = document.getElementById('giftcard-price');
const availabilityUrl = 'https://mkpqkcrvtlwobbevwcrg.supabase.co/functions/v1/giftbox-status';
let giftboxCheckPending = false;
let giftcardCheckPending = false;

async function fetchProduct(product) {
  const response = await fetch(product ? `${availabilityUrl}?product=${product}` : availabilityUrl, {
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(`Availability returned HTTP ${response.status}`);
  const result = await response.json();
  if (typeof result.available !== 'boolean' || !Number.isSafeInteger(result.price) || result.price < 0) {
    throw new Error('Invalid availability response');
  }
  return result;
}

function formatPrice(price) {
  return new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK' }).format(price / 100);
}

async function checkGiftboxAvailability() {
  if (giftboxCheckPending) return;
  giftboxCheckPending = true;

  try {
    const result = await fetchProduct();
    giftboxPrice.textContent = formatPrice(result.price);
    if (result.available) {
      giftboxButton.setAttribute('href', 'https://buy.stripe.com/aFa7sK6ih6Rrfojg4z1kA02?locale=sv');
      giftboxButton.removeAttribute('aria-disabled');
      giftboxButton.textContent = 'Köp presentkorg';
      giftboxStatus.textContent = '';
    } else {
      giftboxButton.removeAttribute('href');
      giftboxButton.setAttribute('aria-disabled', 'true');
      giftboxButton.textContent = 'Slutsålt';
      giftboxStatus.textContent = 'Alla sex presentkorgar är slutsålda.';
    }
  } catch (error) {
    console.error('Giftbox availability check failed:', error);
    giftboxButton.removeAttribute('href');
    giftboxButton.setAttribute('aria-disabled', 'true');
    giftboxPrice.textContent = 'Pris visas i kassan';
    giftboxButton.textContent = 'Köp tillfälligt otillgängligt';
    giftboxStatus.textContent = 'Kunde inte kontrollera tillgängligheten. Vi försöker igen automatiskt. Kontakta info@mammamind.se om problemet kvarstår.';
  } finally {
    giftboxCheckPending = false;
  }
}

async function checkGiftcardPrice() {
  if (giftcardCheckPending) return;
  giftcardCheckPending = true;

  try {
    const result = await fetchProduct('giftcard');
    giftcardPrice.textContent = formatPrice(result.price);
    if (result.available) {
      giftcardButton.setAttribute('href', 'https://buy.stripe.com/5kQeVc0XXdfP0tpf0v1kA00?locale=sv');
      giftcardButton.removeAttribute('aria-disabled');
      giftcardButton.textContent = 'Köp presentkort';
      giftcardStatus.textContent = '';
    } else {
      giftcardButton.removeAttribute('href');
      giftcardButton.setAttribute('aria-disabled', 'true');
      giftcardButton.textContent = 'Inte tillgängligt';
      giftcardStatus.textContent = 'Presentkortet är inte tillgängligt för köp just nu.';
    }
  } catch (error) {
    console.error('Giftcard availability check failed:', error);
    giftcardButton.removeAttribute('href');
    giftcardButton.setAttribute('aria-disabled', 'true');
    giftcardPrice.textContent = 'Pris visas i kassan';
    giftcardButton.textContent = 'Köp tillfälligt otillgängligt';
    giftcardStatus.textContent = 'Kunde inte kontrollera tillgängligheten. Vi försöker igen automatiskt. Kontakta info@mammamind.se om problemet kvarstår.';
  } finally {
    giftcardCheckPending = false;
  }
}

async function refreshGifts() {
  await Promise.all([checkGiftboxAvailability(), checkGiftcardPrice()]);
}

giftboxButton.addEventListener('click', event => {
  if (giftboxButton.getAttribute('aria-disabled') === 'true') event.preventDefault();
});

giftcardButton.addEventListener('click', event => {
  if (giftcardButton.getAttribute('aria-disabled') === 'true') event.preventDefault();
});

refreshGifts();
setInterval(refreshGifts, 30000);
window.addEventListener('focus', refreshGifts);
