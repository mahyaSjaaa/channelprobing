const URL_SB = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY;

export async function rpc(fn, body) {
  if (!URL_SB || !KEY) throw new Error("Isi file .env.local lalu jalankan ulang server.");
  const r = await fetch(`${URL_SB}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Server menolak (${r.status}). Cek publishable key dan SQL.`);
  return r.json();
}

export const rp = (n) => "Rp" + Number(n).toLocaleString("id-ID");

export const ket = (x) =>
  [x.mode.toUpperCase(), x.gate_id, x.biaya != null ? rp(x.biaya) : "", x.keterangan || ""]
    .filter(Boolean)
    .join(", ");

export const status = (x) => (x.status === "BERHASIL" ? "sukses" : "gagal");

// gate masuk = pendaftaran, bukan transaksi
export const judul = (x) => {
  const ok = x.status === "BERHASIL";
  if (x.mode === "entry") return ok ? "Terdaftar" : "Gagal terdaftar";
  return ok ? "Transaksi sukses" : "Transaksi gagal";
};
