// Semua waktu ditampilkan dalam WIB dengan format yang sama.
export function formatWib(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')} ${part('hour')}:${part('minute')}:${part('second')} WIB`;
}

// gps_time hanya berisi jam UTC (HH:MM:SS.ss); tanggalnya diambil dari received_at.
export function gpsEpoch(gpsTime: string | null | undefined, receivedAt: string) {
  const match = /^(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)$/.exec(gpsTime ?? '');
  const received = new Date(receivedAt);
  if (!match || Number.isNaN(received.getTime())) return null;
  let epoch = Date.UTC(received.getUTCFullYear(), received.getUTCMonth(), received.getUTCDate(),
    Number(match[1]), Number(match[2])) + Math.round(Number(match[3]) * 1000);
  // Koreksi bila GPS dan jam komputer berada di sisi tengah malam yang berbeda.
  if (epoch - received.getTime() > 43_200_000) epoch -= 86_400_000;
  if (received.getTime() - epoch > 43_200_000) epoch += 86_400_000;
  return epoch;
}
