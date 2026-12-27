'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FIELDS, NODES, type Field, type NodeConfig } from '@/lib/node-config';

export default function NodeConfigForm({ experimentId, saved, previous }: { experimentId: string; saved: NodeConfig | null; previous: NodeConfig | null }) {
  const router = useRouter();
  const [config, setConfig] = useState<NodeConfig>(saved ?? previous ?? {});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(!saved && previous ? 'Terisi dari eksperimen sebelumnya, belum disimpan.' : '');

  async function save() {
    setBusy(true); setMessage('');
    try {
      const res = await fetch('/api/experiments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: experimentId, config }) });
      if (!res.ok) throw new Error((await res.json()).error);
      setMessage('Konfigurasi tersimpan.');
      router.refresh();
    } catch (e) {
      setMessage(`Gagal menyimpan: ${e instanceof Error ? e.message : 'coba lagi'}`);
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel control-panel">
    <div className="panel-heading"><h2>Konfigurasi perangkat</h2><span className="muted">{experimentId}</span></div>
    <div className="agent-grid">{NODES.map((node) => <fieldset className="agent-card" key={node}>
      <legend><span className={`node-tag ${node}`}>{node.toUpperCase()}</span></legend>
      {(Object.keys(FIELDS) as Field[]).map((field) => <label className="config-field" key={field}>{FIELDS[field].label}
        <select value={config[node]?.[field] ?? ''} onChange={(e) => { setMessage('Belum disimpan.'); setConfig((old) => ({ ...old, [node]: { ...old[node], [field]: e.target.value } })); }}>
          <option value="">Pilih</option>
          {FIELDS[field].options.map((o) => <option key={o}>{o}</option>)}
        </select>
      </label>)}
    </fieldset>)}</div>
    <div className="config-actions"><button type="button" className="config-save" disabled={busy} onClick={save}>{busy ? 'Menyimpan…' : 'Simpan konfigurasi'}</button><span className="muted" role="status">{message}</span></div>
  </section>;
}
