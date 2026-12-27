import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const experimentId = req.nextUrl.searchParams.get('experiment')?.trim();
  if (!experimentId || experimentId.length > 200) {
    return NextResponse.json({ error: 'Parameter experiment wajib diisi.' }, { status: 400 });
  }
  const after = Number(req.nextUrl.searchParams.get('after')) || 0; // hanya baris baru
  const samples = [];
  let last = after;
  for (;;) {
    const { data, error } = await supabase
      .from('rssi_samples')
      .select('id,node,sequence,peer_message,rssi_dbm,snr_db,crc_status,latitude,longitude,speed_kmh,gps_time,received_at')
      .eq('experiment_id', experimentId)
      .gt('id', last)
      .order('id', { ascending: true })
      .limit(1000);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data?.length) break;
    samples.push(...data);
    last = data[data.length - 1].id;
    if (data.length < 1000) break;
  }
  return NextResponse.json({ samples }, { headers: { 'Cache-Control': 'no-store' } });
}
