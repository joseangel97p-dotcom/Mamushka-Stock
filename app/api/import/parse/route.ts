import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {CATEGORIES,canonicalCategory,categoryKey} from '@/lib/categories';
export const runtime='nodejs';
export const maxDuration=180;

const MIMES=['application/pdf','image/jpeg','image/png','image/webp'];

// Esquema de salida (formato de Gemini). Todo lo que no figura en el documento debe venir como null.
const str={type:'STRING',nullable:true};
const num={type:'NUMBER',nullable:true};
const schema={
  type:'OBJECT',
  properties:{
    supplier_name:str,invoice_date:str,document_number:str,currency:str,
    items:{type:'ARRAY',items:{type:'OBJECT',properties:{
      supplier_code:str,description:str,category:str,brand:str,color:str,size:str,
      unit_price:num,quantity:num,line_total:num,
      confidence:{type:'STRING',enum:['alta','media','baja']},
      warnings:{type:'ARRAY',items:{type:'STRING'}},
    },required:['supplier_code','description','category','brand','color','size','unit_price','quantity','line_total','confidence','warnings']}},
  },
  required:['supplier_name','invoice_date','document_number','currency','items'],
};

const buildPrompt=(known:string[])=>`Analizá este documento comercial de indumentaria y calzado (factura, remito, lista de precios o captura de pantalla) y extraé todas las líneas de productos.
Reglas estrictas:
- No inventes valores. Si un dato no aparece en el documento, devolvé null.
- Conservá el código original del proveedor tal como figura.
- Diferenciá precio unitario, cantidad e importe de la línea. unit_price es el precio de UNA unidad.
- Los números pueden venir en formato argentino (1.250,50 significa 1250.5). Devolvelos como números normales, sin símbolo de moneda.
- Si el producto tiene varios colores o talles, devolvé una línea por cada variante (color + talle). No mezcles variantes.
- CATEGORÍA: es el TIPO de prenda o artículo, siempre amplio y general. Categorías que ya existen en el catálogo: ${known.join(', ')}.
  Usá exactamente una de ellas siempre que el producto sea de ese tipo, aunque la descripción agregue estilo, corte, modelo, tela, color o temporada (por ejemplo "Jean mom", "Jean recto" y "Jean elastizado" son todos Jean; "Remera oversize" es Remera). Solo creá una categoría nueva cuando el producto sea de un tipo de prenda claramente distinto a todas las existentes. Una categoría nueva debe ser un nombre corto y genérico, como lo diría una tienda de ropa (por ejemplo Pantalón, Short, Pollera, Camisa, Sweater, Calza, Malla, Mochila), sin estilo, corte, tela ni color. Usá "Otro" únicamente si no se puede saber qué tipo de producto es.
- Indicá la confianza de cada línea: alta, media o baja.
- En warnings anotá cualquier duda: lectura poco clara, precio que podría incluir IVA, packs o cantidades por bulto, cantidad o total que no cierran, etc.
- supplier_name es el emisor del documento (quien vende), no el comprador. La fecha en formato AAAA-MM-DD si se puede.
Respondé únicamente con el JSON pedido.`;

const text=(v:any)=>typeof v==='string'&&v.trim()?v.trim():null;
const number=(v:any)=>typeof v==='number'&&Number.isFinite(v)?v:null;

