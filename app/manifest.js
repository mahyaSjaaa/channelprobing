export default function manifest() {
  return {
    name: "Saldo tol kendaraan",
    short_name: "Tol EV",
    start_url: "/",
    display: "standalone",
    orientation: "landscape",
    background_color: "#030609",
    theme_color: "#030609",
    icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })),
  };
}
