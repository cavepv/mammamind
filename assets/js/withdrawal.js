const withdrawalForm = document.getElementById('withdrawal-form');
const withdrawalButton = document.getElementById('withdrawal-submit');
const withdrawalStatus = document.getElementById('withdrawal-status');
const siteKey = withdrawalForm.dataset.sitekey;
const isEnglish = document.documentElement.lang === 'en';
const copy = isEnglish ? {
  uncertain: 'We could not confirm that your request was sent. It may already have been sent; contact info@mammamind.se if you are unsure.',
  verified: 'Verification complete. You can submit your request.',
  sending: 'Sending your request…',
  rateLimited: 'We cannot accept any more attempts right now. Please wait a while or contact us by email.',
  submitted: 'Your request has been sent to our email service. If you do not receive a reply, contact info@mammamind.se.',
  verify: 'Complete the verification to submit the form.',
  expired: 'Verification expired. Please try again or contact us by email.',
  unavailable: 'Verification is unavailable. Please contact us by email.',
} : {
  uncertain: 'Det gick inte att bekräfta att din begäran skickades. Den kan redan ha skickats; kontakta info@mammamind.se om du är osäker.',
  verified: 'Verifieringen är klar. Du kan skicka din begäran.',
  sending: 'Skickar din begäran…',
  rateLimited: 'Vi kan inte ta emot fler försök just nu. Vänta en stund eller kontakta oss via e-post.',
  submitted: 'Din begäran har skickats till vår e-posttjänst. Om du inte får svar, kontakta info@mammamind.se.',
  verify: 'Slutför verifieringen för att skicka formuläret.',
  expired: 'Verifieringen har gått ut. Försök igen eller kontakta oss via e-post.',
  unavailable: 'Verifieringen är inte tillgänglig. Kontakta oss via e-post.',
};
let captchaToken = '';
let widgetId;
let submitting = false;
let submissionFeedback = false;

function showWithdrawalError() {
  withdrawalButton.disabled = true;
  withdrawalStatus.textContent = copy.uncertain;
}

withdrawalForm.addEventListener('input', () => {
  if (!submissionFeedback) return;
  submissionFeedback = false;
  if (captchaToken) withdrawalStatus.textContent = copy.verified;
});

withdrawalForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (!captchaToken || submitting) return;
  submitting = true;
  withdrawalButton.disabled = true;
  withdrawalStatus.textContent = copy.sending;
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
      withdrawalStatus.textContent = copy.rateLimited;
      return;
    }
    if (!response.ok || (await response.json()).accepted !== true) throw new Error('Submission was not accepted');
    withdrawalForm.reset();
    withdrawalStatus.textContent = copy.submitted;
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
    withdrawalStatus.textContent = copy.verify;
    widgetId = window.turnstile.render('#withdrawal-captcha', {
      sitekey: siteKey,
      action: 'withdrawal',
      language: isEnglish ? 'en' : 'sv',
      callback: token => {
        captchaToken = token;
        if (!submitting) withdrawalButton.disabled = false;
        if (!submissionFeedback) withdrawalStatus.textContent = copy.verified;
      },
      'expired-callback': () => {
        captchaToken = '';
        withdrawalButton.disabled = true;
        withdrawalStatus.textContent = copy.expired;
      },
      'error-callback': () => {
        captchaToken = '';
        withdrawalButton.disabled = true;
        withdrawalStatus.textContent = copy.unavailable;
      },
    });
  };
  script.onerror = () => {
    withdrawalStatus.textContent = copy.unavailable;
  };
  document.head.append(script);
}
