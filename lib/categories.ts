export const CATEGORIES = ['Jean','Remera','Campera','Buzo','Vestido','Zapatillas','Botas','Accesorios','Otro'] as const;
export type Category = string;
export type ProductInput = { supplier_code?: string|null; name:string; category:Category; brand?:string|null; season?:string|null; description?:string|null; supplier_id?:string|null };
export type VariantInput = { color?:string|null; size?:string|null; quantity:number; supplier_unit_cost:number };

// Clave para comparar categorías sin importar mayúsculas, tildes ni espacios ("Pantalón" = "pantalon ").
export const categoryKey=(c:unknown):string=>typeof c==='string'?c.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim().toLowerCase():'';

// Devuelve la categoría con el nombre ya existente en el catálogo; si es nueva, la deja prolija.
export function canonicalCategory(value:unknown,known:string[]):string|null{
  if(typeof value!=='string')return null;
  const clean=value.replace(/\s+/g,' ').trim();
  if(!clean)return null;
  const hit=known.find(k=>categoryKey(k)===categoryKey(clean));
  if(hit)return hit;
  return clean.charAt(0).toUpperCase()+clean.slice(1).toLowerCase();
}
