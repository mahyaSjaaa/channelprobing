const os = require("os");

// izinkan HP / monitor di jaringan yang sama membuka server dev (IP komputer dideteksi otomatis)
const ipLokal = Object.values(os.networkInterfaces())
  .flat()
  .filter((n) => n && n.family === "IPv4" && !n.internal)
  .map((n) => n.address);

module.exports = { allowedDevOrigins: ipLokal };
