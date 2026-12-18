import {Shell} from '@/components/shell';
import {InvoiceImporter} from '@/components/invoice-importer';
import {createClient} from '@/lib/supabase/server';

export default async function ImportPage(){
  const sb=await createClient();
  const {data}=await sb.from('app_settings').select('iva_rate,margin_multiplier,card_surcharge,rounding_increment').eq('id',1).maybeSingle();
  // Reglas Mamushka predeterminadas (si no se pueden leer de la base, se usan las de fábrica)
  const defaults={
    iva_rate:Number(data?.iva_rate??0.21),
    margin_multiplier:Number(data?.margin_multiplier??2),
    card_surcharge:Number(data?.card_surcharge??0.05),
    rounding_increment:Number(data?.rounding_increment??500),
  };
  return <Shell><div className="topbar"><div><div className="eyebrow">COMPRAS</div><h1 className="page-title">Ingresar mercadería</h1><div className="subtitle">Subí facturas, remitos o listas de precios de cualquier proveedor.</div></div></div><InvoiceImporter defaults={defaults}/></Shell>;
}
