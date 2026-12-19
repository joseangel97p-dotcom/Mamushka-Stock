
'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/browser';

const money = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 2,
  }).format(n || 0);

function purchaseDate(p: any) {
  return p.invoice_date || p.created_at?.slice(0, 10) || '';
}

function formatDate(date: string) {
  if (!date) return 'Sin fecha';

  return new Date(`${date}T12:00:00`).toLocaleDateString('es-AR');
}

function purchaseStats(p: any) {
  const items = p.purchase_items || [];

  const quantity = items.reduce(
    (sum: number, item: any) => sum + Number(item.quantity || 0),
    0
  );

  const merchandise = items.reduce(
    (sum: number, item: any) =>
      sum + Number(item.unit_cost || 0) * Number(item.quantity || 0),
    0
  );

  return {
    quantity,
    merchandise,
    freight: Number(p.freight || 0),
    total: Number(p.total_cost || 0),
    freightPercent:
      Number(p.total_cost || 0) > 0
        ? (Number(p.freight || 0) / Number(p.total_cost)) * 100
        : 0,
  };
}

export function PurchaseList({ purchases }: { purchases: any[] }) {
  const router = useRouter();

  const [confirming, setConfirming] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [selectedMonth, setSelectedMonth] = useState('all');
  const [selectedYear, setSelectedYear] = useState('all');

  const years = useMemo(() => {
    return Array.from(
      new Set(
        purchases
          .map(p => purchaseDate(p).slice(0, 4))
          .filter(Boolean)
      )
    ).sort((a, b) => b.localeCompare(a));
  }, [purchases]);

  const months = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  const filtered = useMemo(() => {
    return purchases.filter(p => {
      const date = purchaseDate(p);

      const yearMatch =
        selectedYear === 'all' || date.slice(0, 4) === selectedYear;

      const monthMatch =
        selectedMonth === 'all' || date.slice(5, 7) === selectedMonth;

      return yearMatch && monthMatch;
    });
  }, [purchases, selectedMonth, selectedYear]);

  const summary = useMemo(() => {
    return filtered.reduce(
      (result, p) => {
        const s = purchaseStats(p);

        result.quantity += s.quantity;
        result.merchandise += s.merchandise;
        result.freight += s.freight;
        result.total += s.total;

        return result;
      },
      {
        quantity: 0,
        merchandise: 0,
        freight: 0,
        total: 0,
      }
    );
  }, [filtered]);

  async function remove(id: string) {
    setBusy(id);
    setMsg(null);

    try {
      const sb = createClient();

      const { data, error } = await sb.rpc('delete_purchase_atomic', {
        p_purchase_id: id,
      });

      if (error) throw error;

      let note = '';

      if (data?.documentPath) {
        const { error: storageError } = await sb.storage
          .from('purchase-documents')
          .remove([data.documentPath]);

        if (storageError) {
          note =
            ' El archivo original no se pudo borrar del almacenamiento, pero no afecta a nada.';
        }
      }

      setMsg({
        ok: true,
        text: `Importación eliminada: se revirtió el stock de ${data?.lines ?? 0} variante(s) y se quitaron ${data?.productsDeleted ?? 0} producto(s) que solo existían por esta compra.${note} Ya podés volver a cargar la factura.`,
      });

      setConfirming(null);
      router.refresh();
    } catch (e: any) {
      setMsg({
        ok: false,
        text: e?.message || 'No se pudo eliminar la importación.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {msg && (
        <div
          className={`alert ${msg.ok ? 'success' : ''}`}
          style={{ marginBottom: 14 }}
        >
          {msg.text}
        </div>
      )}

      {/* FILTROS */}
      <div className="purchase-filters">
        <div>
          <label>Mes</label>
          <select
            className="field"
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
          >
            <option value="all">Todos los meses</option>
            {months.map((month, index) => (
              <option key={month} value={String(index + 1).padStart(2, '0')}>
                {month}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label>Año</label>
          <select
            className="field"
            value={selectedYear}
            onChange={e => setSelectedYear(e.target.value)}
          >
            <option value="all">Todos los años</option>
            {years.map(year => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* RESUMEN */}
      <section className="purchase-summary">
        <div className="purchase-summary-item">
          <span>Compras</span>
          <strong>{filtered.length}</strong>
        </div>

        <div className="purchase-summary-item">
          <span>Unidades</span>
          <strong>{summary.quantity}</strong>
        </div>

        <div className="purchase-summary-item">
          <span>Mercadería</span>
          <strong>{money(summary.merchandise)}</strong>
        </div>

        <div className="purchase-summary-item">
          <span>Transporte</span>
          <strong>{money(summary.freight)}</strong>
        </div>

        <div className="purchase-summary-item">
          <span>Inversión total</span>
          <strong>{money(summary.total)}</strong>
        </div>
      </section>

      {/* HISTORIAL */}
      <div className="purchase-history">
        {filtered.map(p => {
          const stats = purchaseStats(p);

          return (
            <article className="purchase-card" key={p.id}>
              <div className="purchase-card-header">
                <div>
                  <h3>{p.suppliers?.name || 'Proveedor sin nombre'}</h3>

                  <span className="purchase-date">
                    {formatDate(purchaseDate(p))}
                  </span>

                  {p.document_number && (
                    <span className="purchase-invoice">
                      Factura: {p.document_number}
                    </span>
                  )}
                </div>

                <span className="purchase-units">
                  {stats.quantity} unidades
                </span>
              </div>

              <div className="purchase-card-details">
                <div>
                  <span>Mercadería</span>
                  <strong>{money(stats.merchandise)}</strong>
                </div>

                <div>
                  <span>Transporte</span>
                  <strong>{money(stats.freight)}</strong>
                </div>
              </div>

              <div className="purchase-card-total">
                <span>Inversión total</span>
                <strong>{money(stats.total)}</strong>
              </div>

              <div className="purchase-card-details">
                <div>
                  <span>Transporte / inversión</span>
                  <strong>{stats.freightPercent.toFixed(2)}%</strong>
                </div>
              </div>

              <div className="purchase-card-actions">
                {confirming === p.id ? (
                  <button
                    className="btn btn-delete-purchase"
                    disabled={busy === p.id}
                    onClick={() => setConfirming(null)}
                  >
                    Cancelar
                  </button>
                ) : (
                  <button
                    className="btn btn-delete-purchase"
                    disabled={!!busy}
                    onClick={() => {
                      setConfirming(p.id);
                      setMsg(null);
                    }}
                  >
                    Eliminar importación
                  </button>
                )}
              </div>

              {confirming === p.id && (
                <div className="alert purchase-confirm">
                  <strong>¿Eliminar esta importación completa?</strong>

                  <p>
                    Se descuenta del stock lo que ingresó esta factura,
                    se borran los productos que solo existían por ella,
                    se restauran los precios de la compra anterior (si la
                    había) y se libera el archivo para poder subirlo de nuevo.
                    No se puede deshacer.
                  </p>

                  <button
                    className="btn btn-pink"
                    disabled={busy === p.id}
                    onClick={() => remove(p.id)}
                  >
                    {busy === p.id
                      ? 'Eliminando…'
                      : 'Sí, eliminar importación'}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {!filtered.length && (
        <div className="empty">
          No hay compras para el período seleccionado.
        </div>
      )}
    </>
  );
}
