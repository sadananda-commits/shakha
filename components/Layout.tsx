import Link from 'next/link';
import AnnouncementBar from '@/components/AnnouncementBar';
import SessionBackground from '@/components/SessionBackground';
import UserMenu from '@/components/UserMenu';
import Nav from './Nav';

const FOOTER_LINKS = [
  { href: '/find-shakha', label: 'Find a Shakha' },
  { href: '/gallery', label: 'Photo Gallery' },
  { href: '/useful-links', label: 'Useful Links' },
  { href: '/my-shakha', label: 'My Shakha' },
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen w-full max-w-full flex-col overflow-x-clip">
      <SessionBackground />
      <div className="sticky top-0 z-50 shadow-soft">
        <UserMenu />
        <AnnouncementBar />
        <header className="w-full min-w-0">
          <Nav />
        </header>
      </div>
      <main className="relative z-10 w-full flex-1">{children}</main>
      <footer className="relative z-10 mt-16 bg-ink text-paper">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-display text-lg font-bold">HSS Denmark</p>
            <p className="text-sm text-paper/70">Hindu Swayamsevak Sangh — Denmark</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {FOOTER_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="text-paper/80 transition-colors hover:text-marigold">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
