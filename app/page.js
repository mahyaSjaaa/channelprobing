"use client";
import { useEffect, useRef, useState } from "react";
import { rpc, rp, ket, judul } from "./supabase";
import DaftarRun from "./rssi";

const MENU = [["saldo", "◎", "Saldo"], ["isi", "⚡", "Isi saldo"], ["rssi", "≋", "Data RSSI"], ["riwayat", "↺", "Riwayat"]];

export default function Page() {
  const [vid, setVid] = useState(null);
  const [menu, setMenu] = useState("saldo");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(null);
  const [nominal, setNominal] = useState("");
  const lastId = useRef(0);
  const dialog = useRef(null);

  useEffect(() => {
    if (pop && !dialog.current.open) dialog.current.showModal();
  }, [pop]);

  const [jam, setJam] = useState("");
  useEffect(() => {
    const tik = () => setJam(new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }));
    tik();
    const t = setInterval(tik, 1000);
    return () => clearInterval(t);
  }, []);

  // cek transaksi baru tiap 3 detik
  useEffect(() => {
    if (!vid) return;
    let aktif = true;
    let timer;
    async function pantau() {
      try {
        const d = await rpc("dashboard_data", { p_vid: vid });
        if (!aktif) return;
        if (!d) throw new Error("VID tidak terdaftar.");
        setData(d);
        setError("");
        const baru = d.log[0];
        if (baru && baru.id > lastId.current) {
          lastId.current = baru.id;
          setPop({
            ok: baru.status === "BERHASIL",
            judul: judul(baru),
            isi: `${ket(baru)}. Sisa saldo ${rp(d.saldo)}.`,
          });
        }
      } catch (e) {
        if (aktif) setError("Gagal memperbarui: " + e.message);
      }
      if (aktif) timer = setTimeout(pantau, 3000);
    }
    timer = setTimeout(pantau, 3000);
    return () => {
      aktif = false;
      clearTimeout(timer);
    };
  }, [vid]);

  async function masuk(e) {
    e.preventDefault();
    const v = new FormData(e.target).get("vid").trim().toUpperCase();
    setBusy(true);
    setError("");
    try {
      const d = await rpc("dashboard_data", { p_vid: v });
      if (!d) throw new Error("VID tidak terdaftar.");
      lastId.current = d.log[0]?.id ?? 0; // transaksi lama tidak memunculkan pop-up
      setData(d);
      setVid(v);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function tambah(e) {
    e.preventDefault();
    const n = Number(nominal);
    setBusy(true);
    try {
      const h = await rpc("isi_saldo", { p_vid: vid, p_nominal: n });
      if (h.status !== "SUCCESS") throw new Error(h.reason);
      setData((d) => ({ ...d, saldo: h.saldo }));
      setNominal("");
      setPop({ ok: true, judul: "Saldo ditambahkan", isi: `${rp(n)} masuk. Saldo sekarang ${rp(h.saldo)}.` });
    } catch (err) {
      setPop({ ok: false, judul: "Tambah saldo gagal", isi: err.message });
    }
    setBusy(false);
  }

  function keluar() {
    setVid(null);
    setMenu("saldo");
    setData(null);
    setPop(null);
    setError("");
  }

  return (
    <main>
      {!vid ? (
        <form className="masuk" onSubmit={masuk}>
          <section>
            <h1>Saldo tol kendaraan</h1>
            <label>
              Masukkan VID
              <input name="vid" maxLength={6} pattern="[A-Za-z]{3}[0-9]{3}" placeholder="VEH002" required />
            </label>
            <button disabled={busy}>Masuk</button>
          </section>
        </form>
      ) : (
        <div className="kokpit">
          <header>
            <span className="jam">{jam}</span>
            <span><i className={error ? "titik putus" : "titik"} />{error ? "Terputus" : "Terhubung"}</span>
            <span>{data.vid}, kelas {data.kelas}</span>
            <button className="kecil" onClick={keluar}>Ganti VID</button>
          </header>
          <nav>
            {MENU.map(([id, ikon, label]) => (
              <button key={id} className={menu === id ? "aktif" : ""} aria-current={menu === id} onClick={() => setMenu(id)}>
                <i aria-hidden="true">{ikon}</i>{label}
              </button>
            ))}
          </nav>
          <div className="layar">
            {menu === "saldo" && (
              <div className="hero">
                <div className="cincin"><span>Sisa saldo</span><b>{rp(data.saldo)}</b><span>Kelas {data.kelas}</span></div>
                <div className="jalan" aria-hidden="true" />
              </div>
            )}
            {menu === "isi" && (
              <div className="panel tengah">
                <h2>Isi saldo, saat ini {rp(data.saldo)}</h2>
                <div className="pilihan">
                  {[20000, 50000, 100000, 200000].map((n) => (
                    <button key={n} type="button" className={nominal === String(n) ? "aktif" : ""} onClick={() => setNominal(String(n))}>{rp(n)}</button>
                  ))}
                </div>
                <form onSubmit={tambah}>
                  <input name="nominal" type="number" min={1000} max={10000000} step={1000} placeholder="Nominal lain"
                    value={nominal} onChange={(e) => setNominal(e.target.value)} required />
                  <button className="utama" disabled={busy}>Tambah saldo</button>
                </form>
              </div>
            )}
            {menu === "rssi" && <DaftarRun vid={vid} />}
            {menu === "riwayat" && (
              <div className="panel gulir">
                <h2>Riwayat transaksi</h2>
                {data.log.length === 0 && <p>Belum ada transaksi.</p>}
                <ul>
                  {data.log.map((x) => (
                    <li key={x.id}>
                      <strong className={x.status}>{judul(x)}</strong>
                      <small>{x.tanggal} {x.jam} WIB, {ket(x)}</small>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
      <p id="err" role="alert">{error}</p>
      <dialog ref={dialog} className={pop?.ok ? "BERHASIL" : "GAGAL"} onClose={() => setPop(null)}>
        <h2>{pop?.judul}</h2>
        <p>{pop?.isi}</p>
        <form method="dialog">
          <button>Tutup</button>
        </form>
      </dialog>
    </main>
  );
}
