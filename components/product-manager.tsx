'use client';
import {useMemo,useState} from 'react';


const money=(n:number)=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(n||0);
// Si las variantes tienen precios distintos muestra el rango; si no, un solo precio.
const range=(values:number[])=>{const v=values.filter(n=>Number(n)>0);if(!v.length)return '—';const a=Math.min(...v),b=Math.max(...v);return a===b?money(a):`${money(a)} – ${money(b)}`;};
const unique=(values:any[])=>Array.from(new Set(values.filter(Boolean))).sort();

export function ProductManager({initialProducts}:{initialProducts:any[]}){
  const items=initialProducts;
  const [q,setQ]=useState('');
  const [filters,setFilters]=useState({supplier:'',category:'',brand:'',color:'',season:''});
const options={suppliers:unique(items.map(p=>p.suppliers?.name)),brands:unique(items.map(p=>p.brand)),categories:unique(items.map(p=>p.category)),seasons:unique(items.map(p=>p.season)),colors:unique(items.flatMap(p=>(p.product_variants||[]).map((v:any)=>v.color)))};
  const filtered=useMemo(()=>items.filter(p=>[p.name,p.internal_code,p.supplier_code,p.brand,p.category].join(' ').toLowerCase().includes(q.toLowerCase())&&(!filters.supplier||p.suppliers?.name===filters.supplier)&&(!filters.category||p.category===filters.category)&&(!filters.brand||p.brand===filters.brand)&&(!filters.season||p.season===filters.season)&&(!filters.color||(p.product_variants||[]).some((v:any)=>v.color===filters.color))),[items,q,filters]);
  return <>
    <div className="toolbar"><input className="field search" placeholder="Buscar por nombre, código o marca…" value={q} onChange={e=>setQ(e.target.value)}/></div>
    <div className="toolbar">
      <select className="field" style={{maxWidth:180}} value={filters.supplier} onChange={e=>setFilters({...filters,supplier:e.target.value})}><option value="">Todos los proveedores</option>{options.suppliers.map(x=><option key={x}>{x}</option>)}</select>
      <select className="field" style={{maxWidth:160}} value={filters.category} onChange={e=>setFilters({...filters,category:e.target.value})}><option value="">Todas las categorías</option>{options.categories.map(x=><option key={x}>{x}</option>)}</select>
      <select className="field" style={{maxWidth:150}} value={filters.brand} onChange={e=>setFilters({...filters,brand:e.target.value})}><option value="">Todas las marcas</option>{options.brands.map(x=><option key={x}>{x}</option>)}</select>
      <select className="field" style={{maxWidth:150}} value={filters.color} onChange={e=>setFilters({...filters,color:e.target.value})}><option value="">Todos los colores</option>{options.colors.map(x=><option key={x}>{x}</option>)}</select>
      <select className="field" style={{maxWidth:150}} value={filters.season} onChange={e=>setFilters({...filters,season:e.target.value})}><option value="">Todas las temporadas</option>{options.seasons.map(x=><option key={x}>{x}</option>)}</select>
    </div>
    <div className="table-wrap"><table><thead><tr><th>Producto</th><th>Código interno</th><th>Categoría</th><th>Marca</th><th>Variantes</th><th>Precio venta</th><th>Precio tarjeta</th></tr></thead>
      <tbody>{filtered.map(p=>{const vs=p.product_variants||[];return <tr key={p.id}>
        <td><strong>{p.name}</strong><div className="muted" style={{fontSize:10}}>{p.suppliers?.name||'Sin proveedor'}</div></td>
        <td>{p.internal_code}</td>
        <td><span className="tag">{p.category||'—'}</span></td>
        <td>{p.brand||'—'}</td>
        <td>{vs.length}<div className="muted" style={{fontSize:10}}>{vs.map((v:any)=>`${v.color||'S/C'} · ${v.size||'S/T'}`).join(' | ')}</div></td>
        <td><strong>{range(vs.map((v:any)=>Number(v.sale_price_with_tax)))}</strong></td>
        <td>{range(vs.map((v:any)=>Number(v.card_price)))}</td>
      </tr>;})}</tbody></table>
      {!filtered.length&&<div className="empty"><strong>No hay productos para mostrar</strong>{q?'Probá con otra búsqueda.':'Subí una factura en "Ingresar mercadería" para cargar productos.'}</div>}
    </div>
  </>;
}
