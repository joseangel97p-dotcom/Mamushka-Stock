import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {allocateFreight,calculatePrices} from '@/lib/pricing';
import {CATEGORIES,canonicalCategory,categoryKey} from '@/lib/categories';
export async function POST(req:NextRequest){
  try{
    const sb=await createClient();const {data:{user}}=await sb.auth.getUser();
    if(!user)return NextResponse.json({error:'No autorizado.'},{status:401});
    const {draft,storagePath,freight,fileHash,pricing}=await req.json();
    if(!draft?.items?.length||typeof storagePath!=='string'||!storagePath.startsWith('invoices/'))return NextResponse.json({error:'Faltan líneas o documento original válido.'},{status:400});
    if(typeof draft.supplier_name!=='string'||!draft.supplier_name.trim())return NextResponse.json({error:'No se identificó el proveedor. Completá su nombre antes de confirmar.'},{status:400});
    const valid=draft.items.filter((x:any)=>x.description&&Number(x.unit_price)>0&&Number.isInteger(Number(x.quantity))&&Number(x.quantity)>0);
    if(!valid.length)return NextResponse.json({error:'No hay líneas con descripción, costo y cantidad válidos.'},{status:400});
    // Unifica categorías con las del catálogo ("jean " -> "Jean") y deja pasar las nuevas
    const {data:catRows}=await sb.from('products').select('category').not('category','is',null);
    const known:string[]=[];
    for(const c of [...CATEGORIES,...(catRows||[]).map((r:any)=>r.category)]){
      if(typeof c==='string'&&c.trim()&&!known.some(k=>categoryKey(k)===categoryKey(c)))known.push(c.trim());
    }
    for(const x of valid)x.category=canonicalCategory(x.category,known);
    const allocations=allocateFreight(valid.map((x:any,i:number)=>({id:String(i),baseUnitCost:Number(x.unit_price),quantity:Number(x.quantity)})),Number(freight||0));
    if(!fileHash || typeof fileHash!=='string' || !/^[a-f0-9]{64}$/.test(fileHash))return NextResponse.json({error:'Huella del documento inválida.'},{status:400});
    const documentHash=fileHash;
    const settings=await sb.from('app_settings').select('iva_rate,margin_multiplier,card_surcharge,rounding_increment').eq('id',1).maybeSingle();
    let cfg:any=settings.data||{iva_rate:0.21,margin_multiplier:2,card_surcharge:0.05,rounding_increment:500};
    // Reglas elegidas por la usuaria para ESTA compra (solo si vienen y son válidas)
    if(pricing){
      const o={iva_rate:Number(pricing.iva_rate),margin_multiplier:Number(pricing.margin_multiplier),card_surcharge:Number(pricing.card_surcharge),rounding_increment:Number(pricing.rounding_increment)};
      if(!Object.values(o).every(Number.isFinite)||o.iva_rate<0||o.margin_multiplier<=0||o.card_surcharge<0||o.rounding_increment<=0)return NextResponse.json({error:'Las reglas comerciales de esta compra son inválidas.'},{status:400});
      cfg=o;
    }
    const items=valid.map((x:any,i:number)=>{const p=calculatePrices(Number(x.unit_price),allocations[i].perUnit,Number(cfg.iva_rate),Number(cfg.margin_multiplier),Number(cfg.card_surcharge),Number(cfg.rounding_increment));return {...x,freight_allocated:allocations[i].allocated,freight_per_unit:allocations[i].perUnit,final_unit_cost:p.finalCost,sale_price_with_tax:p.saleWithTax,card_price:p.cardPrice};});
    const {data,error}=await sb.rpc('import_purchase_atomic',{p_supplier_name:draft.supplier_name.trim(),p_invoice_date:draft.invoice_date||null,p_document_number:draft.document_number||null,p_document_path:storagePath,p_document_hash:documentHash,p_freight:Number(freight||0),p_items:items});
    if(error)throw error;
        const {data:lineas}=await sb.from('purchase_items').select('variant_id').eq('purchase_id',data.purchaseId);
    const {error:pctError}=await sb.from('product_variants').update({card_surcharge:cfg.card_surcharge}).in('id',(lineas||[]).map((l:any)=>l.variant_id));
    if(pctError)console.error('porcentaje tarjeta',pctError);
    return NextResponse.json(data);
  }catch(e:any){console.error('confirm import',e);return NextResponse.json({error:e.message||'No se pudo guardar la importación.'},{status:500});}
}
