import { Shell } from '@/components/shell';

export default function Settings() {
  return (
    <Shell>
      <div className="topbar">
        <div>
          <div className="eyebrow">SISTEMA</div>
          <h1 className="page-title">Configuración</h1>
          <div className="subtitle">Estado de integraciones y seguridad.</div>
        </div>
      </div>
      <div className="panel">
        <h2 style={{ font: '600 20px Playfair Display' }}>Conexiones</h2>
        <p className="muted">
          La base de datos, autenticación y almacenamiento se conectan mediante las variables de entorno de Supabase.
        </p>
        <p className="muted">
          La lectura inteligente requiere <code>GEMINI_API_KEY</code> (y opcionalmente <code>GEMINI_MODEL</code>) configurada únicamente en el servidor.
        </p>
        <div className="alert">
          No publiques claves secretas en GitHub. La clave <code>GEMINI_API_KEY</code> y cualquier <code>service_role</code> deben permanecer fuera del navegador.
        </div>
      </div>
    </Shell>
  );
}
