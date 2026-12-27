import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

type Sample = {
  node: 'alice' | 'bob' | 'eve';
  sequence: number;
  rssi_dbm: number;
  peer_message: string | null;
  received_at: string;
  snr_db: number | null;
  crc_status: string | null;
  latitude: number | null;
  longitude: number | null;
  speed_kmh: number | null;
  gps_time: string | null;
};

// Kolom tambahan per node. Urutan kolom lama (sequence, alice, bob, received_at) tidak berubah.
const EXTRA = ['snr_db', 'crc_status', 'latitude', 'longitude', 'speed_kmh', 'gps_time'] as const;

function cell(value: unknown) {
  const text = value === null || value === undefined ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

// Format timestamps consistently as local Indonesian Western Time (WIB).
function formatWib(value: string | null | undefined) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')} WIB`;
}

async function getSamples(experimentId: string, nodeFilter: 'alice-bob' | 'eve') {
  const all: Sample[] = [];
  const size = 1000;

  for (let from = 0; ; from += size) {
    let query = supabase
      .from('rssi_samples')
      .select(`node,sequence,rssi_dbm,peer_message,received_at,${EXTRA.join(',')}`)
      .eq('experiment_id', experimentId)
      .order('id', { ascending: true })
      .range(from, from + size - 1);

    query = nodeFilter === 'eve'
      ? query.eq('node', 'eve')
      : query.in('node', ['alice', 'bob']);

    const { data, error } = await query;
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as unknown as Sample[];
    all.push(...rows);
    if (rows.length < size) break;
  }

  return all;
}

export async function GET(req: NextRequest) {
  const experimentId = req.nextUrl.searchParams.get('experiment')?.trim();
  const type = req.nextUrl.searchParams.get('type') ?? 'alice-bob';

  if (!experimentId || experimentId.length > 200) {
    return NextResponse.json(
      { error: 'Parameter experiment wajib diisi.' },
      { status: 400 },
    );
  }

  if (type !== 'alice-bob' && type !== 'eve') {
    return NextResponse.json(
      { error: 'Parameter type harus alice-bob atau eve.' },
      { status: 400 },
    );
  }

  const { data: experiment, error: experimentError } = await supabase
    .from('experiments')
    .select('id')
    .eq('id', experimentId)
    .maybeSingle();

  if (experimentError) {
    return NextResponse.json({ error: experimentError.message }, { status: 500 });
  }
  if (!experiment) {
    return NextResponse.json({ error: 'Experiment tidak ditemukan.' }, { status: 404 });
  }

  let samples: Sample[];
  try {
    samples = await getSamples(experimentId, type);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal mengambil data RSSI.';
    return NextResponse.json({ error: message }, { status: 500 });
  }

  // Satu baris per sequence. alice/bob = node penerima pada file Alice & Bob,
  // dan = node pengirim yang didengar pada file Eve.
  const grouped = new Map<number, { alice?: Sample; bob?: Sample; timestamps: number[] }>();

  for (const sample of samples) {
    const row = grouped.get(sample.sequence) ?? { timestamps: [] };
    const key = type === 'eve' ? (sample.peer_message ?? '').toLowerCase() : sample.node;
    if (key === 'alice' || key === 'bob') row[key] = sample;
    const time = new Date(sample.received_at).getTime();
    if (Number.isFinite(time)) row.timestamps.push(time);
    grouped.set(sample.sequence, row);
  }

  const sides = ['alice', 'bob'] as const;
  const header = [
    'sequence', 'alice', 'bob', 'received_at',
    ...sides.flatMap((side) => EXTRA.map((field) => `${side}_${field}`)),
  ];

  const lines = [
    header.map(cell).join(','),
    ...[...grouped.entries()]
      .sort(([a], [b]) => a - b)
      .map(([sequence, row]) => {
        // Pakai waktu terima paling awal pada sequence tersebut.
        const receivedAt = row.timestamps.length
          ? formatWib(new Date(Math.min(...row.timestamps)).toISOString())
          : '';

        return [
          sequence, row.alice?.rssi_dbm, row.bob?.rssi_dbm, receivedAt,
          ...sides.flatMap((side) => EXTRA.map((field) => row[side]?.[field])),
        ].map(cell).join(',');
      }),
  ];

  const safeExperimentId = experimentId.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filename = type === 'eve'
    ? `channel_probing_${safeExperimentId}_eve.csv`
    : `channel_probing_${safeExperimentId}_alice_bob.csv`;

  return new NextResponse('\uFEFF' + lines.join('\r\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
