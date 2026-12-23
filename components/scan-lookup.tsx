'use client';
import {useEffect,useRef,useState} from 'react';
import {BarcodeDetector} from 'barcode-detector/ponyfill';
import {createClient} from '@/lib/supabase/browser';

const money=(n:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(n||0);
// Compara códigos sin importar mayúsculas, espacios, guiones ni tildes
const norm=(s:unknown)=>typeof s==='string'?s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]/g,'').toLowerCase():'';

export function ScanLookup(){
  const [catalog,setCatalog]=useState<any[]>([]);
  const [loaded,setLoaded]=useState(false);
  const [active,setActive]=useState(false);
  const [code,setCode]=useState('');
  const [manual,setManual]=useState('');
  const [exact,setExact]=useState<any[]|null>(null);
  const [similar,setSimilar]=useState<any[]>([]);
  const [err,setErr]=useState('');
  const videoRef=useRef<HTMLVideoElement>(null);
  const stream=useRef<MediaStream|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>>();
  const session=useRef(0);
  const catalogRef=useRef<any[]>([]);

  // Carga el catálogo una sola vez (en páginas de 1000, que es el máximo de Supabase por consulta)
  useEffect(()=>{(async()=>{
    const sb=createClient();const all:any[]=[];
    for(let from=0;;from+=1000){
      const {data,error}=await sb.from('products').select('id,internal_code,supplier_code,name,category,brand,suppliers(name),product_variants(id,color,size,quantity,sale_price_with_tax,card_price)').not('supplier_code','is',null).range(from,from+999);
      if(error){setErr(error.message);break;}
      all.push(...(data||[]));
      if(!data||data.length<1000)break;
    }
    catalogRef.current=all;setCatalog(all);setLoaded(true);
  })();return()=>release();},[]);

  function lookup(raw:string){
    const n=norm(raw);if(!n)return;
    setCode(raw.trim());setErr('');
    const list=catalogRef.current;
    const ex=list.filter(p=>norm(p.supplier_code)===n);
    setExact(ex);
    setSimilar(ex.length?[]:list.filter(p=>{const c=norm(p.supplier_code);return c.length>=4&&n.length>=4&&(c.includes(n)||n.includes(c));}).slice(0,8));
  }

  // Apaga la cámara y corta el ciclo de lectura
  function release(){
    session.current++;
    clearTimeout(timer.current);
    stream.current?.getTracks().forEach(t=>t.stop());
    stream.current=null;
  }
  function stop(){release();setActive(false);}

  async function start(){
    release();const id=session.current;
    setErr('');setActive(true);
    try{
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
      if(id!==session.current){media.getTracks().forEach(t=>t.stop());return;}
      stream.current=media;
      const video=videoRef.current!;
      video.srcObject=media;
      await video.play();
      const detector=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','code_128','code_39','itf','qr_code']});
      let last='';
      const read=async()=>{
        if(id!==session.current)return;
        try{
          const [found]=await detector.detect(video);
          if(id===session.current&&found&&found.rawValue!==last){last=found.rawValue;lookup(found.rawValue);}
        }catch(e:any){console.error('lector',e);setErr('El lector no pudo iniciar: '+(e?.message||e));}
        if(id===session.current)timer.current=setTimeout(read,200);
      };
      read();
    }catch(e:any){console.error('camara',e);setErr('No se pudo abrir la cámara. Revisá el permiso del navegador (la cámara solo funciona con HTTPS).');stop();}
  }

  const card=(p:any)=>{const vs=p.product_variants||[];return <div className="panel" key={p.id} style={{marginTop:12}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:12,flexWrap:'wrap'}}><strong style={{fontSize:16}}>{p.name}</strong><span className="tag">{p.supplier_code}</span></div>
    <div className="muted" style={{fontSize:12}}>{p.suppliers?.name||'Sin proveedor'} · {p.category||'Sin categoría'}{p.brand?` · ${p.brand}`:''}</div>
    <div className="table-wrap" style={{marginTop:10}}><table><thead><tr><th>Color</th><th>Talle</th><th>Precio</th><th>Tarjeta</th><th>Stock</th></tr></thead>
      <tbody>{vs.map((v:any)=><tr key={v.id}><td>{v.color||'—'}</td><td>{v.size||'—'}</td><td><strong>{money(Number(v.sale_price_with_tax))}</strong></td><td>{money(Number(v.card_price))}</td><td>{v.quantity}</td></tr>)}</tbody></table></div>
  </div>;};

  return <>
    <div className="panel">
      <video ref={videoRef} playsInline muted autoPlay style={{width:'100%',maxWidth:420,margin:'0 auto',display:active?'block':'none'}}/>
      {active&&<p className="muted" style={{textAlign:'center',margin:'8px 0 0'}}>Buscando código…</p>}
      <div style={{display:'flex',gap:10,flexWrap:'wrap',justifyContent:'center',marginTop:active?12:0}}>
        {!active?<button className="btn btn-pink" disabled={!loaded} onClick={start}>{loaded?'Abrir cámara y escanear':'Cargando catálogo…'}</button>:<button className="btn btn-light" onClick={stop}>Cerrar cámara</button>}
      </div>
      <div style={{display:'flex',gap:8,marginTop:14,flexWrap:'wrap'}}>
        <input className="field" style={{flex:1,minWidth:180}} placeholder="O escribí el código a mano…" value={manual} onChange={e=>setManual(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')lookup(manual);}}/>
        <button className="btn btn-light" disabled={!loaded} onClick={()=>lookup(manual)}>Buscar</button>
      </div>
      <p className="muted" style={{margin:'10px 0 0',fontSize:12}}>{loaded?`${catalog.length} productos con código cargados.`:''}</p>
    </div>
    {err&&<div className="alert" style={{marginTop:12}}>{err}</div>}
    {exact&&<div style={{marginTop:16}}>
      <div className="section-head"><h2>Código leído: {code}</h2></div>
      {exact.length>0&&exact.map(card)}
      {exact.length===0&&<div className="alert">No encontré ese código en el catálogo.{similar.length>0?' Estos tienen un código parecido:':' Probá escribirlo a mano o revisá que coincida con el de la factura.'}</div>}
      {similar.map(card)}
    </div>}
  </>;
}