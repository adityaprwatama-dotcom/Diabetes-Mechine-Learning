/* HealthCheck / CETAK / SIMPAN PDF: lembar A4 hasil pemeriksaan (tombol Cetak di Hasil dan Riwayat).
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
  /* ---------- cetak / simpan PDF ("bawa ke dokter") ---------- */
  // Lembar cetak diisi ke #lembarCetak lalu window.print(). Saat mencetak, CSS @media print hanya menampilkan lembar ini.
  // Hanya tampilan: angka skor/label sama persis dengan dari API atau database.
  const IKON_CETAK = '<svg class="ikon-cetak" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3.5h10V8"/><rect x="3.5" y="8" width="17" height="8.5" rx="2"/><path d="M7 14h10v6.5H7z"/></svg>';
  const teksPilihan = (nama, nilai) => {
    const o = [...$$(`#riskForm [name="${nama}"] option`)].find(x => x.value === String(nilai));
    return o ? o.textContent : (nilai ?? "-");
  };
  // Desimal pakai titik, sama dengan tampilan website dan isian form (contoh 30.5).
  const angka = (v, des = 1) => (v === undefined || v === null || v === "" || isNaN(+v) ? "-" : String(Math.round(+v * 10 ** des) / 10 ** des));
  let hasilTerakhir = null;   // hasil Cek Risiko yang sedang tampil (untuk tombol cetak di kartu hasil)

  function cetak({ waktu, input = {}, berat, tinggi, skor, label, faktor, rekomendasi, disclaimer, dariRiwayat }) {
    const p = Math.max(0, Math.min(100, +skor * 100)), tinggiRisiko = label === "Risiko tinggi";
    const ya = v => (+v === 1 ? "Ya" : +v === 0 ? "Tidak" : "-");
    const baris = [
      ["Jenis kelamin", teksPilihan("gender", input.gender)],
      ["Usia", input.age != null ? `${angka(input.age, 0)} tahun` : "-"],
      ...(berat ? [["Berat badan", `${angka(berat)} kg`]] : []),
      ...(tinggi ? [["Tinggi badan", `${angka(tinggi)} cm`]] : []),
      ["Indeks Massa Tubuh (BMI)", angka(input.bmi)],
      ["Kadar gula darah", input.blood_glucose_level != null ? `${angka(input.blood_glucose_level)} mg/dL` : "-"],
      ["Riwayat hipertensi", ya(input.hypertension)],
      ["Riwayat penyakit jantung", ya(input.heart_disease)],
      ["Riwayat merokok", teksPilihan("smoking_history", input.smoking_history)],
    ];
    const daftar = (judul, isi, tag) => isi?.length ? `<section><h3>${judul}</h3><${tag}>${isi.map(t => `<li>${esc(t)}</li>`).join("")}</${tag}></section>` : "";
    const dicetak = new Date().toLocaleString("id-ID", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
    $("#lembarCetak").innerHTML = `
      <header><div class="lc-merek"><span>✚</span><div><b>HealthCheck</b><small>Hasil skrining awal risiko diabetes</small></div></div>
        <div class="lc-meta"><span>Nama</span><b>${esc(akun?.nama || "-")}</b><span>Waktu pemeriksaan</span><b>${esc(waktu)}</b></div></header>
      <section class="lc-hasil ${tinggiRisiko ? "tinggi" : "rendah"}"><div><small>Hasil</small><b>${esc(label)}</b></div>
        <div><small>Skor risiko model</small><b>${p.toFixed(1)}%</b></div></section>
      <p class="lc-kecil">Skor risiko model bukan peluang pasti seseorang menderita diabetes.</p>
      <section><h3>Data yang diisi</h3><table>${baris.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</table></section>
      ${daftar("Faktor yang paling menaikkan skor", (faktor || []).map(f => f.teks), "ol")}
      ${daftar("Rekomendasi umum", rekomendasi, "ul")}
      ${dariRiwayat ? '<p class="lc-kecil">Dicetak dari Riwayat. Faktor dan rekomendasi hanya tersedia pada cetakan langsung setelah pemeriksaan, karena yang disimpan di database hanya data isian, skor, dan hasil.</p>' : ""}
      <div class="lc-disclaimer"><b>Bukan diagnosis.</b> ${esc(disclaimer || "Hasil ini merupakan skrining awal, bukan diagnosis medis. Konsultasikan dengan dokter dan lakukan pemeriksaan laboratorium untuk memastikan.")}</div>
      <footer>Dicetak dari HealthCheck pada ${esc(dicetak)} · Proyek edukasi (Projek Akhir III), bukan layanan kesehatan resmi.</footer>`;
    const judulLama = document.title;
    document.title = `HealthCheck_hasil_${String(waktu).slice(0, 10).replace(/[^0-9-]/g, "") || "cek"}`;   // nama file PDF bawaan
    document.body.classList.add("mencetak");   // aturan @media print hanya berlaku saat tombol Cetak dipakai (bukan Ctrl+P biasa)
    addEventListener("afterprint", () => { document.title = judulLama; document.body.classList.remove("mencetak"); }, { once: true });
    window.print();
  }

  $("#clearHistory").addEventListener("click", async () => {
    if (!confirm("Hapus seluruh riwayat pemeriksaan di akun Anda (database)?")) return;
    try { await panggil("/riwayat", { method: "DELETE" }); toast("Riwayat Anda sudah dihapus dari database."); }
    catch (ex) { toast(pesanKoneksi(ex), "galat"); }
    muatRiwayat();
  });

