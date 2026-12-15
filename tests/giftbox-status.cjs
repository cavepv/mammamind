const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function main() {
  const html = fs.readFileSync('subpages/mammamind-gifts.html', 'utf8');
  assert.match(html, /id="giftbox-buy"/, 'Giftbox checkout must wait for stock verification');
  assert.match(html, /id="giftbox-status"[^>]*role="status"/);
  assert.match(html, /id="giftbox-price"/);
  assert.match(html, /id="giftcard-price"/);
  assert.match(html, /id="giftcard-buy"[^>]*aria-disabled="true"/);
  assert.match(html, /id="giftcard-status"[^>]*role="status"/);

  let handler;
  const secrets = {
    STRIPE_GIFTBOX_READ_KEY: 'rk_test_example',
    STRIPE_GIFTBOX_PAYMENT_LINK_ID: 'plink_example',
  };
  global.Deno = {
    env: { get: name => secrets[name] },
    serve: fn => { handler = fn; },
  };
  await import('../supabase/functions/giftbox-status/index.ts');

  const link = {
    active: true,
    url: 'https://buy.stripe.com/aFa7sK6ih6Rrfojg4z1kA02',
    restrictions: { completed_sessions: { limit: 6 } },
    line_items: { data: [{ quantity: 1, price: { unit_amount: 150000, currency: 'sek', type: 'one_time' } }], has_more: false },
  };
  const giftcard = {
    active: true,
    url: 'https://buy.stripe.com/5kQeVc0XXdfP0tpf0v1kA00',
    line_items: { data: [{ quantity: 1, price: { unit_amount: 199900, currency: 'sek', type: 'one_time' } }], has_more: false },
  };
  const originalFetch = global.fetch;
  const originalError = console.error;
  const errors = [];
  console.error = (...args) => errors.push(args);
  try {
    global.fetch = async url => Response.json(String(url).includes('plink_1UgsYTCDXOU2sGG0WtkOR6K1') ? giftcard : link);
    const request = () => new Request('https://example.com/giftbox-status');
    let response = await handler(request());
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { available: true, price: 150000 });
    assert.equal(response.headers.get('Cache-Control'), 'no-store');

    response = await handler(new Request('https://example.com/giftbox-status?product=giftcard'));
    assert.deepEqual(await response.json(), { available: true, price: 199900 });
    giftcard.line_items.data[0].price.unit_amount = null;
    assert.equal((await handler(new Request('https://example.com/giftbox-status?product=giftcard'))).status, 503);
    giftcard.line_items.data[0].price.unit_amount = 199900;

    link.active = false;
    response = await handler(request());
    assert.deepEqual(await response.json(), { available: false, price: 150000 });

    link.restrictions.completed_sessions.limit = 7;
    assert.equal((await handler(request())).status, 503, 'Unconfigured cap must not enable checkout');
    link.restrictions.completed_sessions.limit = 6;
    link.url = 'https://buy.stripe.com/wrong-product';
    assert.equal((await handler(request())).status, 503);
    link.url = 'https://buy.stripe.com/aFa7sK6ih6Rrfojg4z1kA02';
    global.fetch = async () => new Response('Unauthorized', { status: 401 });
    assert.equal((await handler(request())).status, 503);
    delete secrets.STRIPE_GIFTBOX_READ_KEY;
    assert.equal((await handler(request())).status, 503);
    assert.ok(errors.length, 'Backend configuration/fetch failures must be logged');

    const button = {
      textContent: 'Kontrollerar tillgänglighet…',
      attrs: { 'aria-disabled': 'true' },
      setAttribute(name, value) { this.attrs[name] = value; },
      getAttribute(name) { return this.attrs[name]; },
      removeAttribute(name) { delete this.attrs[name]; },
      addEventListener(name, fn) { this[name] = fn; },
    };
    const status = { textContent: '' };
    const giftcardButton = {
      textContent: 'Kontrollerar tillgänglighet…',
      attrs: { 'aria-disabled': 'true' },
      setAttribute(name, value) { this.attrs[name] = value; },
      getAttribute(name) { return this.attrs[name]; },
      removeAttribute(name) { delete this.attrs[name]; },
      addEventListener(name, fn) { this[name] = fn; },
    };
    const giftcardStatus = { textContent: '' };
    const giftboxPrice = { textContent: '' };
    const giftcardPrice = { textContent: '' };
    let result = { available: true, price: 150000 };
    let giftcardResult = { available: true, price: 199900 };
    let interval;
    const context = {
      document: { getElementById: id => ({
        'giftbox-buy': button, 'giftbox-status': status,
        'giftcard-buy': giftcardButton, 'giftcard-status': giftcardStatus,
        'giftbox-price': giftboxPrice, 'giftcard-price': giftcardPrice,
      })[id] },
      fetch: async url => Response.json(String(url).includes('product=giftcard') ? giftcardResult : result),
      AbortSignal,
      setInterval: fn => { interval = fn; },
      window: { addEventListener() {} },
      console: { error() {} },
    };
    vm.runInNewContext(fs.readFileSync('assets/js/giftbox-status.js', 'utf8'), context);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(button.textContent, 'Köp presentkorg');
    assert.equal(button.attrs.href, `${link.url}?locale=sv`);
    assert.match(giftboxPrice.textContent, /1\s*500/);
    assert.match(giftcardPrice.textContent, /1\s*999/);
    assert.equal(giftcardButton.textContent, 'Köp presentkort');
    assert.equal(giftcardButton.attrs.href, `${giftcard.url}?locale=sv`);

    const originalClientFetch = context.fetch;
    const pending = [];
    context.fetch = url => new Promise(resolve => {
      pending.push(() => resolve(Response.json(String(url).includes('product=giftcard') ? giftcardResult : result)));
    });
    const refreshing = interval();
    assert.equal(button.attrs.href, `${link.url}?locale=sv`, 'Giftbox remains clickable during refresh');
    assert.equal(giftcardButton.attrs.href, `${giftcard.url}?locale=sv`, 'Giftcard remains clickable during refresh');
    pending.forEach(resolve => resolve());
    await refreshing;
    context.fetch = originalClientFetch;

    giftcardResult = { available: false, price: 199900 };
    await interval();
    assert.equal(giftcardButton.attrs.href, undefined);
    assert.equal(giftcardButton.attrs['aria-disabled'], 'true');
    assert.match(giftcardStatus.textContent, /inte tillgängligt/);
    assert.equal(button.attrs.href, `${link.url}?locale=sv`, 'Inactive giftcard must not disable giftbox');
    let giftcardPrevented = false;
    giftcardButton.click({ preventDefault() { giftcardPrevented = true; } });
    assert.ok(giftcardPrevented);

    giftcardResult = { available: true, price: 199900 };
    await interval();
    assert.equal(giftcardButton.attrs.href, `${giftcard.url}?locale=sv`);

    result = { available: false, price: 150000 };
    await interval();
    assert.equal(button.textContent, 'Slutsålt');
    assert.equal(button.attrs.href, undefined);
    assert.equal(button.attrs['aria-disabled'], 'true');
    let prevented = false;
    button.click({ preventDefault() { prevented = true; } });
    assert.ok(prevented, 'Disabled checkout must prevent navigation');

    context.fetch = async () => new Response('Unavailable', { status: 503 });
    await interval();
    assert.equal(button.attrs.href, undefined);
    assert.match(status.textContent, /Kunde inte kontrollera/);
    assert.notEqual(button.textContent, 'Slutsålt', 'Network failure is not sold out');
    assert.equal(giftboxPrice.textContent, 'Pris visas i kassan');
    assert.equal(giftcardPrice.textContent, 'Pris visas i kassan');
    assert.equal(giftcardButton.attrs.href, undefined);
    assert.equal(giftcardButton.attrs['aria-disabled'], 'true');
    assert.match(giftcardStatus.textContent, /Kunde inte kontrollera/);
  } finally {
    global.fetch = originalFetch;
    console.error = originalError;
    delete global.Deno;
  }
  console.log('Giftbox availability checks passed');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
