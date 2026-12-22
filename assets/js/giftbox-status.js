const giftboxButton = document.getElementById('giftbox-buy');
const giftboxStatus = document.getElementById('giftbox-status');
const giftcardButton = document.getElementById('giftcard-buy');
const giftcardStatus = document.getElementById('giftcard-status');
const giftboxPrice = document.getElementById('giftbox-price');
const giftcardPrice = document.getElementById('giftcard-price');
const availabilityUrl = 'https://mkpqkcrvtlwobbevwcrg.supabase.co/functions/v1/giftbox-status';
const isEnglish = document.documentElement.lang === 'en';
const checkoutLocale = isEnglish ? 'en' : 'sv';
const copy = isEnglish ? {
  unavailablePrice: 'Price shown at checkout',
  buyGiftbox: 'Buy gift box',
  soldOut: 'Sold out',
  giftboxesSoldOut: 'All six gift boxes are sold out.',
  temporaryUnavailable: 'Temporarily unavailable',
  availabilityError: 'Could not check availability. We will try again automatically. Contact info@mammamind.se if the problem persists.',
  buyGiftcard: 'Buy gift card',
  giftcardUnavailable: 'Unavailable',
  giftcardUnavailableMessage: 'The gift card is not available to buy right now.',
} : {
  unavailablePrice: 'Pris visas i kassan',
  buyGiftbox: 'Köp presentkorg',
  soldOut: 'Slutsålt',
  giftboxesSoldOut: 'Alla sex presentkorgar är slutsålda.',
  temporaryUnavailable: 'Köp tillfälligt otillgängligt',
  availabilityError: 'Kunde inte kontrollera tillgängligheten. Vi försöker igen automatiskt. Kontakta info@mammamind.se om problemet kvarstår.',
  buyGiftcard: 'Köp presentkort',
  giftcardUnavailable: 'Inte tillgängligt',
  giftcardUnavailableMessage: 'Presentkortet är inte tillgängligt för köp just nu.',
};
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
  return new Intl.NumberFormat(isEnglish ? 'en-SE' : 'sv-SE', { style: 'currency', currency: 'SEK' }).format(price / 100);
}

async function checkGiftboxAvailability() {
  if (giftboxCheckPending) return;
  giftboxCheckPending = true;

  try {
    const result = await fetchProduct();
    giftboxPrice.textContent = formatPrice(result.price);
    if (result.available) {
      giftboxButton.setAttribute('href', `https://buy.stripe.com/aFa7sK6ih6Rrfojg4z1kA02?locale=${checkoutLocale}`);
      giftboxButton.removeAttribute('aria-disabled');
      giftboxButton.textContent = copy.buyGiftbox;
      giftboxStatus.textContent = '';
    } else {
      giftboxButton.removeAttribute('href');
      giftboxButton.setAttribute('aria-disabled', 'true');
      giftboxButton.textContent = copy.soldOut;
      giftboxStatus.textContent = copy.giftboxesSoldOut;
    }
  } catch (error) {
    console.error('Giftbox availability check failed:', error);
    giftboxButton.removeAttribute('href');
    giftboxButton.setAttribute('aria-disabled', 'true');
    giftboxPrice.textContent = copy.unavailablePrice;
    giftboxButton.textContent = copy.temporaryUnavailable;
    giftboxStatus.textContent = copy.availabilityError;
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
      giftcardButton.setAttribute('href', `https://buy.stripe.com/5kQeVc0XXdfP0tpf0v1kA00?locale=${checkoutLocale}`);
      giftcardButton.removeAttribute('aria-disabled');
      giftcardButton.textContent = copy.buyGiftcard;
      giftcardStatus.textContent = '';
    } else {
      giftcardButton.removeAttribute('href');
      giftcardButton.setAttribute('aria-disabled', 'true');
      giftcardButton.textContent = copy.giftcardUnavailable;
      giftcardStatus.textContent = copy.giftcardUnavailableMessage;
    }
  } catch (error) {
    console.error('Giftcard availability check failed:', error);
    giftcardButton.removeAttribute('href');
    giftcardButton.setAttribute('aria-disabled', 'true');
    giftcardPrice.textContent = copy.unavailablePrice;
    giftcardButton.textContent = copy.temporaryUnavailable;
    giftcardStatus.textContent = copy.availabilityError;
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