export async function POST(req:NextRequest){
  try{
    const key=process.env.GEMINI_API_KEY;
    if(!key)return NextResponse.json({error:'Falta configurar GEMINI_API_KEY en el servidor para activar la lectura inteligente.'},{status:503});
    const sb=await createClient();
    const {data:{user}}=await sb.auth.getUser();
    if(!user)return NextResponse.json({error:'No autorizado.'},{status:401});
    const {storagePath}=await req.json();
    if(typeof storagePath!=='string'||!storagePath.startsWith('invoices/'))return NextResponse.json({error:'Ruta de documento inválida.'},{status:400});
    const {data:file,error:downloadError}=await sb.storage.from('purchase-documents').download(storagePath);
    if(downloadError||!file)throw downloadError||new Error('No se pudo leer el documento almacenado.');
    if(file.size>10*1024*1024)return NextResponse.json({error:'El archivo supera el límite de 10 MB.'},{status:413});
    const mime=file.type;
    if(!MIMES.includes(mime))return NextResponse.json({error:'Formato no admitido. Usá PDF, JPG, PNG o WEBP.'},{status:415});

    // Categorías que ya existen en el catálogo (base + las que se fueron creando)
    const {data:catRows}=await sb.from('products').select('category').not('category','is',null);
    const known:string[]=[];
    for(const c of [...CATEGORIES,...(catRows||[]).map((r:any)=>r.category)]){
      if(typeof c==='string'&&c.trim()&&!known.some(k=>categoryKey(k)===categoryKey(c)))known.push(c.trim());
    }

    const b64=Buffer.from(await file.arrayBuffer()).toString('base64');
    const model=process.env.GEMINI_MODEL||'gemini-3.8-flash';

    const res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{
      method:'POST',
      headers:{'Content-Type':'application/json','x-goog-api-key':key},
      body:JSON.stringify({
        contents:[{role:'user',parts:[{text:buildPrompt(known)},{inline_data:{mime_type:mime,data:b64}}]}],
        generationConfig:{responseMimeType:'application/json',responseSchema:schema,thinkingConfig:{thinkingLevel:'low'}},
      }),
            signal:AbortSignal.timeout(140000),
    });
    if(!res.ok){
      const detail=await res.text();
      console.error('gemini error',res.status,detail);
      if(res.status===429)return NextResponse.json({error:'Se alcanzó el límite gratuito de lectura por ahora. Esperá un minuto y probá de nuevo (o mañana si es el límite diario).'},{status:429});
      if(res.status===404)return NextResponse.json({error:`El modelo "${model}" no está disponible. Revisá GEMINI_MODEL en .env.local.`},{status:502});
      if(res.status===400||res.status===403)return NextResponse.json({error:'Google rechazó la solicitud. Revisá que GEMINI_API_KEY sea correcta y esté activa.'},{status:502});
      return NextResponse.json({error:'El servicio de lectura no respondió correctamente. Probá de nuevo.'},{status:502});
    }
    const json=await res.json();
    const raw=(json?.candidates?.[0]?.content?.parts||[]).map((p:any)=>p.text||'').join('');
    if(!raw)throw new Error('La IA no devolvió datos. Probá con una imagen más nítida o un PDF.');
    const parsed=JSON.parse(raw);

    // Normalización de seguridad: la IA no decide nada que no esté en el documento.
    const items=(Array.isArray(parsed.items)?parsed.items:[]).map((x:any)=>({
      supplier_code:text(x.supplier_code),
      description:text(x.description),
      category:canonicalCategory(x.category,known),
      brand:text(x.brand),
      color:text(x.color),
      size:text(x.size),
      unit_price:number(x.unit_price),
      quantity:number(x.quantity),
      line_total:number(x.line_total),
      confidence:['alta','media','baja'].includes(x.confidence)?x.confidence:'baja',
      warnings:Array.isArray(x.warnings)?x.warnings.filter((w:any)=>typeof w==='string'&&w.trim()):[],
    }));
    return NextResponse.json({
      supplier_name:text(parsed.supplier_name),
      invoice_date:text(parsed.invoice_date),
      document_number:text(parsed.document_number),
      currency:text(parsed.currency),
      items,
      known_categories:known,
    });
  }catch(e:any){
    console.error('invoice parse',e);
    return NextResponse.json({error:e?.name==='TimeoutError'?'La lectura tardó demasiado. Probá con un archivo más liviano.':(e.message||'Error al procesar el documento.')},{status:500});
  }
}
