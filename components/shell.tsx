'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Package, Upload, History, LogOut, ScanLine } from 'lucide-react';
import { createClient } from '@/lib/supabase/browser';

const nav = [
  ['Productos', 'Productos', '/products', Package],
  ['Escanear', 'Escanear', '/scan', ScanLine],
  ['Compras', 'Compras', '/purchases', History],
  ['Ingresar mercadería', 'Ingresar', '/import', Upload],
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();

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

        {nav.map(([label, , href, Icon]) => (
          <Link key={href} href={href} className={`nav-link ${active(href) ? 'active' : ''}`}>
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
        <button className="mobile-logout" onClick={logout}>
          <LogOut size={15} />
          Cerrar sesión
        </button>
        {children}
      </main>

      <nav className="mobile-nav">
        {nav.map(([, short, href, Icon]) => (
          <Link key={href} href={href} className={`mobile-nav-link ${active(href) ? 'active' : ''}`}>
            <Icon size={21} strokeWidth={active(href) ? 2.5 : 1.8} />
            <span>{short}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}