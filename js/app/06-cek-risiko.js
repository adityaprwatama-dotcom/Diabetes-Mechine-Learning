/* HealthCheck / HALAMAN CEK RISIKO: validasi form, hitung BMI, kirim ke /predict, tampilkan hasil.
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
  /* ---------- form cek risiko ---------- */
  function bmi() {
    const w = +$("#weight").value, h = +$("#height").value / 100;
    if (w > 0 && h > 0) {
      const n = w / (h * h);
      $("#bmiValue").textContent = n.toFixed(1);
      $("#bmiStatus").textContent = n < 18.5 ? "Di bawah rentang normal" : n < 25 ? "Rentang normal" : n < 30 ? "Berat badan berlebih" : "Obesitas";
      return +n.toFixed(2);
    }
    $("#bmiValue").textContent = "—";
    $("#bmiStatus").textContent = "Isi berat & tinggi badan";
    return null;
  }
  $("#weight").addEventListener("input", bmi);
  $("#height").addEventListener("input", bmi);
  $("#riskForm").addEventListener("reset", () => setTimeout(() => { $("#formError").hidden = true; $("#resultPanel").hidden = true; bmi(); }, 0));
  // Sembunyikan hasil lama begitu isian form diubah, supaya hasil tidak tertukar dengan data baru.
  const hideResult = () => { $("#resultPanel").hidden = true; };
  $("#riskForm").addEventListener("input", hideResult);
  $("#riskForm").addEventListener("change", hideResult);

  $("#riskForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, err = $("#formError"), btn = $("#submitBtn");
    err.hidden = true; hideResult();
    if (!form.reportValidity()) return;
    const n = bmi();
    if (n === null) { err.textContent = "Masukkan berat dan tinggi badan untuk menghitung BMI."; err.hidden = false; return; }
    const f = new FormData(form);
    const data = {
      gender: f.get("gender"), age: +f.get("age"), hypertension: +f.get("hypertension"), heart_disease: +f.get("heart_disease"),
      smoking_history: f.get("smoking_history"), bmi: n, blood_glucose_level: +f.get("blood_glucose_level"),
    };
    btn.disabled = true; btn.textContent = "Memproses data..."; btn.classList.add("memuat");
    try {
      const out = await panggil("/predict", { method: "POST", body: data });
      const t = new Date(), dua = v => String(v).padStart(2, "0");
      hasilTerakhir = { waktu: `${t.getFullYear()}-${dua(t.getMonth() + 1)}-${dua(t.getDate())} ${dua(t.getHours())}:${dua(t.getMinutes())}`,
        input: data, berat: +$("#weight").value, tinggi: +$("#height").value, skor: out.probability, label: out.label,
        faktor: out.faktor, rekomendasi: out.rekomendasi, disclaimer: out.disclaimer };
      showResult(out);
      if (out.tersimpan) toast("Hasil disimpan ke riwayat akun Anda (database).");
      muatRiwayat();
      $("#resultPanel").scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (ex) {
      err.textContent = pesanKoneksi(ex); err.hidden = false;
      if (ex.status === 401) cekSesi();   // sesi habis atau akun dinonaktifkan: kembali ke layar login
    } finally {
      btn.disabled = false; btn.textContent = "Proses pemeriksaan →"; btn.classList.remove("memuat");
    }
  });

  // Faktor risiko utama dan rekomendasi (dikirim oleh API: r.faktor dan r.rekomendasi).
  function detail(r) {
    const faktor = Array.isArray(r.faktor) ? r.faktor : [], saran = Array.isArray(r.rekomendasi) ? r.rekomendasi : [];
    const daftarFaktor = faktor.length ? `<ol class="factor-list">${faktor.map(x => `<li>${esc(x.teks)}</li>`).join("")}</ol>` : '<p class="factor-none">Tidak ada faktor yang menonjol menaikkan skor.</p>';
    const daftarSaran = saran.length ? `<div class="result-section"><p class="eyebrow">REKOMENDASI</p><ul class="rec-list">${saran.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
    return `<div class="result-section"><p class="eyebrow">FAKTOR YANG PALING MENAIKKAN SKOR</p>${daftarFaktor}<small class="factor-hint">Dihitung dari model, dibandingkan dengan rata-rata data latih dan dengan kondisi tanpa riwayat penyakit atau merokok.</small></div>${daftarSaran}`;
  }

  // Angka skor naik dari 0 bersamaan dengan batang skor (CSS: jeda 0,25 dtk, durasi 1,1 dtk).
  // Hanya tampilan: angka akhir selalu sama persis dengan skor dari API.
  function hitungNaik(elAngka, akhir) {
    if (!elAngka) return;
    const teksAkhir = akhir.toFixed(1) + "%";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { elAngka.textContent = teksAkhir; return; }
    const jeda = 250, lama = 1100, mulai = performance.now();
    elAngka.textContent = "0.0%";
    const langkah = now => {
      if (!elAngka.isConnected) return;
      const t = Math.min(1, Math.max(0, (now - mulai - jeda) / lama));
      const halus = 1 - Math.pow(1 - t, 3);
      elAngka.textContent = t < 1 ? (akhir * halus).toFixed(1) + "%" : teksAkhir;
      if (t < 1) requestAnimationFrame(langkah);
    };
    requestAnimationFrame(langkah);
  }

  function showResult(r) {
    const high = r.label === "Risiko tinggi", p = Math.max(0, Math.min(100, +r.probability * 100)), el = $("#resultPanel");
    const simpan = r.tersimpan ? "Hasil ini tersimpan di database pada akun Anda." : "Hasil ini belum tersimpan ke database (database tidak terhubung).";
    // Ikon lencana: segitiga peringatan (tinggi) atau centang dalam lingkaran (rendah).
    const ikon = high
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4.5M12 17h.01"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.7"/></svg>';
    const kelas = high ? "high" : "low";
    el.hidden = false;
    el.innerHTML = `<div class="result-top"><span class="result-badge ${kelas}">${ikon}</span><div><p class="eyebrow">HASIL SKRINING AWAL</p><h3>${esc(r.label)}</h3><p>Skor keluaran model: ${p.toFixed(1)}%</p></div></div><div class="scorebar ${kelas}"><div class="scorefill" style="width:${p}%"></div></div><div class="scorecaption"><span>Skor model</span><b class="skor-angka ${kelas}">${p.toFixed(1)}%</b></div>${detail(r)}<p class="save-note" id="saveNote">${esc(simpan)}</p><div class="result-note">${esc(r.disclaimer || "Hasil ini merupakan skrining awal, bukan diagnosis medis. Konsultasikan dengan dokter.")}</div><div class="actions"><button class="btn primary" id="seeHistory">Lihat riwayat →</button><button class="btn outline" type="button" id="cetakHasil">${IKON_CETAK}Cetak / simpan PDF</button><button class="btn outline" id="newCheck">Cek kembali</button></div>`;
    hitungNaik(el.querySelector(".skor-angka"), p);
    $("#cetakHasil").onclick = () => { if (hasilTerakhir) cetak(hasilTerakhir); };
    $("#seeHistory").onclick = () => page("riwayat");
    $("#newCheck").onclick = () => { $("#riskForm").reset(); el.hidden = true; page("cek"); };
  }

