'use client';
import {Fragment,useState} from 'react';
import {useRouter} from 'next/navigation';
import {createClient} from '@/lib/supabase/browser';

const money=(n:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:2}).format(n||0);

export function PurchaseList({purchases}:{purchases:any[]}){
  const router=useRouter();
  const [confirming,setConfirming]=useState<string|null>(null);
  const [busy,setBusy]=useState<string|null>(null);
  const [msg,setMsg]=useState<{ok:boolean;text:string}|null>(null);

  async function remove(id:string){
    setBusy(id);setMsg(null);
    try{
      const sb=createClient();
      const {data,error}=await sb.rpc('delete_purchase_atomic',{p_purchase_id:id});
      if(error)throw error;
      let note='';
      if(data?.documentPath){
        const {error:storageError}=await sb.storage.from('purchase-documents').remove([data.documentPath]);
        if(storageError)note=' El archivo original no se pudo borrar del almacenamiento, pero no afecta a nada.';
      }
      setMsg({ok:true,text:`Importación eliminada: se revirtió el stock de ${data?.lines??0} variante(s) y se quitaron ${data?.productsDeleted??0} producto(s) que solo existían por esta compra.${note} Ya podés volver a cargar la factura.`});
      setConfirming(null);
      router.refresh();
    }catch(e:any){
      setMsg({ok:false,text:e?.message||'No se pudo eliminar la importación.'});
    }finally{setBusy(null);}
  }

  return <>
    {msg&&<div className={`alert ${msg.ok?'success':''}`} style={{marginBottom:14}}>{msg.text}</div>}
    <div className="table-wrap"><table>
      <thead><tr><th>Fecha</th><th>Proveedor</th><th>Factura</th><th>Unidades</th><th>Transporte</th><th>Total compra</th><th></th></tr></thead>
      <tbody>{purchases.map(p=><Fragment key={p.id}>
        <tr>
          <td>{p.invoice_date?new Date(p.invoice_date+'T12:00:00').toLocaleDateString('es-AR'):new Date(p.created_at).toLocaleDateString('es-AR')}</td>
          <td>{p.suppliers?.name||'—'}</td>
          <td>{p.document_number||'—'}</td>
          <td>{(p.purchase_items||[]).reduce((a:number,x:any)=>a+x.quantity,0)}</td>
          <td>{money(Number(p.freight))}</td>
          <td><strong>{money(Number(p.total_cost))}</strong></td>
          <td>{confirming===p.id
            ?<button className="btn btn-light" style={{padding:'7px 10px'}} disabled={busy===p.id} onClick={()=>setConfirming(null)}>Cancelar</button>
            :<button className="btn btn-light" style={{padding:'7px 10px'}} disabled={!!busy} onClick={()=>{setConfirming(p.id);setMsg(null);}}>Eliminar importación</button>}</td>
        </tr>
        {confirming===p.id&&<tr><td colSpan={7}>
          <div className="alert" style={{margin:0}}>
            <strong>¿Eliminar esta importación completa?</strong>
            <div style={{margin:'6px 0 10px'}}>Se descuenta del stock lo que ingresó esta factura, se borran los productos que solo existían por ella, se restauran los precios de la compra anterior (si la había) y se libera el archivo para poder subirlo de nuevo. No se puede deshacer.</div>
            <button className="btn btn-pink" disabled={busy===p.id} onClick={()=>remove(p.id)}>{busy===p.id?'Eliminando…':'Sí, eliminar importación'}</button>
          </div>
        </td></tr>}
      </Fragment>)}</tbody>
    </table>{!purchases.length&&<div className="empty">Todavía no hay compras guardadas.</div>}</div>
  </>;
}
