'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { OtpInput } from '@/components/ui/OtpInput';
import { queueImport } from '@/lib/background-import';
import { formatPhoneInput, normalizePhone } from '@/lib/phone';
import { track } from '@/lib/analytics';
import { proofErrorText, proveHistory, tlsnSupported } from '@/lib/tlsn-browser';
import { forgetHeldLogin, holdLogin, keepForSync, startLogin, VelospotError, verifyOtp } from '@/lib/velospot-browser';

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong.');
  return data;
}

function loginError(e: unknown): never {
  const status = e instanceof VelospotError ? e.status : 0;
  // Only the status: never anything about the number.
  track('login-failed', { step: 'phone', reason: String(status) });
  if (status === 404 || status === 422)
    throw new Error('PubliBike does not know this number. You need a PubliBike account first.');
  if (status === 403)
    throw new Error('PubliBike says this account is inactive. Check it in the PubliBike app, then try again.');
  if (status === 400) throw new Error('PubliBike cannot send a code to this number. Check it and try again.');
  if (status === 429) throw new Error('Too many codes requested. Wait a few minutes and try again.');
  if (status === 0)
    throw new Error('Could not reach PubliBike. Check your connection, or switch off a blocker for this page, and try again.');
  throw new Error('PubliBike did not answer. Try again in a moment.');
}

const field =
  'w-full rounded-2xl bg-surface px-4 py-3 text-lg ring-1 ring-line placeholder:text-muted focus:ring-2 focus:ring-accent focus:outline-none';

export function LoginForm() {
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [loginToken, setLoginToken] = useState('');
  const [code, setCode] = useState('');
  // Daily sync, on by default.
  const [stage, setStage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const ids = { phone: useId(), code: useId(), hint: useId(), err: useId() };

  // WebOTP where the browser has it; autocomplete="one-time-code" covers the rest.
  useEffect(() => {
    if (step !== 'code' || !('OTPCredential' in window)) return;
    const ac = new AbortController();
    navigator.credentials
      .get({ otp: { transport: ['sms'] }, signal: ac.signal } as CredentialRequestOptions)
      .then((cred) => {
        const otp = cred as unknown as { code?: string } | null;
        if (otp?.code) {
          setCode(otp.code);
          requestAnimationFrame(() => formRef.current?.requestSubmit());
        }
      })
      .catch(() => {});
    return () => ac.abort();
  }, [step]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // The last digit and SMS autofill can both submit, possibly in the same frame.
    if (inFlight.current) return;
    inFlight.current = true;
    setErr(null);
    setBusy(true);
    try {
      if (step === 'phone') {
        const e164 = normalizePhone(phone);
        if (!e164) throw new Error('That does not look like a phone number. Swiss numbers work as 078 123 45 67.');
        if (!tlsnSupported()) throw new Error(proofErrorText('unsupported'));
        // A login left on the consent screen in this tab is replaced by this one.
        forgetHeldLogin();
        setLoginToken(await startLogin(e164).catch(loginError));
        setSentTo(formatPhoneInput(e164));
        track('login-code-sent');
        setStep('code');
      } else {
        // Straight from this browser to PubliBike: our server never sees the number or the code.
        // From the form, not state: an auto-submit can run before the last digit re-renders.
        const otp = String(new FormData(e.currentTarget as HTMLFormElement).get('otp') ?? code);
        const token = await verifyOtp(loginToken, Number(otp)).catch(() => {
          track('login-failed', { step: 'code' });
          throw new Error('That code did not work. Check the SMS and try again.');
        });
        // Prove the account and the newest rides to our server, with the token hidden.
        setStage('Proving your rides to us… (the login stays on this device)');
        const proof = await proveHistory(token, { pagesPerProof: 1, maxProofs: 1 });
        if (!proof.ok) {
          track('login-failed', { step: 'proof', reason: proof.error });
          throw new Error(proofErrorText(proof.error));
        }
        const r = await post('/api/auth/ticket', { ticket: proof.ticket });
        track('login-proved', { rider: r.known ? 'returning' : 'new' });
        if (r.known) {
          // A returning rider: catch up on everything since the last import.
          // More than one page new: the rest comes in the background on their profile.
          if (proof.more) queueImport({ token, startOffset: proof.nextOffset });
          else keepForSync(token);
        } else {
          // Someone new: nothing is stored until they agree on the consent screen.
          holdLogin({ token, ticket: proof.ticket });
        }
        router.push(r.next);
        router.refresh();
        return;
      }
    } catch (e) {
      setErr((e as Error).message);
      if (step === 'code') setCode(''); // empty boxes, ready for another try
    }
    inFlight.current = false;
    setBusy(false);
    setStage(null);
  }

  return (
    <form
      ref={formRef}
      onSubmit={onSubmit}
      method="post"
      className="mt-8 space-y-4"
      aria-describedby={err ? ids.err : undefined}
    >
      {step === 'phone' ? (
        <div className="space-y-2">
          <label htmlFor={ids.phone} className="font-bold">
            Phone number
          </label>
          <input
            id={ids.phone}
            type="tel"
            name="phone"
            autoComplete="tel"
            inputMode="tel"
            required
            placeholder="078 123 45 67"
            value={phone}
            onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
            className={field}
            autoFocus
          />
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor={ids.code} className="font-bold">
            Code from the SMS
          </label>
          <p id={ids.hint} className="text-sm text-muted">
            PubliBike sent a code to {sentTo}.{' '}
            <button
              type="button"
              className="font-bold text-accent underline"
              onClick={() => (setStep('phone'), setCode(''))}
            >
              Wrong number?
            </button>
          </p>
          <OtpInput
            id={ids.code}
            value={code}
            onChange={setCode}
            // All six digits in: log in straight away, as WebOTP does below.
            onComplete={() => requestAnimationFrame(() => formRef.current?.requestSubmit())}
            aria-describedby={ids.hint}
            autoFocus
          />
        </div>
      )}
      {err ? (
        <p id={ids.err} role="alert" className="rounded-xl bg-danger-soft px-4 py-2 text-danger-ink">
          {err}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" disabled={busy}>
        {busy ? (step === 'phone' ? 'Texting you…' : 'Checking…') : step === 'phone' ? 'Send me a code' : 'Log in'}
      </Button>
      {stage ? (
        <p role="status" className="text-center text-sm text-muted">
          {stage}
        </p>
      ) : null}
    </form>
  );
}
