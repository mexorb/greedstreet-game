// Game Shell Layout
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { Home, PlusCircle, Gamepad2, Settings } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { Button } from '@monopoly/ui-components';
import clsx from 'clsx';

export function Layout({ children }: { children?: React.ReactNode }) {
  const location = useLocation();
  const { currentGameId } = useGameStore();
  const isInGameRoute = location.pathname.startsWith('/game/');

  // During active gameplay, let Game.tsx own the full viewport without extra chrome
  if (isInGameRoute) {
    return (
      <div className="min-h-screen bg-[#071510] text-white">
        {children ?? <Outlet />}
      </div>
    );
  }

  const navItems = [
    { name: 'Home', href: '/', icon: Home },
    { name: 'New Game', href: '/play', icon: PlusCircle },
    ...(currentGameId
      ? [{ name: 'Resume Game', href: `/game/${currentGameId}`, icon: Gamepad2 }]
      : []),
    { name: 'Settings', href: '/settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#123524_0%,_#081710_55%,_#040c08_100%)] text-white flex flex-col">
      {/* Sleek Game Top Bar */}
      <header className="sticky top-0 z-40 border-b border-emerald-800/40 bg-[#07160f]/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <NavLink to="/" className="flex items-center gap-3 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-red-500 via-red-600 to-red-800 border-2 border-amber-300/80 shadow-lg shadow-red-900/40 flex items-center justify-center transform group-hover:scale-105 transition-transform">
              <span className="font-serif font-black text-white text-xl tracking-tight">M</span>
            </div>
            <div>
              <span className="font-serif text-xl font-black tracking-wider text-white block leading-none">
                MONOPOLY
              </span>
              <span className="text-[10px] uppercase tracking-[0.22em] text-amber-300/80 font-semibold">
                Tabletop Edition
              </span>
            </div>
          </NavLink>

          <nav className="hidden md:flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-800/40 rounded-full p-1">
            {navItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2 px-4 py-1.5 rounded-full text-sm font-medium transition-all',
                    isActive
                      ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-md'
                      : 'text-emerald-100/75 hover:text-white hover:bg-emerald-900/40'
                  )
                }
              >
                <item.icon className="w-4 h-4" />
                {item.name}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Button variant="primary" size="sm" asChild>
              <NavLink to="/play">Play Now</NavLink>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">{children ?? <Outlet />}</main>
    </div>
  );
}
