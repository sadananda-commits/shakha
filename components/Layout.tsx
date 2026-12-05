import AnnouncementBar from '@/components/AnnouncementBar';
import SessionBackground from '@/components/SessionBackground';
import UserMenu from '@/components/UserMenu';
import Nav from './Nav';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col relative">
      <SessionBackground />
      <div className="sticky top-0 z-50">
        <UserMenu />
        <AnnouncementBar />
        <header className="flex justify-between items-center">
          <Nav />
        </header>
      </div>
      <main className="flex-1 relative z-10">{children}</main>
      <footer className="relative z-10 border-t border-ink/10 py-8 mt-16">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-sm text-ink-muted">
          Hindu Swayamsevak Sangh — Denmark
        </div>
      </footer>
    </div>
  );
}
