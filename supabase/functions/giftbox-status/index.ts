const checkoutUrl = 'https://buy.stripe.com/aFa7sK6ih6Rrfojg4z1kA02';
const allowedOrigins = [
  'https://www.mammamind.se',
  'https://mammamind.se',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
];

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin');
  const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
  if (origin && !allowedOrigins.includes(origin)) {
    return Response.json({ error: 'Origin not allowed' }, { status: 403, headers });
  }
  if (origin) headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'GET') {
    return Response.json({ error: 'Method not allowed' }, { status: 405, headers });
  }

  const key = Deno.env.get('STRIPE_GIFTBOX_READ_KEY');
  const product = new URL(request.url).searchParams.get('product');
  if (product !== null && product !== 'giftcard') {
    return Response.json({ error: 'Invalid product' }, { status: 400, headers });
  }
  const giftcard = product === 'giftcard';
  const linkId = giftcard ? 'plink_1UgsYTCDXOU2sGG0WtkOR6K1' : Deno.env.get('STRIPE_GIFTBOX_PAYMENT_LINK_ID');
  if (!key || !linkId || !/^plink_[A-Za-z0-9]+$/.test(linkId)) {
    console.error('Giftbox status: missing or invalid Stripe configuration');
    return Response.json({ error: 'Availability unavailable' }, { status: 503, headers });
  }

  try {
    const response = await fetch(`https://api.stripe.com/v1/payment_links/${linkId}?expand%5B%5D=line_items`, {
      headers: {
        Authorization: `Bearer ${key}`,
        'Stripe-Version': '2026-06-24.dahlia',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`Stripe returned HTTP ${response.status}`);
    const link = await response.json();
    if (
      link.url !== (giftcard ? 'https://buy.stripe.com/5kQeVc0XXdfP0tpf0v1kA00' : checkoutUrl) ||
      typeof link.active !== 'boolean' ||
      (!giftcard && link.restrictions?.completed_sessions?.limit !== 6)
    ) {
      throw new Error('Giftbox Payment Link must match checkout URL and have a six-payment limit');
    }
    const items = link.line_items;
    const item = items?.data?.[0];
    if (
      items?.data?.length !== 1 || items.has_more !== false ||
      item.quantity !== 1 || item.price?.currency !== 'sek' ||
      item.price?.type !== 'one_time' ||
      !Number.isSafeInteger(item.price?.unit_amount) || item.price.unit_amount < 0
    ) {
      throw new Error('Payment Link must have one fixed SEK price');
    }
    return Response.json({ available: link.active, price: item.price.unit_amount }, { headers });
  } catch (error) {
    console.error('Giftbox status lookup failed:', error instanceof Error ? error.message : 'Unknown error');
    return Response.json({ error: 'Availability unavailable' }, { status: 503, headers });
  }
});
