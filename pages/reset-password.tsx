import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import { callHssApi, HssApiError } from '@/lib/hssApi';
import { passwordProblem } from '@/components/PasswordForms';

/** Opened from the link in the password reset email: /reset-password?token=... */
export default function ResetPasswordPage() {
  const router = useRouter();
  const token = typeof router.query.token === 'string' ? router.query.token : '';
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(next);
    if (problem) return setError(problem);
    if (next !== again) return setError('The two passwords do not match.');
    setBusy(true); setError('');
    try {
      await callHssApi('resetPassword', { token, newPassword: next });
      setDone(true);
    } catch (err) {
      setError(err instanceof HssApiError ? err.message : 'Something went wrong. Please try again.');
      setBusy(false);
    }
  }

  return (
    <Layout>
      <section className="mx-auto w-full max-w-md px-4 py-12 sm:px-6 sm:py-16">
        {done ? (
          <div className="space-y-4">
            <h1 className="font-display text-2xl font-semibold text-ink">Password changed</h1>
            <p className="text-ink-light">You can now sign in with your new password.</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/my-shakha" className="btn-primary">Sign in to My Shakha</Link>
              <Link href="/admin" className="btn-secondary">Admin sign in</Link>
            </div>
          </div>
        ) : !router.isReady ? (
          <p className="text-ink-muted">Loading…</p>
        ) : !token ? (
          <div className="space-y-3">
            <h1 className="font-display text-2xl font-semibold text-ink">Link not valid</h1>
            <p className="text-ink-light">This reset link is incomplete. Use “Forgot password?” on the sign-in page to get a new one.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <h1 className="font-display text-2xl font-semibold text-ink">Choose a new password</h1>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">New password</span>
              <input type="password" required autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} className="input" />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">Repeat new password</span>
              <input type="password" required autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} className="input" />
            </label>
            <p className="-mt-2 text-xs text-ink-muted">At least 8 characters, with a letter and a number.</p>
            {error && <p role="alert" className="text-sm text-vermilion">{error}</p>}
            <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save new password'}</button>
          </form>
        )}
      </section>
    </Layout>
  );
}
