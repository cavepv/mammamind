const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('withdrawal page is linked and defaults to an unavailable form', () => {
  assert.ok(fs.existsSync('subpages/angra-kop.html'), 'Withdrawal page must exist');
  const page = fs.readFileSync('subpages/angra-kop.html', 'utf8');
  const footer = fs.readFileSync('assets/partials/footer.html', 'utf8');
  assert.match(footer, /href="\/subpages\/angra-kop\.html"/);
  assert.match(page, /id="withdrawal-form"/);
  assert.match(page, /id="withdrawal-submit"[^>]*disabled/);
  assert.match(page, /mailto:info@mammamind\.se/);
  assert.match(page, /name="website"[^>]*tabindex="-1"[^>]*autocomplete="off"/);
});

test('withdrawal endpoint validates requests and only sends verified submissions', async () => {
  let handler;
  const secrets = { TURNSTILE_SECRET_KEY: 'test-secret', RESEND_API_KEY: 'test-key' };
  global.Deno = {
    env: { get: name => secrets[name] },
    serve: fn => { handler = fn; },
  };
  await import('../supabase/functions/withdrawal/index.ts');

  const originalFetch = global.fetch;
  const originalError = console.error;
  const calls = [];
  let challenge = { success: true, hostname: 'www.mammamind.se', action: 'withdrawal' };
  let captchaStatus = 200;
  let emailStatus = 200;
  let captchaThrows = false;
  const errors = [];
  console.error = (...args) => errors.push(args.join(' '));
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('siteverify')) {
      if (captchaThrows) throw new Error('private data from service');
      return Response.json(challenge, { status: captchaStatus });
    }
    if (String(url) === 'https://api.resend.com/emails') {
      return Response.json({ id: 'test-email' }, { status: emailStatus });
    }
    throw new Error('Unexpected request');
  };
  const payload = {
    product: 'Presentbox',
    name: 'Testperson',
    email: 'test@example.invalid',
    order: '',
    message: 'Jag vill ångra köpet.',
    token: 'test-token',
    website: '',
  };
  const request = (body = payload, origin = 'https://www.mammamind.se') => new Request('https://example.invalid/withdrawal', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  try {
    let response = await handler(new Request('https://example.invalid/withdrawal', {
      method: 'OPTIONS',
      headers: { Origin: 'https://www.mammamind.se' },
    }));
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'https://www.mammamind.se');
    response = await handler(request());
    assert.equal(response.status, 200);
    assert.equal(calls.length, 2);
    const sent = JSON.parse(calls[1].options.body);
    assert.equal(sent.to[0], 'info@mammamind.se');
    assert.equal(sent.reply_to, payload.email);
    assert.match(sent.text, /Jag vill ångra köpet/);
    assert.match(calls[1].options.headers['Idempotency-Key'], /^withdrawal\/[a-f0-9]{64}$/);

    calls.length = 0;
    assert.equal((await handler(request({ ...payload, website: 'https://spam.invalid' }))).status, 400);
    assert.equal((await handler(request({ ...payload, website: null }))).status, 400);
    assert.equal(calls.length, 0, 'Honeypot submissions must not contact external services');
    assert.equal((await handler(request({ ...payload, token: '' }))).status, 400);
    assert.equal((await handler(request({ ...payload, email: 'not-an-email' }))).status, 400);
    assert.equal((await handler(request({ ...payload, email: 'test\0@example.invalid' }))).status, 400);
    assert.equal((await handler(request({ ...payload, message: 'x'.repeat(2001) }))).status, 400);
    assert.equal((await handler(request({ ...payload, message: 'x'.repeat(17000) }))).status, 413);
    assert.equal((await handler(request(payload, 'https://attacker.invalid'))).status, 403);
    assert.equal(calls.length, 0);

    challenge = { success: false };
    assert.equal((await handler(request())).status, 400);
    assert.equal(calls.length, 1, 'Invalid CAPTCHA must not send email');
    challenge = { success: true, hostname: 'attacker.invalid', action: 'withdrawal' };
    assert.equal((await handler(request())).status, 400);
    challenge = { success: true, hostname: 'www.mammamind.se', action: 'other' };
    assert.equal((await handler(request())).status, 400);

    challenge = { success: true, hostname: 'www.mammamind.se', action: 'withdrawal' };
    captchaStatus = 500;
    assert.equal((await handler(request())).status, 503);
    captchaStatus = 200;
    captchaThrows = true;
    assert.equal((await handler(request())).status, 503);
    assert.doesNotMatch(errors.at(-1), /private data from service/);
    captchaThrows = false;
    emailStatus = 500;
    assert.equal((await handler(request())).status, 503);
    secrets.TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';
    assert.equal((await handler(request())).status, 503, 'Public test secrets must not enable submissions');
    delete secrets.TURNSTILE_SECRET_KEY;
    assert.equal((await handler(request())).status, 503);
  } finally {
    global.fetch = originalFetch;
    console.error = originalError;
  }
});

test('form reports delivery uncertainty and preserves feedback after CAPTCHA refresh', async () => {
  const form = {
    dataset: { sitekey: 'valid-site-key' },
    addEventListener(name, callback) { this[name] = callback; },
    reset() {},
  };
  const button = { disabled: true };
  const status = { textContent: '' };
  const elements = { 'withdrawal-form': form, 'withdrawal-submit': button, 'withdrawal-status': status };
  let captcha;
  const turnstile = {
    render(_selector, options) { captcha = options; return 'widget'; },
    reset() { captcha.callback('new-token'); },
  };
  let accepted = false;
  let submitted;
  const context = {
    document: {
      getElementById: id => elements[id],
      createElement: () => ({}),
      head: { append: script => script.onload() },
    },
    window: { turnstile },
    FormData: class {
      get(name) { return ({ product: 'Presentbox', name: 'Testperson', email: 'test@example.invalid', order: '', message: '', website: 'spam' })[name]; }
    },
    fetch: async (_url, options) => {
      submitted = JSON.parse(options.body);
      return accepted ? Response.json({ accepted: true }) : new Response(null, { status: 503 });
    },
    AbortSignal,
    console: { error() {} },
  };
  vm.runInNewContext(fs.readFileSync('assets/js/withdrawal.js', 'utf8'), context);
  captcha.callback('token');
  await form.submit({ preventDefault() {} });
  assert.equal(submitted.website, 'spam');
  assert.match(status.textContent, /kan redan ha skickats/);
  accepted = true;
  await form.submit({ preventDefault() {} });
  assert.match(status.textContent, /har skickats/);
});
