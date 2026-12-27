import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { cleanConfig } from '@/lib/node-config';

export const dynamic = 'force-dynamic';

const fail = (error: string, status = 500, extra = {}) => NextResponse.json({ error, ...extra }, { status });

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== 'string' || !body.id || body.id.length > 200) return fail('Parameter id wajib diisi.', 400);
  const { data, error } = await supabase.from('experiments').update({ node_config: cleanConfig(body.config) }).eq('id', body.id).select('id');
  if (error) return fail(error.message);
  if (!data.length) return fail('Eksperimen tidak ditemukan.', 404);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id');
  if (!id || id.length > 200) return fail('Parameter id wajib diisi.', 400);

  if (req.nextUrl.searchParams.get('force') !== '1') {
    const { data, error } = await supabase.from('agent_status').select('role').eq('experiment_id', id).eq('status', 'running');
    if (error) return fail(error.message);
    if (data.length) return fail(`Eksperimen masih berjalan di ${data.map((a) => a.role.toUpperCase()).join(', ')}.`, 409);
  }

  // Sampel dihapus dulu, baru record eksperimennya.
  const samples = await supabase.from('rssi_samples').delete().eq('experiment_id', id);
  if (samples.error) return fail(samples.error.message);
  const experiment = await supabase.from('experiments').delete().eq('id', id);
  if (experiment.error) return fail(experiment.error.message);
  return NextResponse.json({ ok: true });
}
