/* HealthCheck / MULAI: cek status API lalu cek sesi login. File ini dimuat PALING AKHIR.
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
  /* ---------- status API & mulai ---------- */
  async function cekApi() {
    const el = $("#apiStatus");
    try { const d = await panggil("/health"); el.textContent = "● API terhubung · " + (d.fitur?.length || 7) + " fitur model tersedia"; }
    catch { el.textContent = "● API belum terhubung · jalankan python app.py"; }
  }

  cekApi();
  const awal = location.hash.slice(1);
  cekSesi().then(() => { if (akun) page(awal || "beranda"); });
