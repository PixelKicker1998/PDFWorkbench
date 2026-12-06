import { useState } from 'react';
import { Download, X } from 'lucide-react';
export function PageExportDialog({ current, count, selected, onClose, onExport }: {
    current: number;
    count: number;
    selected: number[];
    onClose: () => void;
    onExport: (indices: number[], dpi: number) => void;
}) {
    const [scope, setScope] = useState<'current' | 'selected' | 'all'>('current'), [dpi, setDpi] = useState(144);
    const indices = scope === 'all' ? Array.from({ length: count }, (_, i) => i) : scope === 'selected' ? selected : [current - 1];
    return <div className="modal-backdrop"><form className="modal" role="dialog" aria-modal="true" aria-labelledby="page-export-title" onSubmit={e => { e.preventDefault(); onExport(indices, dpi); }}><div className="modal-title"><h2 id="page-export-title">Seiten als PNG herunterladen</h2><button className="icon-button" type="button" aria-label="PNG-Export schließen" onClick={onClose}><X size={19}/></button></div><fieldset className="export-scopes"><legend>Welche Seiten?</legend>{([{ id: 'current', label: `Aktuelle Seite (${current})` }, { id: 'selected', label: `Ausgewählte Seiten (${selected.length})` }, { id: 'all', label: `Alle Seiten (${count})` }] as const).map(item => <label key={item.id}><input type="radio" name="export-scope" value={item.id} checked={scope === item.id} onChange={() => setScope(item.id)}/>{item.label}</label>)}</fieldset><label className="export-dpi">Auflösung<select value={dpi} onChange={e => setDpi(Number(e.target.value))}><option value={72}>72 DPI – Bildschirm</option><option value={144}>144 DPI – Standard</option><option value={300}>300 DPI – Druck</option></select></label><p>{indices.length === 1 ? 'Direkter Download einer PNG-Datei.' : 'Mehrere PNG-Dateien werden in einer ZIP-Datei gebündelt.'} Rotation und Zuschnitt werden berücksichtigt.</p><button className="primary full" disabled={!indices.length}><Download size={16}/>{indices.length === 1 ? 'PNG herunterladen' : `${indices.length} Seiten als ZIP herunterladen`}</button></form></div>;
}
