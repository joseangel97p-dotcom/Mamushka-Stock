import {Shell} from '@/components/shell';
import {createClient} from '@/lib/supabase/server';
import {PurchaseList} from '@/components/purchase-list';

export default async function Purchases(){
  const sb=await createClient();
  const {data}=await sb.from('purchases').select('id,invoice_date,document_number,freight,total_cost,created_at,document_path,suppliers(name),purchase_items(quantity)').order('created_at',{ascending:false});
  return <Shell><div className="topbar"><div><div className="eyebrow">TRAZABILIDAD</div><h1 className="page-title">Compras e historial</h1><div className="subtitle">Cada ingreso conserva su documento, costos y cantidades. Si hubo un error, podés eliminar la importación completa y volver a cargarla.</div></div></div><PurchaseList purchases={data||[]}/></Shell>;
}
