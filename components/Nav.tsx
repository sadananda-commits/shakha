import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';

// Baudhik/Khel Repository moved into the My Shakha, Coordinator, and Admin
// page menus — they no longer live in the top bar.
const LINKS = [
  { href: '/', label: 'HSS Home' },
  { href: '/find-shakha', label: 'Find a Shakha' },
  { href: '/my-shakha', label: 'My Shakha' },
  { href: '/gallery', label: 'Photo Gallery' },
  { href: '/useful-links', label: 'Useful Links' },
];

const ACTION_LINKS = [
  { href: '/coordinator', label: 'Coordinator' },
  { href: '/admin', label: 'Admin Login' },
];

export default function Nav() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // The phone menu closes by itself after a link is chosen.
  useEffect(() => {
    const close = () => setOpen(false);
    router.events.on('routeChangeStart', close);
    return () => router.events.off('routeChangeStart', close);
  }, [router.events]);

  const active = (href: string) => router.pathname === href;

  return (
    <div className="w-full min-w-0 border-b border-ink/10 bg-paper-raised/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6">
        <Link href="/" className="flex flex-shrink-0 items-center gap-2.5 font-display text-lg font-bold tracking-tight text-ink">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-marigold/20" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-5 w-5">
              <path d="M12 2C9.5 6 7 8.5 7 12.5a5 5 0 0 0 10 0C17 8.5 14.5 6 12 2Z" fill="#F28C28" />
              <path d="M12 9c-1.2 1.8-2.2 2.9-2.2 4.3a2.2 2.2 0 0 0 4.4 0C14.2 11.9 13.2 10.8 12 9Z" fill="#C2362B" />
            </svg>
          </span>
          HSS Denmark
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 text-sm font-medium md:flex">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active(link.href) ? 'page' : undefined}
              className={`rounded-full px-3 py-1.5 transition-colors ${
                active(link.href) ? 'bg-marigold/15 text-marigold-dark' : 'text-ink-light hover:bg-ink/5 hover:text-ink'
              }`}
            >
              {link.label}
            </Link>
          ))}

          <span className="mx-2 h-5 w-px bg-ink/10" aria-hidden="true" />

          {ACTION_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={`rounded-card border px-4 py-1.5 transition-colors ${
                active(link.href) ? 'border-marigold-dark text-marigold-dark' : 'border-ink/15 text-ink hover:border-marigold'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          className="flex h-11 w-11 items-center justify-center rounded-card border border-ink/15 text-ink md:hidden"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {open && (
        <nav id="mobile-menu" aria-label="Main" className="border-t border-ink/10 bg-paper-raised px-4 pb-4 pt-2 md:hidden">
          <ul className="flex flex-col">
            {[...LINKS, ...ACTION_LINKS].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active(link.href) ? 'page' : undefined}
                  className={`block rounded-card px-3 py-3 text-base font-medium ${
                    active(link.href) ? 'bg-marigold/15 text-marigold-dark' : 'text-ink hover:bg-ink/5'
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
