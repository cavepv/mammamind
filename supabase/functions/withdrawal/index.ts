const allowedOrigins = [
  'https://www.mammamind.se',
  'https://mammamind.se',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

async function hashClientIp(ip: string, key: string): Promise<string> {
  const hmacKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', hmacKey, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin');
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (!origin || !allowedOrigins.includes(origin)) {
    return Response.json({ error: 'Origin not allowed' }, { status: 403, headers });
  }
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405, headers });
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' || !request.body) {
    return Response.json({ error: 'Invalid request' }, { status: 400, headers });
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let raw = '';
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16384) {
      await reader.cancel();
      return Response.json({ error: 'Request too large' }, { status: 413, headers });
    }
    raw += decoder.decode(value, { stream: true });
  }
  raw += decoder.decode();

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return Response.json({ error: 'Invalid request' }, { status: 400, headers });
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return Response.json({ error: 'Invalid request' }, { status: 400, headers });
  }
  const fields = data as Record<string, unknown>;
  const { name, email, product, order, message, website, token } = fields;
  if (
    website !== '' ||
    typeof name !== 'string' || !name.trim() || name.length > 160 || /[\r\n\x00-\x1f\x7f]/.test(name) ||
    typeof email !== 'string' || email.length > 254 || /[\x00-\x1f\x7f]/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof product !== 'string' || !['Presentbox', 'Presentkort', 'Annat'].includes(product) ||
    typeof order !== 'string' || order.length > 120 || /[\r\n\x00-\x1f\x7f]/.test(order) ||
    typeof message !== 'string' || message.length > 2000 ||
    typeof token !== 'string' || !token || token.length > 2048
  ) {
    return Response.json({ error: 'Invalid request' }, { status: 400, headers });
  }

  const captchaKey = Deno.env.get('TURNSTILE_SECRET_KEY');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const clientIp = request.headers.get('cf-connecting-ip');
  if (!captchaKey || !resendKey || !supabaseUrl || !serviceKey || [
    '1x0000000000000000000000000000000AA',
    '2x0000000000000000000000000000000AA',
    '3x0000000000000000000000000000000AA',
  ].includes(captchaKey)) {
    console.error('Withdrawal: missing service configuration');
    return Response.json({ error: 'Service unavailable' }, { status: 503, headers });
  }
  if (!clientIp || clientIp.length > 45 || !/^[0-9a-fA-F:.]+$/.test(clientIp)) {
    console.error('Withdrawal: trusted client IP unavailable');
    return Response.json({ error: 'Service unavailable' }, { status: 503, headers });
  }

  try {
    const rateLimit = await fetch(new URL('/rest/v1/rpc/consume_withdrawal_rate_limit', supabaseUrl), {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_ip_hash: await hashClientIp(clientIp, serviceKey) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!rateLimit.ok) throw new Error('Rate limiter unavailable');
    const allowed = await rateLimit.json();
    if (allowed !== true && allowed !== false) throw new Error('Invalid rate limiter response');
    if (!allowed) return Response.json({ error: 'Too many requests' }, { status: 429, headers });

    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: captchaKey, response: token }),
      signal: AbortSignal.timeout(10000),
    });
    if (!verification.ok) throw new Error('CAPTCHA service unavailable');
    const challenge = await verification.json();
    if (
      challenge.success !== true ||
      challenge.hostname !== new URL(origin).hostname ||
      challenge.action !== 'withdrawal'
    ) {
      return Response.json({ error: 'Verification failed' }, { status: 400, headers });
    }

    const tokenHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    const idempotencyKey = Array.from(new Uint8Array(tokenHash), byte => byte.toString(16).padStart(2, '0')).join('');
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `withdrawal/${idempotencyKey}` },
      body: JSON.stringify({
        from: 'MammaMind <info@mammamind.se>',
        to: ['info@mammamind.se'],
        reply_to: email,
        subject: 'Begäran om att ångra köp',
        text: `Produkt: ${product}\nNamn: ${name.trim()}\nE-post: ${email}\nOrdernummer: ${order.trim() || 'Ej angivet'}\n\nMeddelande:\n${message.trim() || 'Inget meddelande'}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!emailResponse.ok) throw new Error('Email service unavailable');
    const sent = await emailResponse.json();
    if (typeof sent.id !== 'string' || !sent.id) throw new Error('Invalid email service response');
    return Response.json({ accepted: true }, { headers });
  } catch (error) {
    const knownErrors = ['Rate limiter unavailable', 'Invalid rate limiter response', 'CAPTCHA service unavailable', 'Email service unavailable', 'Invalid email service response'];
    const detail = error instanceof Error && knownErrors.includes(error.message) ? error.message : 'Service request failed';
    console.error('Withdrawal submission failed:', detail);
    return Response.json({ error: 'Service unavailable' }, { status: 503, headers });
  }
});
