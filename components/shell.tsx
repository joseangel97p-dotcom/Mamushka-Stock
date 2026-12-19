'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Package,
  Upload,
  History,
  LogOut,
  ScanLine,
  Settings,
  MoreHorizontal,
  X,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/browser';

const mainNav = [
  ['Productos', '/products', Package],
  ['Escanear', '/scan', ScanLine],
  ['Compras', '/purchases', History],
] as const;

const extraNav = [
  ['Ingresar mercadería', '/import', Upload],
  ['Configuración', '/settings', Settings],
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);

  const active = (href: string) =>
    path === href || path.startsWith(href + '/');

  async function logout() {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <div className="shell">

      <aside className="sidebar">
        <div className="brand">MAMUSHKA</div>
        <div className="brand-sub">GESTIÓN COMERCIAL</div>

        <div className="nav-label">MENÚ PRINCIPAL</div>

        {[...mainNav, ...extraNav].map(([label, href, Icon]) => (
          <Link
            key={href}
            href={href}
            className={`nav-link ${active(href) ? 'active' : ''}`}
          >
            <Icon size={19} />
            <span>{label}</span>
          </Link>
        ))}

        <div className="side-bottom">
          <button className="nav-link" onClick={logout}>
            <LogOut size={18} />
            <span>Cerrar sesión</span>
          </button>
          <div>MAMUSHKA · Sistema privado</div>
        </div>
      </aside>

      <main className="main">
        {children}
      </main>

      <nav className="mobile-nav">
        {mainNav.map(([label, href, Icon]) => (
          <Link
            key={href}
            href={href}
            className={`mobile-nav-link ${
              active(href) ? 'active' : ''
            }`}
            onClick={() => setMoreOpen(false)}
          >
            <Icon size={21} strokeWidth={active(href) ? 2.5 : 1.8} />
            <span>{label}</span>
          </Link>
        ))}

        <button
          className={`mobile-nav-link ${
            moreOpen ? 'active' : ''
          }`}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          {moreOpen ? <X size={21} /> : <MoreHorizontal size={21} />}
          <span>Más</span>
        </button>
      </nav>

      {moreOpen && (
        <>
          <button
            className="mobile-menu-backdrop"
            aria-label="Cerrar menú"
            onClick={() => setMoreOpen(false)}
          />

          <div className="mobile-more-menu">
            {extraNav.map(([label, href, Icon]) => (
              <Link
                key={href}
                href={href}
                className={`mobile-more-link ${
                  active(href) ? 'active' : ''
                }`}
                onClick={() => setMoreOpen(false)}
              >
                <Icon size={19} />
                {label}
              </Link>
            ))}

            <button
              className="mobile-more-link"
              onClick={logout}
            >
              <LogOut size={19} />
              Cerrar sesión
            </button>
          </div>
        </>
      )}

    </div>
  );
}
