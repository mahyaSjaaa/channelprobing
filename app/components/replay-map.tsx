'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatWib, gpsEpoch } from '@/lib/time';

type Node = 'alice' | 'bob' | 'eve';
type Sample = { id: number; node: Node; sequence: number; peer_message: string | null; rssi_dbm: number;
  snr_db: number | null; crc_status: string | null; latitude: number | null; longitude: number | null;
  speed_kmh: number | null; gps_time: string | null; received_at: string };
type Point = Sample & { at: number };
const NODES: Node[] = ['alice', 'bob', 'eve'];
const COLOR: Record<Node, string> = { alice: '#2563eb', bob: '#c76a20', eve: '#168451' };
const SIDE = { alice: 'left', bob: 'right', eve: 'top' } as const;
const STALE_MS = 3000;
const hasPos = (p: Point) => p.latitude != null && p.longitude != null;

export default function ReplayMap({ experimentId }: { experimentId: string }) {
  const [points, setPoints] = useState<Point[]>([]);
  const [error, setError] = useState('');
  const [frame, setFrame] = useState<number | null>(null); // null = ikuti data terbaru
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: typeof Leaflet; map: Leaflet.Map; layer: Leaflet.LayerGroup; fitted: boolean } | null>(null);

  useEffect(() => {
    let stopped = false, lastId = 0, timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const res = await fetch(`/api/track?experiment=${encodeURIComponent(experimentId)}&after=${lastId}`, { cache: 'no-store' });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? res.statusText);
        if (stopped) return;
        const fresh: Sample[] = body.samples;
        if (fresh.length) {
          lastId = fresh[fresh.length - 1].id;
          // Waktu GPS dipakai bila ada agar node selaras walau jam komputernya berbeda.
          setPoints((old) => [...old, ...fresh.map((s) => ({ ...s, at: gpsEpoch(s.gps_time, s.received_at) ?? Date.parse(s.received_at) }))]);
        }
        setError('');
      } catch (e) {
        if (!stopped) setError(e instanceof Error ? e.message : 'Gagal memuat data peta.');
      }
      if (!stopped) timer = setTimeout(load, 5000);
    };
    load();
    return () => { stopped = true; clearTimeout(timer); };
  }, [experimentId]);

  // Satu frame per detik yang punya data, jadi jeda panjang antar sesi terlewati.
  const { sorted, frames } = useMemo(() => {
    const sorted = [...points].sort((a, b) => a.at - b.at);
    return { sorted, frames: [...new Set(sorted.map((p) => Math.floor(p.at / 1000)))] };
  }, [points]);
  const index = Math.min(frame ?? frames.length - 1, frames.length - 1);
  const now = index >= 0 ? frames[index] * 1000 + 999 : 0;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setFrame((f) => Math.min((f ?? 0) + 1, frames.length - 1)), 1000 / rate);
    return () => clearInterval(timer);
  }, [playing, rate, frames.length]);
  useEffect(() => { if (playing && index >= frames.length - 1) setPlaying(false); }, [playing, index, frames.length]);

  const state = useMemo(() => NODES.map((node) => {
    const seen = sorted.filter((p) => p.node === node && p.at <= now);
    const last = seen[seen.length - 1];
    const trail = seen.filter(hasPos);
    // Eve mendengar dua pengirim, jadi tampilkan sampel terakhir dari masing-masing.
    const heard = (node === 'eve' ? ['ALICE', 'BOB'] : [null])
      .map((peer) => [...seen].reverse().find((p) => !peer || p.peer_message === peer))
      .filter((p): p is Point => !!p);
    return { node, last, trail, heard };
  }), [sorted, now]);

  useEffect(() => {
    let cancelled = false;
    import('leaflet').then((mod) => {
      const L = (mod.default ?? mod) as typeof Leaflet;
      if (cancelled || !box.current) return;
      const m = L.map(box.current).setView([-7.2575, 112.7521], 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m);
      map.current = { L, map: m, layer: L.layerGroup().addTo(m), fitted: false };
      setReady(true);
    });
    return () => { cancelled = true; map.current?.map.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const ctx = map.current;
    if (!ctx) return;
    const { L, layer } = ctx;
    layer.clearLayers();
    for (const { node, trail } of state) {
      const last = trail[trail.length - 1];
      if (!last) continue;
      const stale = now - last.at > STALE_MS;
      const at: [number, number] = [last.latitude!, last.longitude!];
      L.polyline(trail.map((p) => [p.latitude!, p.longitude!] as [number, number]), { color: COLOR[node], weight: 3, opacity: 0.6 }).addTo(layer);
      const speed = last.speed_kmh != null && !stale ? `${last.speed_kmh.toFixed(1)} km/jam` : '– km/jam';
      L.circleMarker(at, { radius: 8, color: '#fff', weight: 2, fillColor: COLOR[node], fillOpacity: stale ? 0.4 : 1 })
        .bindTooltip(`<b style="color:${COLOR[node]}">${node.toUpperCase()}</b> ${speed}`, { permanent: true, direction: SIDE[node] })
        .addTo(layer);
    }
    const all = sorted.filter(hasPos).map((p) => [p.latitude!, p.longitude!] as [number, number]);
    if (!ctx.fitted && all.length) { ctx.map.fitBounds(all, { padding: [50, 50], maxZoom: 18 }); ctx.fitted = true; }
  }, [state, ready, sorted, now]);

  const toggle = () => {
    if (!playing && index >= frames.length - 1) setFrame(0);
    else if (frame === null) setFrame(index);
    setPlaying(!playing);
  };
  const noGps = points.length > 0 && !points.some(hasPos);

  return <section className="panel chart-panel">
    <div className="panel-heading"><h2>Peta pergerakan node</h2><span className="muted">{index >= 0 ? formatWib(now) : 'Belum ada data'}</span></div>
    {error && <div className="alert">{error}</div>}
    {noGps && <div className="alert">Belum ada data lokasi pada eksperimen ini. Pastikan GPS node sudah fix.</div>}
    <div ref={box} className="replay-map" />
    <div className="replay-controls">
      <button type="button" onClick={toggle} disabled={frames.length < 2}>{playing ? 'Jeda' : 'Putar'}</button>
      <input type="range" aria-label="Waktu replay" min={0} max={Math.max(frames.length - 1, 0)} value={Math.max(index, 0)}
        onChange={(e) => { setPlaying(false); setFrame(Number(e.target.value)); }} />
      <select aria-label="Kecepatan replay" value={rate} onChange={(e) => setRate(Number(e.target.value))}>
        {[1, 2, 5, 10].map((r) => <option key={r} value={r}>{r}×</option>)}
      </select>
      <button type="button" onClick={() => { setPlaying(false); setFrame(null); }} disabled={frame === null}>Terbaru</button>
    </div>
    <div className="agent-grid">{state.map(({ node, heard, last }) => <div className="agent-card" key={node}>
      <strong style={{ color: COLOR[node] }}>{node.toUpperCase()}</strong>
      {!last && <small>Belum ada paket diterima</small>}
      {heard.map((p) => <small key={p.id}>Seq {p.sequence}{node === 'eve' ? ` dari ${p.peer_message}` : ''}: RSSI {p.rssi_dbm} dBm, SNR {p.snr_db ?? '-'} dB, CRC {p.crc_status ?? '-'}</small>)}
      {last && <small>{now - last.at > STALE_MS ? `Tidak ada paket sejak ${Math.round((now - last.at) / 1000)} detik` : hasPos(last) ? `${last.latitude!.toFixed(6)}, ${last.longitude!.toFixed(6)}` : 'Tanpa data GPS'}</small>}
    </div>)}</div>
  </section>;
}
