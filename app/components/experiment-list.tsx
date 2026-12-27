'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatWib } from '@/lib/time';
import { describeNode, NODES, type NodeConfig } from '@/lib/node-config';

type Experiment = { id: string; radio: string; frequency_hz: number; created_at: string; node_config?: NodeConfig | null };
const byName = (a: Experiment, b: Experiment) => a.id.localeCompare(b.id, 'id', { numeric: true, sensitivity: 'base' });
const byTime = (a: Experiment, b: Experiment) => Date.parse(a.created_at) - Date.parse(b.created_at);
const SORTS = {
  newest: { label: 'Terbaru ke terlama', compare: (a: Experiment, b: Experiment) => byTime(b, a) },
  oldest: { label: 'Terlama ke terbaru', compare: byTime },
  az: { label: 'Nama A–Z', compare: byName },
  za: { label: 'Nama Z–A', compare: (a: Experiment, b: Experiment) => byName(b, a) },
};

export default function ExperimentList({ experiments, activeId }: { experiments: Experiment[]; activeId: string }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<keyof typeof SORTS>('newest');
  const [deleting, setDeleting] = useState('');
  const [error, setError] = useState('');
  const shown = experiments.filter((e) => e.id.toLowerCase().includes(query.trim().toLowerCase())).sort(SORTS[sort].compare);

  async function remove(id: string) {
    if (!window.confirm(`Hapus eksperimen "${id}" beserta semua datanya? Data yang sudah dihapus tidak bisa dikembalikan.`)) return;
    setDeleting(id); setError('');
    try {
      const url = `/api/experiments?id=${encodeURIComponent(id)}`;
      let res = await fetch(url, { method: 'DELETE' });
      if (res.status === 409) {
        const { error } = await res.json();
        if (!window.confirm(`${error} Sebaiknya Stop dulu. Tetap hapus?`)) return;
        res = await fetch(`${url}&force=1`, { method: 'DELETE' });
      }
      if (!res.ok) throw new Error((await res.json()).error);
      if (id === activeId) router.push('/');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal menghapus eksperimen.');
    } finally {
      setDeleting('');
    }
  }

  return <section className="panel experiments-panel">
    <div className="panel-heading"><h2>Daftar Eksperimen</h2><span className="muted">{shown.length} dari {experiments.length}</span></div>
    <div className="experiment-tools">
      <input type="search" className="experiment-input" aria-label="Cari nama eksperimen" placeholder="Cari nama eksperimen" value={query} onChange={(e) => setQuery(e.target.value)} />
      <select className="experiment-input" aria-label="Urutkan eksperimen" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
        {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
      </select>
    </div>
    {error && <div className="alert">{error}</div>}
    <div className="experiment-list">
      {shown.map((e) => <div className="experiment-item" key={e.id}>
        <Link className={`experiment-row ${e.id === activeId ? 'selected' : ''}`} href={`/?experiment=${encodeURIComponent(e.id)}`}>
          <span><strong>{e.id}</strong><small>{(e.frequency_hz / 1e6).toFixed(1)} MHz</small>
            {NODES.map((node) => <span className="experiment-config" key={node}><b>{node.toUpperCase()}</b>: {describeNode(e.node_config, node) || 'belum diisi'}</span>)}</span>
          <span className="muted">Dibuat {formatWib(e.created_at)}</span>
        </Link>
        <button type="button" className="delete-button" disabled={!!deleting} onClick={() => remove(e.id)} aria-label={`Hapus ${e.id}`}>{deleting === e.id ? 'Menghapus…' : 'Hapus'}</button>
      </div>)}
      {!shown.length && <p className="muted">Tidak ada eksperimen dengan nama itu.</p>}
    </div>
  </section>;
}
