import React from 'react';
import { Outlet } from 'react-router-dom';
import BrandLogo from './BrandLogo';
import { BRAND } from '../config/brand';

const Layout: React.FC = () => {
  return (
    <div className="min-h-screen bg-neutral-50">
      <nav className="bg-white shadow-sm">
        <div className="container mx-auto px-4 py-3">
          <div className="flex items-center">
            <div className="flex items-center">
              <BrandLogo className="text-xl" />
            </div>
          </div>
        </div>
      </nav>
      <main className="pb-12">
        <Outlet />
      </main>
      <footer className="bg-white py-4 border-t">
        <div className="container mx-auto px-4">
          <p className="text-center text-neutral-600 text-sm">
            &copy; {new Date().getFullYear()} {BRAND.name}
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Layout;