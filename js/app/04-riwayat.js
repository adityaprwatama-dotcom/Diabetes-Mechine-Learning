/* HealthCheck / HALAMAN RIWAYAT: tabel riwayat, grafik tren skor, isi Profil, memuat riwayat dari API.
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
  /* ---------- riwayat ---------- */
  const pill = label => `<span class="pill ${label === "Risiko tinggi" ? "high" : "low"}">${esc(label)}</span>`;

  // Tampilan kosong yang ramah: ikon, penjelasan, dan tombol menuju Cek Risiko.
  const RIWAYAT_KOSONG = `<tr><td colspan="5" class="empty"><div class="kosong">
    <span class="kosong-ikon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V3h6v1"/><path d="M8.5 11h7M8.5 15h4.5"/></svg></span>
    <b>Belum ada riwayat pemeriksaan</b>
    <p>Setelah Anda melakukan Cek Risiko, hasilnya disimpan di database pada akun Anda dan tampil di sini.</p>
    <button type="button" class="btn primary small" data-ke-cek>Mulai cek risiko →</button></div></td></tr>`;

  // Kerangka abu-abu (skeleton) selama data dimuat.
  const kerangka = (kolom, baris) => Array.from({ length: baris }, () =>
    `<tr class="kerangka-baris" aria-hidden="true">${Array.from({ length: kolom }, (_, i) => `<td><span class="kerangka" style="width:${[70, 45, 55, 35, 60, 40, 50][i % 7]}%"></span></td>`).join("")}</tr>`).join("");

  let riwayatDimuat = false;   // sudah pernah berhasil dimuat sejak masuk? (direset saat keluar)

  /* ---------- grafik tren skor (halaman Riwayat) ---------- */
  // Satu garis (skor risiko model per pemeriksaan, urut waktu). Titik: lingkaran = Risiko rendah, belah ketupat = Risiko tinggi
  // (bentuk berbeda supaya tidak hanya mengandalkan warna). Sorot/tab + panah kiri-kanan untuk membaca tiap titik; data lengkap di tabel.
  let riwayatTerakhir = [];
  const NS = "http://www.w3.org/2000/svg";
  const svgEl = (tag, attr = {}) => { const e = document.createElementNS(NS, tag); for (const k in attr) e.setAttribute(k, attr[k]); return e; };
  const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const tanggalPendek = w => { const [y, m, d] = String(w).split(" ")[0].split("-"); return d ? `${+d} ${BULAN[+m - 1] || m}` : String(w); };
  const persen = p => Math.round(p * 100) + "%";

  function gambarTren() {
    const data = riwayatTerakhir.slice(0, 20).reverse();   // API mengirim terbaru dulu; grafik dari lama ke baru
    const panel = $("#trenPanel"), wadah = $("#trenGrafik");
    panel.hidden = data.length < 2;
    wadah.textContent = "";
    if (panel.hidden || !wadah.clientWidth) return;   // halaman belum terlihat: digambar saat Riwayat dibuka

    const W = wadah.clientWidth, H = 210, k = { l: 42, r: 18, t: 16, b: 30 };
    const n = data.length, lebar = W - k.l - k.r, tinggi = H - k.t - k.b;
    const x = i => k.l + (i * lebar) / (n - 1);
    const y = v => k.t + tinggi * (1 - v);
    const awal = data[0], akhir = data[n - 1];
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: "tren-svg", role: "img", tabindex: "0" });
    svg.setAttribute("aria-label", `Grafik tren skor risiko model untuk ${n} pemeriksaan, dari ${persen(awal.probability)} (${awal.date}) sampai ${persen(akhir.probability)} (${akhir.date}). Tekan panah kiri atau kanan untuk membaca tiap titik. Data lengkap ada di tabel di bawah.`);

    [0, 0.25, 0.5, 0.75, 1].forEach(v => {   // garis bantu samar + label sumbu Y
      svg.appendChild(svgEl("line", { x1: k.l, x2: W - k.r, y1: y(v), y2: y(v), class: v === 0 ? "tren-dasar" : "tren-grid" }));
      const t = svgEl("text", { x: k.l - 8, y: y(v) + 4, "text-anchor": "end", class: "tren-sumbu" }); t.textContent = v * 100 + "%"; svg.appendChild(t);
    });
    (n > 6 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1]).forEach(i => {   // label tanggal: awal, (tengah), akhir
      const t = svgEl("text", { x: x(i), y: H - 8, "text-anchor": i === 0 ? "start" : i === n - 1 ? "end" : "middle", class: "tren-sumbu" });
      t.textContent = tanggalPendek(data[i].date); svg.appendChild(t);
    });
    svg.appendChild(svgEl("path", { d: data.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(r.probability).toFixed(1)}`).join(" "), class: "tren-garis" }));
    const silang = svgEl("line", { y1: k.t, y2: k.t + tinggi, class: "tren-silang", visibility: "hidden" });
    svg.appendChild(silang);
    const titik = data.map((r, i) => {
      const cx = x(i), cy = y(r.probability);
      const el = r.label === "Risiko tinggi"
        ? svgEl("path", { d: `M${cx} ${cy - 6}L${cx + 6} ${cy}L${cx} ${cy + 6}L${cx - 6} ${cy}Z`, class: "tren-titik tren-titik-tinggi" })
        : svgEl("circle", { cx, cy, r: 4.5, class: "tren-titik tren-titik-rendah" });
      svg.appendChild(el); return el;
    });
    // Label langsung hanya untuk nilai terakhir (bukan di setiap titik)
    const yAkhir = y(akhir.probability), lbl = svgEl("text", { x: x(n - 1) - 10, y: yAkhir < k.t + 18 ? yAkhir + 20 : yAkhir - 11, "text-anchor": "end", class: "tren-nilai" });
    lbl.textContent = persen(akhir.probability); svg.appendChild(lbl);

    const tip = document.createElement("div"), tipNilai = document.createElement("b"), tipKet = document.createElement("span");
    tip.className = "tren-tip"; tip.hidden = true; tip.append(tipNilai, tipKet);
    let pilih = -1;
    const tunjuk = i => {
      titik.forEach((t, j) => t.classList.toggle("aktif", j === i));
      pilih = i;
      if (i < 0) { tip.hidden = true; silang.setAttribute("visibility", "hidden"); return; }
      const r = data[i];
      silang.setAttribute("x1", x(i)); silang.setAttribute("x2", x(i)); silang.setAttribute("visibility", "visible");
      tipNilai.textContent = persen(r.probability);
      tipKet.textContent = `${r.label} · ${r.date}`;
      tip.hidden = false;
      tip.style.left = Math.min(Math.max(x(i), 90), W - 90) + "px";
      tip.style.top = y(r.probability) + "px";
      tip.classList.toggle("bawah", y(r.probability) < 70);
    };
    const area = svgEl("rect", { x: k.l - 14, y: 0, width: lebar + 28, height: H, class: "tren-area" });
    area.addEventListener("pointermove", e => {
      const b = svg.getBoundingClientRect(), px = (e.clientX - b.left) * (W / b.width);
      tunjuk(Math.max(0, Math.min(n - 1, Math.round(((px - k.l) / lebar) * (n - 1)))));
    });
    area.addEventListener("pointerleave", () => { if (document.activeElement !== svg) tunjuk(-1); });
    svg.addEventListener("focus", () => tunjuk(n - 1));
    svg.addEventListener("blur", () => tunjuk(-1));
    svg.addEventListener("keydown", e => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        tunjuk(Math.max(0, Math.min(n - 1, (pilih < 0 ? n - 1 : pilih) + (e.key === "ArrowRight" ? 1 : -1))));
      } else if (e.key === "Escape") tunjuk(-1);
    });
    svg.appendChild(area);
    wadah.append(svg, tip);
  }
  let tundaTren;
  addEventListener("resize", () => {
    clearTimeout(tundaTren);
    tundaTren = setTimeout(() => { if ($("#riwayat").classList.contains("active")) gambarTren(); }, 150);
  });

  function tampilkanRiwayat(baris) {
    riwayatTerakhir = baris;
    gambarTren();
    $("#historyBody").innerHTML = baris.length
      ? baris.map((x, i) => `<tr><td>${esc(x.date)}</td><td>${esc(x.age)} tahun</td><td>${pill(x.label)}</td><td>${Math.round(x.probability * 100)}%</td><td class="sel-aksi"><button type="button" class="btn outline small" data-cetak="${i}" aria-label="Cetak hasil pemeriksaan ${esc(x.date)}">${IKON_CETAK}Cetak</button></td></tr>`).join("")
      : RIWAYAT_KOSONG;
    $("#totalChecks").textContent = baris.length;
    isiProfil(baris[0]);
  }

  // Kartu "Profil pengguna" (halaman Profil): data diri dari pemeriksaan terakhir.
  function isiProfil(terakhir) {
    const inp = terakhir?.input || {}, ada = v => v !== undefined && v !== null && v !== "";
    const gender = { Female: "Perempuan", Male: "Laki-laki" }[inp.gender];
    $("#profGender").textContent = gender || "-";
    $("#profUsia").textContent = ada(inp.age) ? `${inp.age} tahun` : "-";
    $("#profBmi").textContent = ada(inp.bmi) ? Number(inp.bmi).toFixed(1) : "-";
    $("#profGula").textContent = ada(inp.blood_glucose_level) ? `${inp.blood_glucose_level} mg/dL` : "-";
    $("#profJumlah").textContent = $("#totalChecks").textContent;
    $("#profTerakhir").textContent = terakhir?.date || "-";
    $("#profCatatan").textContent = terakhir ? "Data diri diambil dari pemeriksaan terakhir Anda." : "Belum ada pemeriksaan. Data diri akan tampil setelah Anda melakukan Cek Risiko.";
  }

  async function muatRiwayat() {
    if (!akun || akun.wajib_ganti_sandi) return tampilkanRiwayat([]);
    // Kerangka hanya saat pertama kali dimuat setelah masuk (supaya tabel tidak berkedip saat dimuat ulang).
    if (!riwayatDimuat) $("#historyBody").innerHTML = kerangka(5, 3);
    try {
      const d = await panggil("/riwayat");
      riwayatDimuat = true;
      tampilkanRiwayat(d.riwayat.map(r => ({ date: r.waktu, age: r.input.age, label: r.label, probability: r.skor, input: r.input })));
    } catch (ex) {
      $("#historyBody").innerHTML = `<tr><td colspan="5" class="empty">${esc(pesanKoneksi(ex))}</td></tr>`;
      if (ex.status === 401) cekSesi();
    }
  }

  $("#historyBody").addEventListener("click", e => {
    if (e.target.closest("[data-ke-cek]")) return page("cek");
    const b = e.target.closest("[data-cetak]"), x = b && riwayatTerakhir[+b.dataset.cetak];
    if (x) cetak({ waktu: x.date, input: x.input, skor: x.probability, label: x.label, dariRiwayat: true });
  });

