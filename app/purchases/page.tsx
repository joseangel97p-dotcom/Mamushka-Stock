
import { Shell } from '@/components/shell';
import { createClient } from '@/lib/supabase/server';
import { PurchaseList } from '@/components/purchase-list';

export default async function Purchases() {
  const sb = await createClient();

  const { data, error } = await sb
    .from('purchases')
    .select(`
      id,
      invoice_date,
      document_number,
      freight,
      total_cost,
      created_at,
      document_path,
      suppliers(name),
      purchase_items(
        quantity,
        unit_cost,
        final_unit_cost,
        sale_price_with_tax
      )
    `)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error al consultar compras:', error);
  }

  return (
    <Shell>
      <div className="topbar">
        <div>
          <div className="eyebrow">TRAZABILIDAD</div>
          <h1 className="page-title">Compras e historial</h1>
          <div className="subtitle">
            Controlá tus inversiones, costos de mercadería,
            transporte y rentabilidad estimada.
          </div>
        </div>
      </div>

      <PurchaseList purchases={data || []} />
    </Shell>
  );
}
