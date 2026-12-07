const withdrawalForm = document.getElementById('withdrawal-form');
const withdrawalButton = document.getElementById('withdrawal-submit');
const withdrawalStatus = document.getElementById('withdrawal-status');
const siteKey = withdrawalForm.dataset.sitekey;
let captchaToken = '';
let widgetId;
let submitting = false;
let submissionFeedback = false;

function showWithdrawalError() {
  withdrawalButton.disabled = true;
  withdrawalStatus.textContent = 'Det gick inte att bekräfta att din begäran skickades. Den kan redan ha skickats; kontakta info@mammamind.se om du är osäker.';
}

withdrawalForm.addEventListener('input', () => {
  if (!submissionFeedback) return;
  submissionFeedback = false;
  if (captchaToken) withdrawalStatus.textContent = 'Verifieringen är klar. Du kan skicka din begäran.';
});

withdrawalForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!captchaToken || submitting) return;
  submitting = true;
  withdrawalButton.disabled = true;
  withdrawalStatus.textContent = 'Skickar din begäran…';
  const fields = new FormData(withdrawalForm);
  try {
    const response = await fetch('https://mkpqkcrvtlwobbevwcrg.supabase.co/functions/v1/withdrawal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        product: fields.get('product'),
        name: fields.get('name'),
        email: fields.get('email'),
        order: fields.get('order'),
        message: fields.get('message'),
        website: fields.get('website'),
        token: captchaToken,
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (response.status === 429) {
      withdrawalStatus.textContent = 'Vi kan inte ta emot fler försök just nu. Vänta en stund eller kontakta oss via e-post.';
      return;
    }
    if (!response.ok || (await response.json()).accepted !== true) throw new Error('Submission was not accepted');
    withdrawalForm.reset();
    withdrawalStatus.textContent = 'Din begäran har skickats till vår e-posttjänst. Om du inte får svar, kontakta info@mammamind.se.';
  } catch (error) {
    console.error('Withdrawal submission failed:', error);
    showWithdrawalError();
  } finally {
    captchaToken = '';
    submitting = false;
    submissionFeedback = true;
    window.turnstile.reset(widgetId);
  }
});

if (siteKey && !['1x00000000000000000000AA', '2x00000000000000000000AB', '1x00000000000000000000BB', '2x00000000000000000000BB', '3x00000000000000000000FF'].includes(siteKey)) {
  const script = document.createElement('script');
  script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.onload = () => {
    withdrawalStatus.textContent = 'Slutför verifieringen för att skicka formuläret.';
    widgetId = window.turnstile.render('#withdrawal-captcha', {
      sitekey: siteKey,
      action: 'withdrawal',
      language: 'sv',
      callback: token => {
        captchaToken = token;
        if (!submitting) withdrawalButton.disabled = false;
        if (!submissionFeedback) withdrawalStatus.textContent = 'Verifieringen är klar. Du kan skicka din begäran.';
      },
      'expired-callback': () => {
        captchaToken = '';
        withdrawalButton.disabled = true;
        withdrawalStatus.textContent = 'Verifieringen har gått ut. Försök igen eller kontakta oss via e-post.';
      },
      'error-callback': () => {
        captchaToken = '';
        withdrawalButton.disabled = true;
        withdrawalStatus.textContent = 'Verifieringen är inte tillgänglig. Kontakta oss via e-post.';
      },
    });
  };
  script.onerror = () => {
    withdrawalStatus.textContent = 'Verifieringen är inte tillgänglig. Kontakta oss via e-post.';
  };
  document.head.append(script);
}
