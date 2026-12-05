import { useEffect, useState } from 'react';

const USER_KEY = 'hss_user_id';
const ADMIN_KEY = 'hss_admin_email';

// Tune the look here. Higher OPACITY = stronger picture; BLUR keeps it a soft backdrop
// so it never competes with the text on the page.
const OPACITY = 0.13;
const BLUR_PX = 3;

/**
 * Faded full-page background picture, shown ONLY while someone is signed in
 * (participant, coordinator or admin: same session check as UserMenu).
 * Signed-out visitors never see it. It sits behind all page content and
 * ignores clicks.
 */
export default function SessionBackground() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    function sync() {
      setSignedIn(!!(localStorage.getItem(USER_KEY) || localStorage.getItem(ADMIN_KEY)));
    }
    sync();
    window.addEventListener('hss-session-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('hss-session-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  if (!signedIn) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: "url('/images/hss-background.webp')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          opacity: OPACITY,
          filter: `blur(${BLUR_PX}px)`,
          transform: 'scale(1.04)', // hides the soft edges the blur creates
        }}
      />
    </div>
  );
}
