# MAMUSHKA — Gestión de tienda

Aplicación privada en Next.js 14 (compatible con Node 18.19+) + Supabase/PostgreSQL. Incluye catálogo, variantes, movimientos de stock, proveedores, historial de compras, cálculo de precios e importación documental asistida por IA con revisión antes de confirmar.

## Requisitos
- Node.js 18.19+ y npm.
- Proyecto Supabase.
- Clave API de OpenAI para activar el análisis multimodal de facturas (es un servicio externo de pago por uso; no hay lectura IA sin esa credencial).

## Instalación
```bash
cp .env.example .env.local
# Completar NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY
npm install
npm run dev
```
Abrir http://localhost:3000. Crear un usuario desde Supabase Dashboard → Authentication → Users (Add user). La app no permite registro público.

## Base de datos
Ejecutar `supabase/migrations/0001_initial_schema.sql` completo en Supabase → SQL Editor. Crea tablas, índices, RLS, RPC transaccionales y bucket privado `purchase-documents`.

## Variables
- `NEXT_PUBLIC_SUPABASE_URL`: URL del proyecto Supabase.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: clave pública/publishable (nunca service_role).
- `OPENAI_API_KEY`: clave privada para análisis multimodal (solo servidor).
- `OPENAI_MODEL`: opcional; por defecto `gpt-4.1-mini`.

Configurar las mismas variables en Vercel → Project → Settings → Environment Variables. Nunca subir `.env.local`.

## Funcionalidades de esta entrega
- Login Supabase Auth y protección de rutas.
- Catálogo con alta básica de producto y primera variante.
- Stock por variante con ajustes transaccionales y bloqueo de stock negativo.
- Proveedores creados automáticamente durante la primera compra.
- Importación PDF/JPG/PNG/WebP con extracción JSON estructurada, tabla de revisión editable y conservación del original.
- Confirmación atómica de compra en PostgreSQL, detección de documento repetido por SHA-256 y factura repetida por proveedor+número, consolidación de variantes, historial de costos y movimientos.
- Motor determinista de flete inverso por costo unitario, IVA, multiplicador, recargo tarjeta y redondeo.

## Pruebas locales
```bash
npm test
```

## Importante antes de producción
Esta base de trabajo todavía necesita pruebas integrales con una copia del proyecto Supabase y documentos reales. No importar mercadería real hasta validar la migración, autenticación, policies y el flujo de confirmación con una factura de prueba. El importador no debe considerarse infalible: revisar todas las líneas, especialmente unidades por pack, precios y variantes.
