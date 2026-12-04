/* HealthCheck: layar login, navigasi, form cek risiko, riwayat, dan dasbor admin.
   Wajib login (keputusan 2026-11-06): selama belum masuk, hanya layar login (#gate) yang tampil.
   Riwayat selalu disimpan di database lewat API (cookie sesi, credentials: "include"). */
(() => {
  // Alamat API memakai nama host yang sama dengan halaman (127.0.0.1 atau localhost) agar cookie login terkirim.
  const HOST = ["localhost", "127.0.0.1"].includes(location.hostname) ? location.hostname : "127.0.0.1";
  const API = (window.API_BASE_URL || `http://${HOST}:8000`).replace(/\/$/, "");
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const NAMA_HALAMAN = { beranda: "Beranda", cek: "Cek Risiko", riwayat: "Riwayat", edukasi: "Edukasi", asisten: "Tanya AI", profil: "Profil", akun: "Akun", admin: "Dasbor Admin" };
  let akun = null;   // pengguna yang sedang login, atau null

  let dipilih = null;   // (admin) pengguna yang riwayatnya sedang dibuka
  let semuaPengguna = [];   // (admin) daftar pengguna terakhir dari server, untuk fitur cari

  /* ---------- panggilan API ---------- */
  async function panggil(path, opsi = {}) {
    const r = await fetch(API + path, {
      method: opsi.method || "GET",
      credentials: "include",
      headers: opsi.body ? { "Content-Type": "application/json" } : {},
      body: opsi.body ? JSON.stringify(opsi.body) : undefined,
    });
    let data = {};
    try { data = await r.json(); } catch { /* jawaban kosong */ }
    if (!r.ok) throw Object.assign(new Error(data.error || "Permintaan gagal diproses."), { status: r.status });
    return data;
  }
  const pesanKoneksi = ex => (ex.message || "").includes("Failed to fetch")
    ? "Tidak dapat terhubung ke API. Pastikan python app.py berjalan pada port 8000." : ex.message;

  /* ---------- notifikasi kecil (toast) ---------- */
  // Muncul di pojok kanan bawah (tengah bawah di HP), hilang sendiri; klik untuk menutup. Teks selalu lewat textContent.
  const wadahToast = document.createElement("div");
  wadahToast.className = "toast-wadah"; wadahToast.setAttribute("role", "status"); wadahToast.setAttribute("aria-live", "polite");
  document.body.appendChild(wadahToast);
  const IKON_TOAST = {
    ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.7"/></svg>',
    galat: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>',
  };
  function toast(teks, jenis = "ok") {
    const t = document.createElement("div");
    t.className = "toast " + jenis;
    t.innerHTML = IKON_TOAST[jenis] || IKON_TOAST.ok;
    const isi = document.createElement("span"); isi.textContent = teks; t.appendChild(isi);
    wadahToast.appendChild(t);
    while (wadahToast.children.length > 3) wadahToast.firstElementChild.remove();
    const tutup = () => { if (t.classList.contains("keluar")) return; t.classList.add("keluar"); setTimeout(() => t.remove(), 250); };
    t.addEventListener("click", tutup);
    setTimeout(tutup, jenis === "galat" ? 6000 : 3500);
  }

  /* ---------- navigasi ---------- */
  // Pindah halaman dengan transisi halus (View Transitions API) bila browser mendukung dan "kurangi gerakan" tidak aktif.
  const bisaTransisi = () => typeof document.startViewTransition === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  function page(id) {
    if (!akun) return;   // belum masuk: tetap di layar login
    if (!document.getElementById(id) || !document.getElementById(id).classList.contains("page")) id = "beranda";
    if (id === "admin" && akun.peran !== "admin") id = "beranda";
    if (akun.wajib_ganti_sandi) id = "akun";   // sandi sementara dari admin: wajib diganti dulu
    const ganti = () => {
      $$(".page").forEach(x => x.classList.toggle("active", x.id === id));
      $$("[data-nav]").forEach(x => x.classList.toggle("active", x.dataset.nav === id));
      $("#pageName").textContent = NAMA_HALAMAN[id] || "Beranda";
      tutupMenu(false);
      if (akun.wajib_ganti_sandi) {   // langsung tunjukkan form ganti sandi
        setTimeout(() => { $("#sandiPanel").scrollIntoView({ behavior: "smooth", block: "center" }); $("#sandiForm [name=password_lama]").focus({ preventScroll: true }); }, 50);
      } else window.scrollTo({ top: 0, behavior: "instant" });
      if (id === "riwayat") gambarTren();
    };
    const pindah = document.querySelector(".page.active")?.id !== id && !$("#appShell").hidden;
    if (pindah && bisaTransisi()) document.startViewTransition(ganti); else ganti();
    history.replaceState(null, "", "#" + id);
    if (id === "riwayat") muatRiwayat();
    if (id === "admin") muatAdmin();
  }
  $$("a[href^='#']").forEach(a => a.addEventListener("click", e => {
    const id = a.getAttribute("href").slice(1);
    if (document.getElementById(id)) { e.preventDefault(); page(id); }
  }));
  /* ---------- menu samping: tersembunyi di semua ukuran layar, dibuka lewat tombol "Menu" ----------
     Tertutup lagi saat memilih menu, klik area gelap, tombol X, atau Esc. Selama terbuka, isi halaman di
     belakangnya tidak bisa difokus (inert), dan saat ditutup fokus kembali ke tombol Menu. */
  const sidebar = $("#sidebar"), latarMenu = $("#sidebarLatar"), tombolMenu = $("#menuToggle");
  function bukaMenu() {
    sidebar.classList.add("open"); latarMenu.classList.add("tampil");
    $(".main").inert = true;
    tombolMenu.setAttribute("aria-expanded", "true"); tombolMenu.setAttribute("aria-label", "Tutup menu");
    setTimeout(() => (sidebar.querySelector(".nav-link.active") || sidebar.querySelector("a, button"))?.focus({ preventScroll: true }), 60);
  }
  function tutupMenu(kembalikanFokus = true) {
    if (!sidebar.classList.contains("open")) return;
    const fokusDiMenu = sidebar.contains(document.activeElement);
    sidebar.classList.remove("open"); latarMenu.classList.remove("tampil");
    $(".main").inert = false;
    tombolMenu.setAttribute("aria-expanded", "false"); tombolMenu.setAttribute("aria-label", "Buka menu");
    if (kembalikanFokus && fokusDiMenu) tombolMenu.focus({ preventScroll: true });
  }
  tombolMenu.addEventListener("click", () => (sidebar.classList.contains("open") ? tutupMenu() : bukaMenu()));
  latarMenu.addEventListener("click", () => tutupMenu());
  $("#menuTutup").addEventListener("click", () => tutupMenu());
  document.addEventListener("keydown", e => { if (e.key === "Escape" && sidebar.classList.contains("open")) { e.preventDefault(); tutupMenu(); } });
  const now = new Date();
  $("#todayLabel").textContent = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });
  $("#dateText").textContent = now.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });

  /* ---------- edukasi: kartu bisa diklik, penjelasan muncul di panel bawah ---------- */
  // Judul kartu dipecah per huruf (dua salinan ditumpuk) untuk animasi berguling; teks asli tetap dibaca pembaca layar.
  $$(".edu-card h3").forEach(h => {
    const teks = h.textContent;
    let i = 0;
    const kata = teks.split(" ").map(k => `<span class="huruf">${[...k].map(c => `<span class="h"><span style="--i:${i++}"><i>${esc(c)}</i><i>${esc(c)}</i></span></span>`).join("")}</span>`);
    h.innerHTML = `<span class="sr-only">${esc(teks)}</span><span aria-hidden="true">${kata.join(" ")}</span>`;
  });
  $$(".edu-cols ul").forEach(ul => [...ul.children].forEach((li, n) => li.style.setProperty("--n", n)));
  function bukaEdu(kunci) {
    const kartu = [...$$(".edu-card")], panel = $("#eduDetail");
    const sudahTerbuka = kartu.some(k => k.dataset.edu === kunci && k.classList.contains("open"));
    kartu.forEach(k => { const buka = !sudahTerbuka && k.dataset.edu === kunci; k.classList.toggle("open", buka); k.setAttribute("aria-expanded", buka); });
    $$(".edu-isi").forEach(s => { s.hidden = sudahTerbuka || s.dataset.isi !== kunci; });
    panel.hidden = sudahTerbuka || !kunci;
    if (!panel.hidden) {
      panel.style.animation = "none"; void panel.offsetWidth; panel.style.animation = "";   // ulangi animasi masuk
      setTimeout(() => panel.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    }
  }
  $$(".edu-card").forEach(k => {
    k.addEventListener("click", () => bukaEdu(k.dataset.edu));
    k.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); bukaEdu(k.dataset.edu); } });
  });
  $("#eduTutup").addEventListener("click", () => {
    const aktif = $(".edu-card.open");
    bukaEdu(null);
    if (aktif) aktif.focus({ preventScroll: true });
  });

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

  /* ---------- akun: masuk, daftar, keluar ---------- */
  // Belum masuk: hanya layar login (#gate). Sudah masuk: website (#appShell).
  function tampilkanAkun() {
    const masuk = !!akun, admin = akun?.peran === "admin";
    const inisial = masuk ? akun.nama.trim().charAt(0).toUpperCase() : "?";
    $("#gate").hidden = masuk;
    $("#appShell").hidden = !masuk;
    $("#accountBox").hidden = !masuk;
    $("#sideUser").hidden = !masuk;
    $("#navAdmin").hidden = !admin;
    $("#topAvatar").textContent = inisial;
    if (!masuk) { bersihkanTampilan(); ["#profAvatar", "#profNama", "#profEmail", "#profPeran"].forEach(s => $(s).textContent = "-"); }
    if (masuk) {
      $("#sideAvatar").textContent = $("#akunAvatar").textContent = $("#profAvatar").textContent = inisial;
      $("#sideNama").textContent = $("#akunNama").textContent = $("#profNama").textContent = akun.nama;
      $("#akunEmail").textContent = $("#profEmail").textContent = akun.email;
      $("#sidePeran").textContent = $("#akunPeran").textContent = $("#profPeran").textContent = admin ? "Admin" : "Pengguna";
      $("#sandiWajib").hidden = !akun.wajib_ganti_sandi;
      $("#hapusAkunZona").hidden = admin; $("#hapusAkunAdmin").hidden = !admin;   // admin tidak bisa menghapus akunnya dari website
      $("#sandiPanel").classList.toggle("wajib", !!akun.wajib_ganti_sandi);
      $("#sandiLamaHint").textContent = akun.wajib_ganti_sandi ? "Isi dengan kata sandi sementara dari admin." : "Kata sandi yang Anda pakai untuk masuk.";
    }
    muatRiwayat();
    document.dispatchEvent(new CustomEvent("hc:akun", { detail: { masuk } }));   // untuk js/landing.js
  }

  // Saat keluar: hapus data orang sebelumnya dari layar, supaya pengguna berikutnya tidak melihatnya.
  function bersihkanTampilan() {
    $("#riskForm").reset(); $("#resultPanel").hidden = true; $("#resultPanel").innerHTML = ""; $("#formError").hidden = true;
    tampilkanRiwayat([]); riwayatDimuat = false;
    dipilih = null; $("#adminHistory").hidden = true; $("#ahBody").innerHTML = "";
    $("#userBody").innerHTML = '<tr><td colspan="7" class="empty">Memuat...</td></tr>';
    tutupMenu(false);
    semuaPengguna = []; $("#cariPengguna").value = ""; $("#cariInfo").textContent = ""; aturSaring("semua");
    $("#chartHarian").innerHTML = ""; $("#chartRasio").innerHTML = ""; resetGrafikAdmin();
    $("#sandiForm").reset(); sandiPesan("", ""); tutupSandiSementara();
    hasilTerakhir = null; $("#lembarCetak").innerHTML = ""; $("#hapusAkunForm").reset(); $("#hapusAkunError").hidden = true;
    $("#lupaNote").hidden = true; $("#lupaBtn").setAttribute("aria-expanded", "false");
    history.replaceState(null, "", location.pathname + location.search);
  }

  async function cekSesi() {
    const status = $("#gateStatus");
    try {
      akun = (await panggil("/auth/saya")).pengguna;
      status.hidden = true;
    } catch (ex) {
      akun = null;
      status.textContent = pesanKoneksi(ex); status.hidden = false;
    }
    tampilkanAkun();
  }

  const authError = t => { $("#authInfo").hidden = true; $("#authError").textContent = t; $("#authError").hidden = !t; };
  let modeLogin = "masuk";   // "masuk" (pengguna), "daftar", atau "admin"
  $$(".tab").forEach(t => t.addEventListener("click", () => {
    modeLogin = t.dataset.tab;
    $$(".tab").forEach(x => x.classList.toggle("active", x === t));
    $("#loginForm").hidden = modeLogin === "daftar";
    $("#registerForm").hidden = modeLogin !== "daftar";
    $("#adminLoginNote").hidden = modeLogin !== "admin";
    $("#loginBtn").textContent = modeLogin === "admin" ? "Masuk sebagai admin →" : "Masuk →";
    $("#lupaBtn").hidden = modeLogin === "admin";
    if (modeLogin === "admin") { $("#lupaNote").hidden = true; $("#lupaBtn").setAttribute("aria-expanded", "false"); }
    authError("");
  }));

  $("#lupaBtn").addEventListener("click", () => {
    const buka = $("#lupaNote").hidden;
    $("#lupaNote").hidden = !buka;
    $("#lupaBtn").setAttribute("aria-expanded", String(buka));
  });

  async function kirimAuth(form, path, body) {
    const btn = form.querySelector("button[type=submit]"), teks = btn.textContent;
    authError(""); btn.disabled = true; btn.textContent = "Memproses..."; btn.classList.add("memuat");
    try {
      akun = (await panggil(path, { method: "POST", body })).pengguna;
      form.reset(); $("#gateStatus").hidden = true; tampilkanAkun();
      page(akun.peran === "admin" ? "admin" : "beranda");
      toast(path === "/auth/daftar" ? `Akun berhasil dibuat. Selamat datang, ${akun.nama}!` : `Selamat datang kembali, ${akun.nama}!`);
    } catch (ex) {
      authError(pesanKoneksi(ex));
    } finally {
      btn.disabled = false; btn.textContent = teks; btn.classList.remove("memuat");
    }
  }

  $("#loginForm").addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = { email: f.get("email"), password: f.get("password") };
    if (modeLogin === "admin") body.sebagai = "admin";   // server menolak bila akun ini bukan admin
    kirimAuth(e.currentTarget, "/auth/masuk", body);
  });
  $("#registerForm").addEventListener("submit", e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("password2")) return authError("Kata sandi dan ulangi kata sandi tidak sama.");
    kirimAuth(e.currentTarget, "/auth/daftar", { nama: f.get("nama"), email: f.get("email"), password: f.get("password"), setuju: f.get("setuju") === "on" });
  });

  /* ---------- ganti kata sandi (halaman Akun) ---------- */
  function sandiPesan(galat, info) {
    $("#sandiError").textContent = galat; $("#sandiError").hidden = !galat;
    $("#sandiInfo").textContent = info; $("#sandiInfo").hidden = !info;
  }
  $("#sandiForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form), btn = $("#sandiBtn");
    sandiPesan("", "");
    if (f.get("password_baru") !== f.get("password_baru2")) return sandiPesan("Kata sandi baru dan ulangi kata sandi baru tidak sama.", "");
    if (f.get("password_baru") === f.get("password_lama")) return sandiPesan("Kata sandi baru harus berbeda dari kata sandi lama.", "");
    btn.disabled = true; btn.textContent = "Menyimpan..."; btn.classList.add("memuat");
    try {
      const wajibTadi = akun?.wajib_ganti_sandi;
      const d = await panggil("/auth/ganti-sandi", { method: "POST", body: { password_lama: f.get("password_lama"), password_baru: f.get("password_baru") } });
      akun = d.pengguna; form.reset(); tampilkanAkun();
      sandiPesan("", wajibTadi ? "Kata sandi baru tersimpan. Sekarang semua fitur HealthCheck bisa dipakai." : "Kata sandi berhasil diganti. Pakai kata sandi baru saat masuk berikutnya.");
    } catch (ex) {
      sandiPesan(pesanKoneksi(ex), "");
      if (ex.status === 401) cekSesi();
    } finally {
      btn.disabled = false; btn.textContent = "Simpan kata sandi baru"; btn.classList.remove("memuat");
    }
  });

  async function keluar() {
    try { await panggil("/auth/keluar", { method: "POST" }); } catch { /* tetap keluar di tampilan */ }
    akun = null; tampilkanAkun(); window.scrollTo(0, 0);
    toast("Anda sudah keluar dari HealthCheck.");
  }
  $("#logoutBtn").addEventListener("click", keluar);
  $("#logoutBtn2").addEventListener("click", keluar);

  /* ---------- data saya: unduh CSV & hapus akun sendiri (halaman Akun) ---------- */
  $("#unduhDataBtn").addEventListener("click", async () => {
    const btn = $("#unduhDataBtn"), teks = btn.textContent;
    btn.disabled = true; btn.textContent = "Menyiapkan..."; btn.classList.add("memuat");
    try {
      const r = await fetch(API + "/riwayat/ekspor.csv", { credentials: "include" });
      if (!r.ok) { let d = {}; try { d = await r.json(); } catch { /* kosong */ } throw Object.assign(new Error(d.error || "Gagal mengunduh data."), { status: r.status }); }
      const url = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = url; a.download = `data_saya_healthcheck_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("File CSV data Anda sedang diunduh.");
    } catch (ex) {
      toast(pesanKoneksi(ex), "galat");
      if (ex.status === 401) cekSesi();
    } finally {
      btn.disabled = false; btn.textContent = teks; btn.classList.remove("memuat");
    }
  });

  $("#hapusAkunForm").addEventListener("submit", async e => {
    e.preventDefault();
    const form = e.currentTarget, f = new FormData(form), btn = $("#hapusAkunBtn"), err = $("#hapusAkunError");
    err.hidden = true;
    if (!confirm("Hapus akun dan SELURUH riwayat Anda secara permanen? Tindakan ini tidak dapat dibatalkan.")) return;
    btn.disabled = true; btn.textContent = "Menghapus..."; btn.classList.add("memuat");
    try {
      const d = await panggil("/auth/akun", { method: "DELETE", body: { password: f.get("password"), paham: f.get("paham") === "on" } });
      akun = null; tampilkanAkun(); window.scrollTo(0, 0);
      toast(d.pesan || "Akun Anda sudah dihapus.");
    } catch (ex) {
      err.textContent = pesanKoneksi(ex); err.hidden = false;
      if (ex.status === 401) cekSesi();
    } finally {
      btn.disabled = false; btn.textContent = "Hapus akun saya"; btn.classList.remove("memuat");
    }
  });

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

  /* ---------- status API & mulai ---------- */
  async function cekApi() {
    const el = $("#apiStatus");
    try { const d = await panggil("/health"); el.textContent = "● API terhubung · " + (d.fitur?.length || 7) + " fitur model tersedia"; }
    catch { el.textContent = "● API belum terhubung · jalankan python app.py"; }
  }

  cekApi();
  const awal = location.hash.slice(1);
  cekSesi().then(() => { if (akun) page(awal || "beranda"); });
})();
