import { useState } from 'react';
import { callHssApi, HssApiError } from '@/lib/hssApi';

const errText = (e: unknown) => (e instanceof HssApiError ? e.message : 'Something went wrong. Please try again.');

/** Same rule the server applies: 8+ characters with a letter and a number. Returns a message, or '' when fine. */
export function passwordProblem(pw: string): string {
  if (pw.length < 8) return 'Use at least 8 characters.';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Use at least one letter and one number.';
  return '';
}

function PasswordInput({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-ink">{label}</span>
      <span className="relative block">
        <input type={show ? 'text' : 'password'} required autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} className="input pr-16" />
        <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-ink-light" aria-label={show ? 'Hide password' : 'Show password'}>
          {show ? 'Hide' : 'Show'}
        </button>
      </span>
    </label>
  );
}

/** "Forgot password": asks for an email and sends a one-hour reset link. */
export function ForgotPasswordForm({ onBack, initialEmail = '' }: { onBack: () => void; initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const r = await callHssApi<{ message: string }>('requestPasswordReset', { email });
      setDone(r.message);
    } catch (err) { setError(errText(err)); }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h1 className="font-display text-2xl font-semibold text-ink">Forgot your password?</h1>
      {done ? (
        <p role="status" className="rounded-card bg-sage/10 p-3 text-sm text-ink">{done} Check your inbox and spam folder.</p>
      ) : (
        <>
          <p className="text-sm text-ink-muted">Enter the email address of your account. We will email you a link to choose a new password.</p>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">Email</span>
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
          </label>
          {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
          <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Sending…' : 'Email me a reset link'}</button>
        </>
      )}
      <button type="button" onClick={onBack} className="text-sm text-ink-light underline underline-offset-2">Back to sign in</button>
    </form>
  );
}

/**
 * Choose a new password while signed in (uses the current password as proof).
 * With `currentPassword` given (first sign-in, or a password set by an admin) the field is not asked again.
 */
export function ChangePasswordForm({
  email, currentPassword, forced = false, onDone, onCancel,
}: {
  email: string; currentPassword?: string; forced?: boolean; onDone: (newPassword: string) => void; onCancel?: () => void;
}) {
  const [current, setCurrent] = useState(currentPassword ?? '');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(next);
    if (problem) return setError(problem);
    if (next !== again) return setError('The two new passwords do not match.');
    setBusy(true); setError('');
    try {
      await callHssApi('changePassword', { email, currentPassword: current, newPassword: next });
      onDone(next);
    } catch (err) { setError(errText(err)); setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <h2 className="font-display text-xl font-semibold text-ink">{forced ? 'Choose a new password' : 'Change password'}</h2>
      {forced && <p className="rounded-card bg-marigold-light p-3 text-sm text-ink">For your security you must choose a new password before you continue.</p>}
      {currentPassword === undefined && <PasswordInput label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />}
      <PasswordInput label="New password" value={next} onChange={setNext} autoComplete="new-password" />
      <PasswordInput label="Repeat new password" value={again} onChange={setAgain} autoComplete="new-password" />
      <p className="-mt-2 text-xs text-ink-muted">At least 8 characters, with a letter and a number.</p>
      {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
      <div className="flex items-center gap-4">
        <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save new password'}</button>
        {onCancel && <button type="button" onClick={onCancel} className="text-sm text-ink-light underline underline-offset-2">Cancel</button>}
      </div>
    </form>
  );
}
