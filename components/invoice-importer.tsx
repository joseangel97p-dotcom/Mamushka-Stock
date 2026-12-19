
'use client';
import {useMemo,useState} from 'react';
import {createClient} from '@/lib/supabase/browser';
import {allocateFreight,calculatePrices} from '@/lib/pricing';
import {categoryKey} from '@/lib/categories';

type Rules={iva_rate:number;margin_multiplier:number;card_surcharge:number;rounding_increment:number};
const money=(n:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(n);
const pct=(rate:number)=>String(Number((rate*100).toFixed(4)));
const toForm=(r:Rules)=>({iva:pct(r.iva_rate),margin:String(r.margin_multiplier),card:pct(r.card_surcharge),rounding:String(r.rounding_increment)});

export function InvoiceImporter({defaults}:{defaults:Rules}){
  const [file,setFile]=useState<File|null>(null);
  const [storagePath,setStoragePath]=useState('');
  const [busy,setBusy]=useState(false);
  const [draft,setDraft]=useState<any>(null);
  const [error,setError]=useState('');
  const [freight,setFreight]=useState('');
  const [saving,setSaving]=useState(false);
  const [done,setDone]=useState('');
  const [rules,setRules]=useState(toForm(defaults));
  async function saveRules(){
  const sb=createClient();

  const {error}=await sb
    .from('app_settings')
    .update({
      iva_rate:pricing.iva_rate,
      margin_multiplier:pricing.margin_multiplier,
      card_surcharge:pricing.card_surcharge,
      rounding_increment:pricing.rounding_increment,
      updated_at:new Date().toISOString()
    })
    .eq('id',1);

  if(error) throw error;
}
  const [editRules,setEditRules]=useState(false);

  const freightValid=freight.trim()!==''&&Number.isFinite(Number(freight))&&Number(freight)>=0;

  // Reglas de ESTA compra (todavía no modifican las predeterminadas guardadas en la base)
  const pricing:Rules={iva_rate:Number(rules.iva)/100,margin_multiplier:Number(rules.margin),card_surcharge:Number(rules.card)/100,rounding_increment:Number(rules.rounding)};
  const rulesValid=Object.values(pricing).every(Number.isFinite)&&pricing.iva_rate>=0&&pricing.margin_multiplier>0&&pricing.card_surcharge>=0&&pricing.rounding_increment>0&&String(rules.iva).trim()!==''&&String(rules.margin).trim()!==''&&String(rules.card).trim()!==''&&String(rules.rounding).trim()!=='';
  const isDefault=rulesValid&&pricing.iva_rate===defaults.iva_rate&&pricing.margin_multiplier===defaults.margin_multiplier&&pricing.card_surcharge===defaults.card_surcharge&&pricing.rounding_increment===defaults.rounding_increment;

  const knownCats:string[]=draft?.known_categories||[];
  const isNewCategory=(c:any)=>typeof c==='string'&&c.trim()!==''&&!knownCats.some(k=>categoryKey(k)===categoryKey(c));

  const preview=useMemo(()=>{
    if(!draft||!rulesValid||!freightValid)return null;
    const idx:number[]=[];
    draft.items.forEach((x:any,i:number)=>{if(x.description&&Number(x.unit_price)>0&&Number.isInteger(Number(x.quantity))&&Number(x.quantity)>0)idx.push(i);});
    if(!idx.length)return null;
    try{
      const alloc=allocateFreight(idx.map(i=>({id:String(i),baseUnitCost:Number(draft.items[i].unit_price),quantity:Number(draft.items[i].quantity)})),Number(freight));
      const out:Record<number,{finalCost:number;saleWithTax:number;cardPrice:number}>={};
      idx.forEach((i,n)=>{out[i]=calculatePrices(Number(draft.items[i].unit_price),alloc[n].perUnit,pricing.iva_rate,pricing.margin_multiplier,pricing.card_surcharge,pricing.rounding_increment);});
      return out;
    }catch{return null;}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[draft,freight,rules,rulesValid,freightValid]);

  async function parse(){
    if(!file||!freightValid||!rulesValid)return;
    setBusy(true);setError('');setDraft(null);
    try{
      const sb=createClient();
      const path=`invoices/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
      const up=await sb.storage.from('purchase-documents').upload(path,file,{upsert:false});
      if(up.error)throw up.error;
      setStoragePath(path);
      const res=await fetch('/api/import/parse',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({storagePath:path})});
      const json=await res.json();
      if(!res.ok)throw new Error(json.error||'No se pudo analizar el documento.');
      setDraft(json);
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  }

  function edit(i:number,key:string,value:any){setDraft({...draft,items:draft.items.map((x:any,n:number)=>n===i?{...x,[key]:value}:x)});}

  async function confirm(){
    if(!freightValid){setError('Ingresá el transporte total de esta compra (si no hay, poné 0).');return;}
    if(!rulesValid){setError('Revisá las reglas comerciales: hay un valor inválido.');return;}
    setSaving(true);setError('');
   try{
  if(editRules){
    await saveRules();
  }

  const bytes=await file!.arrayBuffer();
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      const fileHash=Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,'0')).join('');
      const res=await fetch('/api/import/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({draft,storagePath,freight:Number(freight),fileHash,pricing})});
      const j=await res.json();
      if(!res.ok)throw new Error(j.error||'No se pudo confirmar.');
      setDone(`Importación guardada. Compra ${j.purchaseId}`);
      setDraft(null);setFile(null);setStoragePath('');setFreight('');
    }catch(e:any){setError(e.message);}finally{setSaving(false);}
  }

  return <>
    <div className="panel">
      <div className="section-head" style={{marginTop:0}}>
        <h2>1. Transporte de esta compra</h2>
        <span className="tag">{freightValid?'Listo':'Obligatorio'}</span>
      </div>
      <div className="form-grid">
        <div className="form-row"><label>Transporte total ($)</label><input className="field" type="number" min="0" step="0.01" inputMode="decimal" placeholder="Ej: 15000" value={freight} onChange={e=>setFreight(e.target.value)}/></div>
      </div>
      <p className="muted" style={{margin:'10px 0 0'}}>Es el costo de flete de toda la compra. Si no hubo transporte, ingresá 0. Se reparte entre los productos inversamente a su costo.</p>
    </div>

    <div className="panel" style={{marginTop:16}}>
      <div className="section-head" style={{marginTop:0}}>
        <h2>2. Documento de compra</h2>
      </div>
      <div className="drop">
        <p className="muted">PDF, JPG, PNG o captura de pantalla. Se conserva el archivo original.</p>
        <label className="btn btn-light" style={{display:'inline-block',cursor:'pointer',marginTop:8}}>Elegir archivo<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e=>{setFile(e.target.files?.[0]||null);setDraft(null);setStoragePath('');setDone('');}}/></label>
        {file&&<p style={{marginTop:14}}>{file.name} · {(file.size/1024/1024).toFixed(2)} MB</p>}
      </div>
    </div>

    <div className="panel" style={{
      marginTop:16,
      opacity:editRules?1:0.65
    }}>
      <div className="section-head" style={{marginTop:0}}>
        <h2>3. Reglas comerciales</h2>
        <label style={{display:'flex',alignItems:'center',gap:8}}>
          <input
            type="checkbox"
            checked={editRules}
            onChange={e=>setEditRules(e.target.checked)}
          />
          Modificar reglas
        </label>
      </div>
      <div className="form-grid">
        <div className="form-row">
          <label>IVA sobre costo base (%)</label>
          <input className="field" type="number" min="0" step="0.01" disabled={!editRules} value={rules.iva} onChange={e=>setRules({...rules,iva:e.target.value})}/>
        </div>
        <div className="form-row">
          <label>Multiplicador de venta (×)</label>
          <input className="field" type="number" min="0.01" step="0.01" disabled={!editRules} value={rules.margin} onChange={e=>setRules({...rules,margin:e.target.value})}/>
        </div>
        <div className="form-row">
          <label>Recargo tarjeta (%)</label>
          <input className="field" type="number" min="0" step="0.01" disabled={!editRules} value={rules.card} onChange={e=>setRules({...rules,card:e.target.value})}/>
        </div>
        <div className="form-row">
          <label>Redondeo al múltiplo de ($)</label>
          <input className="field" type="number" min="1" step="1" disabled={!editRules} value={rules.rounding} onChange={e=>setRules({...rules,rounding:e.target.value})}/>
        </div>
      </div>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:12,gap:12,flexWrap:'wrap'}}>
<p className="muted" style={{margin:0}}>
  {editRules
    ? 'Los cambios se guardarán para las próximas importaciones.'
    : 'Se utilizan las reglas predeterminadas guardadas.'}
</p>        <button type="button" className="btn btn-light" disabled={isDefault} onClick={()=>setRules(toForm(defaults))}>Volver a las reglas predeterminadas</button>
      </div>
    </div>

    <div style={{display:'flex',justifyContent:'flex-end',alignItems:'center',gap:12,flexWrap:'wrap',marginTop:18}}>
      {!freightValid&&<span className="muted">Ingresá primero el transporte (paso 1).</span>}
      <button className="btn btn-pink" disabled={!file||busy||!freightValid||!rulesValid} onClick={parse}>{busy?'Analizando documento…':'Analizar con inteligencia artificial'}</button>
    </div>
    {error&&<div className="alert" style={{marginTop:16}}>{error}</div>}
    {done&&<div className="alert success" style={{marginTop:16}}>{done}</div>}

    {draft&&<>
      <div className="section-head"><h2>Revisión antes de guardar</h2><span className="tag">{draft.items.length} líneas detectadas</span></div>
      <div className="panel" style={{marginBottom:14}}>
        <div className="form-grid">
          <div className="form-row"><label>Proveedor detectado</label><input className="field" value={draft.supplier_name||''} onChange={e=>setDraft({...draft,supplier_name:e.target.value})}/></div>
          <div className="form-row"><label>Fecha del documento</label><input className="field" value={draft.invoice_date||''} onChange={e=>setDraft({...draft,invoice_date:e.target.value})}/></div>
          <div className="form-row"><label>Transporte aplicado</label><div style={{padding:'10px 0',fontWeight:600}}>{freightValid?money(Number(freight)):'—'}</div></div>
        </div>
        <p className="muted">Los campos no identificados quedan vacíos. Revisá especialmente los datos marcados como dudosos. Las categorías marcadas como «nueva» se crean al confirmar.</p>
      </div>
      <datalist id="mamushka-categories">{[...knownCats].sort().map(c=><option key={c} value={c}/>)}</datalist>
      <div className="table-wrap"><table><thead><tr>{['Código','Descripción','Categoría','Marca','Color','Talle','Costo unit.','Cantidad','Confianza','Costo final','Venta c/IVA','Tarjeta'].map(x=><th key={x}>{x}</th>)}</tr></thead>
        <tbody>{draft.items.map((x:any,i:number)=><tr key={i}>
          {(['supplier_code','description','category','brand','color','size','unit_price','quantity'] as const).map(k=><td key={k}>
            <input className="field" list={k==='category'?'mamushka-categories':undefined} style={{minWidth:k==='description'?160:85,padding:7}} value={x[k]??''} onChange={e=>edit(i,k,e.target.value)}/>
            {k==='category'&&isNewCategory(x.category)&&<div style={{marginTop:4}}><span className="tag">nueva</span></div>}
          </td>)}
          <td><span className="tag">{x.confidence||'Revisar'}</span>{x.warnings?.length>0&&<div style={{fontSize:10,color:'#a66a40'}}>{x.warnings.join(', ')}</div>}</td>
          <td>{preview?.[i]?money(preview[i].finalCost):'—'}</td>
          <td><strong>{preview?.[i]?money(preview[i].saleWithTax):'—'}</strong></td>
          <td>{preview?.[i]?money(preview[i].cardPrice):'—'}</td>
        </tr>)}</tbody></table></div>
      <div style={{display:'flex',justifyContent:'flex-end',marginTop:16}}><button className="btn" disabled={saving||!rulesValid||!freightValid} onClick={confirm}>{saving?'Guardando compra…':'Confirmar e ingresar al stock'}</button></div>
    </>}
  </>;
}
