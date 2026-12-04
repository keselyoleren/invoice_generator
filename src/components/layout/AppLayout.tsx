import { Outlet, useMatch } from 'react-router-dom';
import Sidebar from './Sidebar';
import { BottomNav, MobileTopBar } from './MobileNav';
import { ROUTES } from '../../config/navigation';

/**
 * Frame of every signed-in page: sidebar on desktop, top bar and bottom
 * navigation on smaller screens. The invoice editor hides the bottom
 * navigation, since it has its own action bar there.
 *
 * `--app-bottom` is the height the bottom navigation takes, for bars that
 * stick to the bottom of a page (e.g. the settings save bar).
 */
const AppLayout = () => {
  const creating = useMatch(ROUTES.newInvoice);
  const editing = useMatch('/invoices/:id/edit');
  const showBottomNav = !creating && !editing;

  return (
    <div
      className={
        showBottomNav ? 'min-h-screen bg-neutral-50 [--app-bottom:4rem] lg:[--app-bottom:0px]' : 'min-h-screen bg-neutral-50 [--app-bottom:0px]'
      }
    >
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-primary-800 shadow focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Langsung ke konten
      </a>
      <Sidebar />
      <MobileTopBar />
      <main id="main" tabIndex={-1} className={`outline-none lg:pl-64 ${showBottomNav ? 'pb-20 lg:pb-0' : ''}`}>
        <Outlet />
      </main>
      {showBottomNav && <BottomNav />}
    </div>
  );
};

export default AppLayout;
