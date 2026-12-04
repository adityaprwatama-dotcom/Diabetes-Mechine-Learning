/* HealthCheck / DASBOR ADMIN: statistik, grafik 14 hari, donut, daftar pengguna, riwayat pengguna, reset sandi.
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
  /* ---------- dasbor admin ---------- */
  const adminError = t => { $("#adminError").textContent = t; $("#adminError").hidden = !t; };

  async function muatAdmin() {
    if (akun?.peran !== "admin") return;
    adminError("");
    // Kerangka saat pertama dimuat (angka statistik dan grafik lewat CSS #admin.memuat, tabel lewat baris kerangka).
    const pertama = !semuaPengguna.length;
    if (pertama) { $("#admin").classList.add("memuat"); $("#userBody").innerHTML = kerangka(7, 4); }
    try {
      const [s, u, g] = await Promise.all([panggil("/admin/statistik"), panggil("/admin/pengguna"), panggil("/admin/grafik")]);
      semuaPengguna = u.pengguna;
      gambarStatistik(s, u.pengguna, g);
      gambarPengguna();
      gambarGrafik(g);
      if (dipilih && semuaPengguna.some(x => x.id === dipilih)) lihatRiwayat(dipilih);
      else { dipilih = null; $("#adminHistory").hidden = true; }
    } catch (ex) {
      adminError(pesanKoneksi(ex));
      if (pertama) $("#userBody").innerHTML = '<tr><td colspan="7" class="empty">Data pengguna tidak dapat dimuat.</td></tr>';
      if (ex.status === 401 || ex.status === 403) cekSesi();
    } finally {
      $("#admin").classList.remove("memuat");
    }
  }

  /* ---------- Dasbor Admin gaya "Corbel" (hanya tampilan) ----------
     Meniru gaya komponen React Corbel dengan JavaScript biasa: angka menghitung naik, mini grafik di kartu,
     lencana naik/turun, grafik 14 hari dengan "lensa" + tooltip yang meluncur, donut, dan saring status.
     Semua angka berasal dari API yang sama (/admin/statistik, /admin/pengguna, /admin/grafik); tidak ada data contoh.
     Animasi hanya saat pertama dibuka dan mati bila "kurangi gerakan" aktif. */
  const gerakKurang = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const angkaID = n => Math.round(n).toLocaleString("id-ID");
  const adG = { data: [], maks: 1, pin: null, lihat: 0, masuk: true };
  let saring = "semua";   // saring tabel pengguna: "semua", "aktif", "nonaktif"

  function resetGrafikAdmin() {
    adG.data = []; adG.pin = null; adG.masuk = true;
    ["#stPengguna", "#stPemeriksaan", "#stTinggi"].forEach(s => { delete $(s).dataset.nilai; });
  }

  // Angka bergerak dari nilai sebelumnya ke nilai baru. Teks akhir selalu sama dengan data API.
  function hitungKe(el, akhir, format = angkaID, lama = 1100) {
    if (!el) return;
    const dari = Number(el.dataset.nilai ?? 0) || 0;
    el.dataset.nilai = String(akhir);
    if (gerakKurang() || dari === akhir) { el.textContent = format(akhir); return; }
    const mulai = performance.now();
    const langkah = now => {
      if (!el.isConnected || el.dataset.nilai !== String(akhir)) return;
      const t = Math.min(1, (now - mulai) / lama), halus = 1 - Math.pow(1 - t, 3);
      el.textContent = format(t < 1 ? dari + (akhir - dari) * halus : akhir);
      if (t < 1) requestAnimationFrame(langkah);
    };
    requestAnimationFrame(langkah);
  }

  // Lencana naik/turun. naikBaik=false untuk angka yang lebih baik bila turun (risiko tinggi).
  const PANAH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function lencana(el, selisih, naikBaik, teks, ket) {
    if (selisih === null || !Number.isFinite(selisih)) { el.hidden = true; return; }
    const arah = selisih > 0 ? "naik" : selisih < 0 ? "turun" : "tetap";
    const baik = arah === "tetap" ? "" : (arah === "naik") === naikBaik ? " baik" : " buruk";
    el.hidden = false;
    el.className = `ad-delta ${arah}${baik}`;
    el.innerHTML = `<span class="ad-delta-pil">${arah === "tetap" ? "" : PANAH}${esc(teks)}</span><span class="ad-delta-ket">${esc(ket)}</span>`;
  }

  const tanggalPanjang = t => new Date(t + "T00:00:00").toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" });

  // Kartu statistik: angka, lencana dibanding 7 hari sebelumnya, dan mini grafik.
  function gambarStatistik(s, pengguna, g) {
    const masuk = adG.masuk ? " ad-masuk" : "";
    hitungKe($("#stPengguna"), s.pengguna);
    $("#stAktif").textContent = `${s.pengguna_aktif} aktif`;
    hitungKe($("#stPemeriksaan"), s.pemeriksaan);
    $("#stMinggu").textContent = `${s.pemeriksaan_7_hari} dalam 7 hari`;
    hitungKe($("#stTinggi"), s.persen_risiko_tinggi, n => `${+n.toFixed(1)}%`);
    $("#stTinggiN").textContent = `${s.risiko_tinggi} pemeriksaan`;

    const h = g.harian, jml = x => x.rendah + x.tinggi, total = a => a.reduce((t, x) => t + jml(x), 0);
    const akhir7 = h.slice(-7), awal7 = h.slice(-14, -7);
    // Pengguna baru: tanggal daftar (YYYY-MM-DD) dalam 7 hari terakhir menurut tanggal server di grafik.
    const batas = h.length >= 7 ? h[h.length - 7].tanggal : null;
    const baru = batas ? pengguna.filter(p => p.peran === "user" && p.dibuat >= batas).length : null;
    lencana($("#adDeltaPengguna"), baru, true, baru ? `+${baru} baru` : "0 baru", "dalam 7 hari");
    const dPeriksa = awal7.length ? total(akhir7) - total(awal7) : null;
    lencana($("#adDeltaPeriksa"), dPeriksa, true, `${dPeriksa > 0 ? "+" : dPeriksa < 0 ? "−" : "±"}${Math.abs(dPeriksa ?? 0)}`, "vs 7 hari sebelumnya");
    const persen = a => { const n = total(a); return n ? 100 * a.reduce((t, x) => t + x.tinggi, 0) / n : null; };
    const pA = persen(akhir7), pB = persen(awal7), dTinggi = pA === null || pB === null ? null : pA - pB;
    lencana($("#adDeltaTinggi"), dTinggi === null ? null : Math.round(dTinggi * 10) / 10, false,
      `${dTinggi > 0 ? "+" : dTinggi < 0 ? "−" : "±"}${Math.abs(dTinggi ?? 0).toFixed(1)} poin`, "7 hari vs sebelumnya");

    // Mini grafik 1: cincin persen akun aktif.
    const pAktif = s.pengguna ? Math.round(100 * s.pengguna_aktif / s.pengguna) : 0;
    $("#adMiniPengguna").innerHTML = `<span class="ad-cincin${masuk}"><svg viewBox="0 0 44 44"><circle class="jalur" cx="22" cy="22" r="17"/><circle class="isi" cx="22" cy="22" r="17" pathLength="100" style="stroke-dasharray:${pAktif} 100"/></svg><b>${pAktif}%</b></span>`;
    $("#adMiniPengguna").title = `${pAktif}% akun pengguna aktif`;
    // Mini grafik 2: garis jumlah pemeriksaan 14 hari.
    const nilai = h.map(jml), tinggiMaks = Math.max(1, ...nilai);
    const titik = nilai.map((v, i) => [4 + i * (76 / Math.max(1, nilai.length - 1)), 34 - (v / tinggiMaks) * 28]);
    const garis = titik.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    const ujung = titik[titik.length - 1] || [80, 34];
    $("#adMiniPeriksa").innerHTML = nilai.length ? `<svg class="ad-garis${masuk}" viewBox="0 0 84 40"><path class="area" d="${garis} L80 40 L4 40 Z"/><path class="jalur-garis" d="${garis}" pathLength="1"/><circle cx="${ujung[0].toFixed(1)}" cy="${ujung[1].toFixed(1)}" r="3.2"/></svg>` : "";
    // Mini grafik 3: batang jumlah risiko tinggi 7 hari terakhir.
    const tinggi7 = akhir7.map(x => x.tinggi), mT = Math.max(1, ...tinggi7);
    $("#adMiniTinggi").innerHTML = `<span class="ad-batang-mini${masuk}">${tinggi7.map((v, i) => `<i style="--i:${i}"><b style="height:${Math.max(6, 100 * v / mT)}%"${i === tinggi7.length - 1 ? ' class="kini"' : ""}></b></i>`).join("")}</span>`;
  }

  // Tombol kecil di bawah kartu: gulir ke panel yang dimaksud.
  $("#adminStats").addEventListener("click", e => {
    const b = e.target.closest("button[data-ke]");
    if (b) document.getElementById(b.dataset.ke)?.scrollIntoView({ behavior: gerakKurang() ? "auto" : "smooth", block: "start" });
  });

  // Saring status akun (pil yang meluncur, seperti Segmented di Corbel). Hanya menyaring di browser.
  function aturSaring(v) {
    saring = v;
    const tombol = [...$("#adSaring").querySelectorAll("button")];
    const i = Math.max(0, tombol.findIndex(b => b.dataset.saring === v));
    tombol.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.saring === v)));
    $("#adSaring").style.setProperty("--pos", i);
  }
  $("#adSaring").addEventListener("click", e => {
    const b = e.target.closest("button[data-saring]");
    if (!b) return;
    aturSaring(b.dataset.saring);
    gambarPengguna();
  });

  const inisial = nama => String(nama || "?").trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join("") || "?";

  // 2. Tabel pengguna, disaring oleh status (pil) dan kotak cari (nama atau email).
  function gambarPengguna() {
    const kata = $("#cariPengguna").value.trim().toLowerCase();
    const n = { semua: semuaPengguna.length, aktif: semuaPengguna.filter(x => x.aktif).length };
    n.nonaktif = n.semua - n.aktif;
    $$("#adSaring i[data-n]").forEach(i => { i.textContent = n[i.dataset.n]; });
    const daftar = semuaPengguna.filter(x =>
      (saring === "semua" || (saring === "aktif") === !!x.aktif) &&
      (!kata || x.nama.toLowerCase().includes(kata) || x.email.toLowerCase().includes(kata)));
    $("#cariInfo").textContent = kata || saring !== "semua" ? `${daftar.length} dari ${semuaPengguna.length} pengguna` : "";
    $("#userBody").innerHTML = daftar.length ? daftar.map(x => `<tr>
        <td><span class="ad-nama"><span class="ad-av${x.peran === "admin" ? " admin" : ""}" aria-hidden="true">${esc(inisial(x.nama))}</span><span>${esc(x.nama)}</span></span></td><td>${esc(x.email)}</td><td>${x.peran === "admin" ? "Admin" : "Pengguna"}</td>
        <td><span class="ad-status ${x.aktif ? "low" : "high"}"><i aria-hidden="true"></i>${x.aktif ? "Aktif" : "Nonaktif"}</span>${x.wajib_ganti_sandi ? ' <span class="pill wait" title="Masih memakai sandi sementara dari admin">Sandi sementara</span>' : ""}</td>
        <td>${x.jumlah_pemeriksaan}</td><td>${esc(x.terakhir || "-")}</td>
        <td class="aksi"><button class="btn outline small" data-lihat="${x.id}">Riwayat</button>${x.id === akun.id ? "" :
          `<button class="btn outline small ${x.aktif ? "danger" : ""}" data-status="${x.id}" data-aktif="${x.aktif ? 0 : 1}">${x.aktif ? "Nonaktifkan" : "Aktifkan"}</button>`}${x.peran === "user" ?
          `<button class="btn outline small" data-reset="${x.id}">Reset sandi</button><button class="btn outline small danger" data-hapus-akun="${x.id}">Hapus</button>` : ""}</td></tr>`).join("")
      : `<tr><td colspan="7" class="empty">${kata || saring !== "semua" ? "Tidak ada pengguna yang cocok." : "Belum ada pengguna."}</td></tr>`;
  }
  $("#cariPengguna").addEventListener("input", gambarPengguna);

  // 1. Grafik batang 14 hari (rendah + tinggi bertumpuk) dengan lensa dan tooltip yang meluncur,
  //    garis rata-rata, sumbu Y, dan tombol panah keyboard; lalu donut perbandingan hasil.
  function gambarGrafik(g) {
    const h = g.harian, n = h.length, terakhir = n - 1, jml = x => x.rendah + x.tinggi;
    const el = $("#chartHarian");
    if (!n) { el.innerHTML = '<p class="factor-none">Belum ada data.</p>'; gambarRasio(g.total); return; }
    const puncak = Math.max(1, ...h.map(jml));
    const langkah = [1, 2, 3, 5, 10, 15, 20, 25, 50, 100, 200, 250, 500, 1000].find(s => s * 4 >= puncak) ?? Math.ceil(puncak / 4);
    const maks = langkah * 4, rata = h.reduce((t, x) => t + jml(x), 0) / n;
    adG.data = h; adG.maks = maks;
    if (adG.pin === null || adG.pin > terakhir) adG.pin = terakhir;
    const label = x => { const [, b, t] = x.tanggal.split("-"); return `${+t}/${+b}`; };
    el.className = "bar-chart ad-grafik" + (adG.masuk ? " ad-masuk" : "");
    el.innerHTML = `
      <div class="ad-sumbu" aria-hidden="true">${[4, 3, 2, 1, 0].map(k => `<div><span>${langkah * k}</span><i></i></div>`).join("")}</div>
      <div class="ad-plot">
        <div class="ad-rata" style="top:${(100 * (1 - rata / maks)).toFixed(2)}%" aria-hidden="true"><span>rata-rata ${rata.toLocaleString("id-ID", { maximumFractionDigits: 1 })}/hari</span></div>
        <div class="ad-kolom" role="group" aria-label="Pemeriksaan per hari, 14 hari terakhir. Pakai tombol panah kiri dan kanan untuk membaca tiap hari." style="--n:${n}">
          <span class="ad-lensa" aria-hidden="true"></span>
          ${h.map((x, i) => `<button type="button" class="ad-bar${i === terakhir ? " today" : ""}" tabindex="${i === adG.pin ? 0 : -1}" style="--i:${i}"
              aria-label="${esc(tanggalPanjang(x.tanggal))}: ${jml(x)} pemeriksaan, ${x.rendah} risiko rendah, ${x.tinggi} risiko tinggi">
              <span class="ad-batang"><i class="high" style="height:${(100 * x.tinggi / maks).toFixed(2)}%"></i><i class="low" style="height:${(100 * x.rendah / maks).toFixed(2)}%"></i></span>
              <small${i % 2 !== terakhir % 2 ? ' class="genap"' : ""}>${i === terakhir ? "Hari ini" : label(x)}</small></button>`).join("")}
          <div class="ad-tip" aria-hidden="true"></div>
        </div>
      </div>
      <p class="sr-only" aria-live="polite" id="adGrafikBaca"></p>`;
    pasangGrafik();
    sorot(adG.pin, false);
    gambarRasio(g.total);
    adG.masuk = false;
  }

  // Sorot satu hari: lensa dan tooltip meluncur ke kolom itu (transisi CSS).
  function sorot(i, baca = true) {
    const kolom = $("#chartHarian .ad-kolom"), x = adG.data[i];
    if (!kolom || !x) return;
    adG.lihat = i;
    const n = adG.data.length, tot = x.rendah + x.tinggi;
    kolom.style.setProperty("--pos", i);
    kolom.querySelectorAll(".ad-bar").forEach((b, j) => b.classList.toggle("aktif", j === i));
    const tip = kolom.querySelector(".ad-tip");
    tip.innerHTML = `<b>${esc(tanggalPanjang(x.tanggal))}${i === n - 1 ? " · hari ini" : ""}</b>
      <dl><div><dt><i class="low"></i>Risiko rendah</dt><dd>${x.rendah}</dd></div><div><dt><i class="high"></i>Risiko tinggi</dt><dd>${x.tinggi}</dd></div><div class="jml"><dt>Total</dt><dd>${tot}</dd></div></dl>`;
    // Tooltip duduk di atas batang, tetapi tidak pernah keluar dari area grafik.
    const atasBatang = kolom.clientHeight * (1 - tot / adG.maks);
    tip.style.top = `${Math.max(tip.offsetHeight + 4, atasBatang - 10)}px`;
    // Geser mendatar: tooltip condong ke kiri di hari awal dan ke kanan di hari akhir, lalu dijaga tetap di dalam grafik.
    const lebar = kolom.clientWidth, w = tip.offsetWidth, tengah = (i + 0.5) * lebar / n;
    const condong = n > 1 ? 0.08 + (i / (n - 1)) * 0.84 : 0.5;
    tip.style.left = `${Math.max(-30, Math.min(lebar - w, tengah - w * condong))}px`;
    tip.classList.add("tampil");
    if (baca) $("#adGrafikBaca").textContent = `${tanggalPanjang(x.tanggal)}: ${tot} pemeriksaan, ${x.rendah} risiko rendah, ${x.tinggi} risiko tinggi.`;
  }

  function pasangGrafik() {
    const kolom = $("#chartHarian .ad-kolom");
    const tombol = [...kolom.querySelectorAll(".ad-bar")];
    const terdekat = e => {
      const r = kolom.getBoundingClientRect();
      return Math.max(0, Math.min(tombol.length - 1, Math.floor((e.clientX - r.left) / r.width * tombol.length)));
    };
    const pin = i => { adG.pin = i; tombol.forEach((b, j) => { b.tabIndex = j === i ? 0 : -1; }); sorot(i); };
    kolom.addEventListener("pointermove", e => { if (e.pointerType === "mouse") { const i = terdekat(e); if (i !== adG.lihat) sorot(i, false); } });
    kolom.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") sorot(adG.pin, false); });
    kolom.addEventListener("click", e => pin(terdekat(e)));
    tombol.forEach((b, i) => {
      b.addEventListener("focus", () => sorot(i));
      b.addEventListener("keydown", e => {
        const k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tombol.length - 1 }[e.key];
        if (k === undefined || k < 0 || k >= tombol.length) return;
        e.preventDefault(); pin(k); tombol[k].focus();
      });
    });
  }
  // Ukuran grafik berubah (jendela diperkecil, menu HP): hitung ulang posisi tooltip.
  new ResizeObserver(() => { if (adG.data.length && $("#chartHarian .ad-kolom")) sorot(adG.lihat, false); }).observe($("#chartHarian"));

  // Donut perbandingan hasil. Bagian yang disorot tetap terang, yang lain meredup; persen di tengah.
  function gambarRasio(t) {
    const semua = t.rendah + t.tinggi, el = $("#chartRasio");
    if (!semua) { el.innerHTML = '<p class="factor-none">Belum ada pemeriksaan.</p>'; return; }
    const bagian = [{ k: "low", nama: "Risiko rendah", n: t.rendah }, { k: "high", nama: "Risiko tinggi", n: t.tinggi }];
    const celah = t.rendah && t.tinggi ? 1.4 : 0;
    let mulai = 0;
    const seg = bagian.map(b => { const p = 100 * b.n / semua, s = { ...b, p, mulai }; mulai += p; return s; });
    const besar = seg[0].n >= seg[1].n ? seg[0] : seg[1];
    el.innerHTML = `<div class="ad-donat${adG.masuk ? " ad-masuk" : ""}">
      <div class="ad-donat-gbr">
        <svg viewBox="0 0 160 160" role="img" aria-label="Risiko rendah ${seg[0].p.toFixed(1)}%, risiko tinggi ${seg[1].p.toFixed(1)}% dari ${semua} pemeriksaan">
          <circle class="jalur" cx="80" cy="80" r="62"/>
          ${seg.filter(s => s.n).map((s, i) => `<circle class="seg ${s.k}" data-k="${s.k}" cx="80" cy="80" r="62" pathLength="100"
            style="--i:${i};stroke-dasharray:${Math.max(0.01, s.p - celah).toFixed(2)} 100;transform:rotate(${(-90 + (s.mulai + celah / 2) * 3.6).toFixed(2)}deg)"/>`).join("")}
        </svg>
        <div class="ad-donat-tengah" aria-hidden="true"><b></b><small></small></div>
      </div>
      <ul class="ad-donat-daftar">${seg.map(s => `<li><button type="button" data-k="${s.k}" aria-pressed="false"><i class="${s.k}"></i><span>${s.nama}</span><b>${angkaID(s.n)}</b><small>${s.p.toFixed(1)}%</small></button></li>`).join("")}</ul>
      <p class="ad-donat-total">Total <b>${angkaID(semua)}</b> pemeriksaan</p></div>`;
    const wadah = el.querySelector(".ad-donat");
    const fokus = k => {
      const s = seg.find(x => x.k === k) || besar;
      wadah.dataset.fokus = k || "";
      wadah.querySelector(".ad-donat-tengah b").textContent = `${Math.round(s.p)}%`;
      wadah.querySelector(".ad-donat-tengah small").textContent = s.nama;
      wadah.querySelectorAll("button[data-k]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === k)));
    };
    fokus("");
    wadah.querySelectorAll("[data-k]").forEach(x => {
      x.addEventListener("pointerenter", () => fokus(x.dataset.k));
      x.addEventListener("pointerleave", () => fokus(""));
    });
    wadah.querySelectorAll("button[data-k]").forEach(b => {
      b.addEventListener("focus", () => fokus(b.dataset.k));
      b.addEventListener("blur", () => fokus(""));
    });
  }

  async function lihatRiwayat(uid) {
    try {
      const d = await panggil(`/admin/pengguna/${uid}/riwayat`);
      dipilih = uid;
      $("#adminHistory").hidden = false;
      $("#ahJudul").textContent = `Riwayat ${d.pengguna.nama}`;
      $("#ahEmail").textContent = `${d.pengguna.email} · ${d.riwayat.length} pemeriksaan`;
      $("#ahBody").innerHTML = d.riwayat.length ? d.riwayat.map(r => `<tr><td>${esc(r.waktu)}</td><td>${esc(r.input.age)}</td>
        <td>${esc(r.input.blood_glucose_level)} mg/dL</td><td>${esc(r.input.bmi)}</td><td>${pill(r.label)}</td><td>${Math.round(r.skor * 100)}%</td>
        <td><button class="btn outline small danger" data-hapus="${r.id}">Hapus</button></td></tr>`).join("")
        : '<tr><td colspan="7" class="empty">Belum ada riwayat.</td></tr>';
    } catch (ex) { adminError(pesanKoneksi(ex)); }
  }

  $("#userBody").addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.lihat) return lihatRiwayat(+b.dataset.lihat);
    if (b.dataset.reset) {
      const x = semuaPengguna.find(p => p.id === +b.dataset.reset);
      if (!x || !confirm(`Reset kata sandi "${x.nama}" (${x.email})?

Kata sandi lama tidak berlaku lagi. Pastikan yang meminta benar-benar pemilik akun ini.`)) return;
      try {
        const d = await panggil(`/admin/pengguna/${x.id}/reset-sandi`, { method: "POST" });
        $("#ssEmail").textContent = d.email; $("#ssKode").textContent = d.sandi_sementara; $("#ssSalin").textContent = "Salin";
        $("#sandiSementara").hidden = false;
        $("#sandiSementara").scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (ex) { return adminError(pesanKoneksi(ex)); }
      return muatAdmin();
    }
    if (b.dataset.hapusAkun) {
      const x = semuaPengguna.find(p => p.id === +b.dataset.hapusAkun);
      if (!x) return;
      const ketik = prompt(`HAPUS PERMANEN akun "${x.nama}" beserta ${x.jumlah_pemeriksaan} riwayatnya? Tindakan ini tidak bisa dibatalkan.\n\nKetik email pengguna untuk konfirmasi:\n${x.email}`);
      if (ketik === null) return;
      if (ketik.trim().toLowerCase() !== x.email) return adminError("Email yang diketik tidak sama. Akun tidak dihapus.");
      try { await panggil(`/admin/pengguna/${x.id}`, { method: "DELETE", body: { konfirmasi_email: ketik.trim() } }); } catch (ex) { return adminError(pesanKoneksi(ex)); }
      toast(`Akun "${x.nama}" beserta riwayatnya sudah dihapus.`);
      return muatAdmin();
    }
    if (b.dataset.status) {
      const aktif = b.dataset.aktif === "1";
      if (!aktif && !confirm("Nonaktifkan akun ini? Pengguna tidak akan bisa masuk.")) return;
      try { await panggil(`/admin/pengguna/${b.dataset.status}`, { method: "PATCH", body: { aktif } }); toast(aktif ? "Akun diaktifkan kembali." : "Akun dinonaktifkan."); }
      catch (ex) { adminError(pesanKoneksi(ex)); }
      muatAdmin();
    }
  });
  $("#ahBody").addEventListener("click", async e => {
    const b = e.target.closest("button[data-hapus]");
    if (!b || !confirm("Hapus riwayat ini?")) return;
    try { await panggil(`/admin/riwayat/${b.dataset.hapus}`, { method: "DELETE" }); toast("Riwayat dihapus."); } catch (ex) { adminError(pesanKoneksi(ex)); }
    muatAdmin();
  });
  $("#ahHapusSemua").addEventListener("click", async () => {
    if (!dipilih || !confirm("Hapus SEMUA riwayat pengguna ini?")) return;
    try { await panggil(`/admin/pengguna/${dipilih}/riwayat`, { method: "DELETE" }); toast("Semua riwayat pengguna ini sudah dihapus."); } catch (ex) { adminError(pesanKoneksi(ex)); }
    muatAdmin();
  });
  $("#adminRefresh").addEventListener("click", muatAdmin);

  // Kotak sandi sementara: hanya di layar admin, hilang saat ditutup atau keluar.
  function tutupSandiSementara() { $("#sandiSementara").hidden = true; $("#ssKode").textContent = "-"; $("#ssEmail").textContent = "-"; }
  $("#ssTutup").addEventListener("click", tutupSandiSementara);
  $("#ssSalin").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#ssKode").textContent); $("#ssSalin").textContent = "Tersalin ✓"; }
    catch { $("#ssSalin").textContent = "Salin manual"; }
  });

  // 3. Unduh semua riwayat sebagai CSV (file dibuat server, hanya untuk admin).
  $("#unduhCsv").addEventListener("click", async () => {
    const btn = $("#unduhCsv");
    adminError(""); btn.disabled = true; btn.textContent = "Menyiapkan...";
    try {
      const r = await fetch(API + "/admin/ekspor.csv", { credentials: "include" });
      if (!r.ok) { let d = {}; try { d = await r.json(); } catch { /* kosong */ } throw new Error(d.error || "Gagal mengunduh CSV."); }
      const url = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = url; a.download = `riwayat_healthcheck_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("File CSV riwayat sedang diunduh.");
    } catch (ex) { adminError(pesanKoneksi(ex)); }
    finally { btn.disabled = false; btn.textContent = "Unduh CSV"; }
  });

