
'use client';

import { useMemo, useState } from 'react';

const surcharge=(vs:any[])=>{
  const r=Array.from(new Set(vs.filter(v=>v.card_surcharge!=null).map(v=>Math.round(Number(v.card_surcharge)*1000)/10)));
  return r.length?` (+${r.join('% / +')}%)`:'';
};

const money = (n: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(n || 0);

const range = (values: number[]) => {
  const v = values.filter(n => Number(n) > 0);

  if (!v.length) return '—';

  const a = Math.min(...v);
  const b = Math.max(...v);

  return a === b ? money(a) : `${money(a)} – ${money(b)}`;
};

const unique = (values: any[]) =>
  Array.from(new Set(values.filter(Boolean))).sort();

export function ProductManager({
  initialProducts,
}: {
  initialProducts: any[];
}) {
  const items = initialProducts;

  const [q, setQ] = useState('');

  const [filters, setFilters] = useState({
    supplier: '',
    category: '',
    color: '',
  });

  const options = {
    suppliers: unique(items.map(p => p.suppliers?.name)),
    categories: unique(items.map(p => p.category)),
    colors: unique(
      items.flatMap((p: any) =>
        (p.product_variants || []).map((v: any) => v.color)
      )
    ),
  };

  const filtered = useMemo(
    () =>
      items.filter(
        p =>
          [
            p.name,
            p.internal_code,
            p.supplier_code,
            p.suppliers?.name,
            p.category,
          ]
            .join(' ')
            .toLowerCase()
            .includes(q.toLowerCase()) &&
          (!filters.supplier ||
            p.suppliers?.name === filters.supplier) &&
          (!filters.category ||
            p.category === filters.category) &&
          (!filters.color ||
            (p.product_variants || []).some(
              (v: any) => v.color === filters.color
            ))
      ),
    [items, q, filters]
  );

  return (
    <>
      <div className="toolbar">
        <input
          className="field search"
          placeholder="Buscar productos por nombre..."
          value={q}
          onChange={e => setQ(e.target.value)}
        />
      </div>

      <div className="toolbar product-filters">
        <select
          className="field"
          value={filters.supplier}
          onChange={e =>
            setFilters({ ...filters, supplier: e.target.value })
          }
        >
          <option value="">Todos los proveedores</option>
          {options.suppliers.map(x => (
            <option key={x}>{x}</option>
          ))}
        </select>

        <select
          className="field"
          value={filters.category}
          onChange={e =>
            setFilters({ ...filters, category: e.target.value })
          }
        >
          <option value="">Todas las categorías</option>
          {options.categories.map(x => (
            <option key={x}>{x}</option>
          ))}
        </select>

        <select
          className="field"
          value={filters.color}
          onChange={e =>
            setFilters({ ...filters, color: e.target.value })
          }
        >
          <option value="">Todos los colores</option>
          {options.colors.map(x => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>

      {/* VISTA ESCRITORIO */}
      <div className="table-wrap products-desktop">
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Variantes</th>
              <th>Precio venta</th>
              <th>Precio tarjeta</th>
            </tr>
          </thead>

          <tbody>
            {filtered.map(p => {
              const vs = p.product_variants || [];

              return (
                <tr key={p.id}>
                  <td>
                    <strong>{p.name}</strong>
                    <div className="muted" style={{ fontSize: 10 }}>
                      {p.suppliers?.name || 'Sin proveedor'}
                    </div>
                  </td>

                  <td>
                    <span className="tag">
                      {p.category || '—'}
                    </span>
                  </td>

                  <td>
                    {vs.length}
                    <div className="muted" style={{ fontSize: 10 }}>
                      {vs
                        .map(
                          (v: any) =>
                            `${v.color || 'S/C'} · ${v.size || 'S/T'}`
                        )
                        .join(' | ')}
                    </div>
                  </td>

                  <td>
                    <strong>
                      {range(
                        vs.map((v: any) =>
                          Number(v.sale_price_with_tax)
                        )
                      )}
                    </strong>
                  </td>

                  <td>
                    <strong>
                      {range(
                        vs.map((v: any) => Number(v.card_price))
                      )}
                    </strong>
                    <div className="muted" style={{ fontSize: 10 }}>{surcharge(vs)}</div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* VISTA CELULAR */}
      <div className="product-cards">
        {filtered.map(p => {
          const vs = p.product_variants || [];

          return (
            <article className="product-card" key={p.id}>
              <div className="product-card-header">
                <div className="product-card-info">
                  <h3>{p.name}</h3>
                  <span>
                    {p.suppliers?.name || 'Sin proveedor'}
                  </span>
                </div>

                {p.category && (
                  <span className="tag">
                    {p.category}
                  </span>
                )}
              </div>

              {vs.length > 0 && (
                <div className="product-variants">
                  {vs.length} variantes
                  {': '}
                  {vs
                    .map(
                      (v: any) =>
                        `${v.color || 'S/C'} · ${v.size || 'S/T'}`
                    )
                    .join(' / ')}
                </div>
              )}

              <div className="product-prices">
                <div>
                  <span>Precio venta</span>
                  <strong>
                    {range(
                      vs.map((v: any) =>
                        Number(v.sale_price_with_tax)
                      )
                    )}
                  </strong>
                </div>

                <div>
                  <span>Precio tarjeta{surcharge(vs)}</span>
                  <strong>
                    {range(
                      vs.map((v: any) => Number(v.card_price))
                    )}
                  </strong>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {!filtered.length && (
        <div className="empty">
          <strong>No hay productos para mostrar</strong>
          {q
            ? 'Probá con otra búsqueda.'
            : 'Subí una factura en "Ingresar mercadería" para cargar productos.'}
        </div>
      )}
    </>
  );
}
