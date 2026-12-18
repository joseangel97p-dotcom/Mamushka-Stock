import {Shell} from '@/components/shell';
import {ScanLookup} from '@/components/scan-lookup';
export default function Scan(){
  return <Shell><div className="topbar"><div><div className="eyebrow">CONSULTA RÁPIDA</div><h1 className="page-title">Escanear precio</h1><div className="subtitle">Apuntá la cámara al código de la prenda y mirá el precio, los talles y el stock.</div></div></div><ScanLookup/></Shell>;
}
