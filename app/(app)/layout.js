import { Suspense } from 'react';
import Nav from '@/components/Nav';
import Say from '@/components/Say';
import Onboarding from '@/components/OnboardingGate';
import { getMe } from '@/lib/session';

// The layout doesn't wait for the database: the tab bar fills in as soon as the role is known.
// While a screen is on its way, lib/moving.js shows it (there is no loading.js on purpose: a
// skeleton would flash on every quick tab change).
async function NavWithRole() {
  const me = await getMe();
  return (
    <>
      <Nav isAdmin={me.isAdmin} canEdit={me.canEdit} />
      <Onboarding userId={me.user.id} name={me.profile.name} role={me.isAdmin ? 'admin' : me.canEdit ? 'editor' : 'worker'} />
    </>
  );
}

export default function AppLayout({ children }) {
  return (
    <>
      {/* No React view transition around the screens: on iPhone a tap that landed while one was
          starting froze the whole app for up to 4 s and left the bar and the screen out of step.
          Each screen fades in with its own CSS animation (.page) instead. */}
      {children}
      <Say />
      <Suspense fallback={<nav className="nav" aria-hidden="true" />}>
        <NavWithRole />
      </Suspense>
    </>
  );
}
