import AnnouncementBar from '@/components/AnnouncementBar';
import SessionBackground from '@/components/SessionBackground';
import UserMenu from '@/components/UserMenu';
import Nav from './Nav';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen w-full max-w-full flex flex-col relative overflow-x-clip">
      <SessionBackground />
      <div className="sticky top-0 z-50">
        <UserMenu />
        <AnnouncementBar />
        <header className="w-full min-w-0">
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
