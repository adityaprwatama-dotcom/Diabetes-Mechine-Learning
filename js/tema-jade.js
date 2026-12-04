/* Tema "Jade Bloom" untuk halaman setelah login (lihat css/tema-jade.css untuk daftar referensi 21st.dev).
   Hanya tampilan: tidak mengubah form, data yang dikirim ke API, atau algoritma.
   Landing page dan layar Masuk tidak disentuh.
   Bila "kurangi gerakan" aktif: tidak ada animasi; kata hero tetap "kesehatanmu", cincin dan langkah langsung tampil. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const kurang = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const bisaHover = matchMedia("(hover: hover) and (pointer: fine)").matches;
  if (!kurang) document.documentElement.classList.add("jb-gerak");

  /* ---------- 1. Kata hero yang berganti (Text Rotate) ---------- */
  const putar = $(".jb-putar");
  function buatKata(teks, kelas) {
    const el = document.createElement("span");
    el.className = "jb-kata " + kelas;
    [...teks].forEach((c, j) => {
      const h = document.createElement("span");
      h.className = "h"; h.textContent = c; h.style.setProperty("--j", j);
      el.appendChild(h);
    });
    return el;
  }
  if (putar) {
    const kata = putar.dataset.kata.split("|");
    // Pembaca layar membaca kata tetap; kata yang bergerak hanya hiasan.
    const tetap = document.createElement("span");
    tetap.className = "sr-only"; tetap.textContent = kata[0];
    putar.after(tetap);
    putar.setAttribute("aria-hidden", "true");
    putar.textContent = "";
    putar.appendChild(buatKata(kata[0], ""));
    if (!kurang) {
      let i = 0;
      setInterval(() => {
        if (document.hidden || !putar.offsetParent) return;   // tab tersembunyi atau bukan di Beranda: diam
        i = (i + 1) % kata.length;
        const lama = putar.querySelector(".jb-kata:not(.keluar)");
        putar.style.width = putar.offsetWidth + "px";
        if (lama) lama.classList.add("keluar");
        const baru = buatKata(kata[i], "masuk");
        putar.appendChild(baru);
        const lebar = baru.offsetWidth;
        requestAnimationFrame(() => { putar.style.width = lebar + "px"; });
        setTimeout(() => { lama?.remove(); baru.classList.remove("masuk"); putar.style.width = ""; }, 950);
      }, 2800);
    }
  }

  /* ---------- 2. Parallax maskot dan hiasan hero ---------- */
  const hero = $(".shell .hero");
  if (hero && bisaHover && !kurang) {
    $$(".jb-lapis").forEach(l => l.style.setProperty("--dalam", l.dataset.dalam || 1));
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    const langkah = () => {
      raf = 0;
      cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
      hero.style.setProperty("--px", cx.toFixed(2)); hero.style.setProperty("--py", cy.toFixed(2));
      if (Math.abs(tx - cx) > 0.05 || Math.abs(ty - cy) > 0.05) jalan();
    };
    const jalan = () => { if (!raf) raf = requestAnimationFrame(langkah); };
    hero.addEventListener("pointermove", e => {
      const r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * -16;
      ty = ((e.clientY - r.top) / r.height - 0.5) * -12;
      jalan();
    });
    hero.addEventListener("pointerleave", () => { tx = ty = 0; jalan(); });
  }

  /* ---------- 3. Pinggiran kartu putih menyala di dekat kursor ---------- */
  const putih = el => {
    const cs = getComputedStyle(el);
    return cs.backgroundImage === "none" && /^rgba?\(255, 255, 255(, 1)?\)$/.test(cs.backgroundColor);
  };
  function tandaiKartu() {
    if (!bisaHover) return;
    $$(".shell .page.active .panel, .shell .page.active .stats article").forEach(el => {
      if (el.dataset.jbCek || el.closest("#adminStats")) return;
      el.dataset.jbCek = "1";
      if (putih(el)) el.classList.add("jb-sorot");
    });
  }
  if (bisaHover) {
    let px = -9999, py = -9999, raf = 0;
    const gambar = () => {
      raf = 0;
      $$(".shell .page.active .jb-sorot").forEach(el => {
        const r = el.getBoundingClientRect();
        const dekat = px > r.left - 260 && px < r.right + 260 && py > r.top - 260 && py < r.bottom + 260;
        el.style.setProperty("--mx", dekat ? `${px - r.left}px` : "-999px");
        el.style.setProperty("--my", dekat ? `${py - r.top}px` : "-999px");
      });
    };
    document.addEventListener("pointermove", e => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(gambar); }, { passive: true });
    document.addEventListener("pointerleave", () => { px = py = -9999; if (!raf) raf = requestAnimationFrame(gambar); });
    window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(gambar); }, { passive: true });
  }

  /* ---------- 4. Muncul saat terlihat: cincin statistik dan langkah bernomor ---------- */
  $$(".jb-langkah").forEach(p => p.querySelectorAll(".step").forEach((s, i) => s.style.setProperty("--i", i)));
  const pengamatTampil = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) e.target.classList.add("jb-tampil");
    else if (!e.target.offsetParent) e.target.classList.remove("jb-tampil");   // halaman disembunyikan: diulang saat dibuka lagi
  }), { threshold: 0.25 });
  $$(".shell #beranda .stats article, .shell .jb-langkah").forEach(el => pengamatTampil.observe(el));
  // Beranda panjang: tiap bagian (dan ilustrasinya) mulai bergerak saat 20% bagiannya terlihat.
  const pengamatBagian = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) e.target.classList.add("jb-tampil");
    else if (!e.target.offsetParent) e.target.classList.remove("jb-tampil");
  }), { threshold: 0.2 });
  $$(".shell .bp-bagian").forEach(el => pengamatBagian.observe(el));

  /* ---------- Tumpukan kartu Beranda 01-05 (gaya "Project Deck", tanpa React) ----------
     Kartu menempel lewat CSS sticky. Di sini hanya hiasan: kartu yang baru datang miring ke depan dan buram,
     lalu tegak dan tajam saat mendarat; kartu di bawahnya sedikit mengecil, terangkat, dan meredup. */
  const kartu = $$(".shell .bp-kartu");
  if (kartu.length && !kurang) {
    const isi = kartu.map(k => k.querySelector(".bp-kartu-isi"));
    const redup = kartu.map(k => k.querySelector(".bp-redup"));
    const halus = t => 1 - Math.pow(1 - t, 3);
    let raf = 0;
    const bersih = () => isi.forEach((el, i) => { el.style.transform = el.style.filter = ""; redup[i].style.opacity = ""; });
    const gambar = () => {
      raf = 0;
      if (!kartu[0].offsetParent || getComputedStyle(kartu[0]).position !== "sticky") { bersih(); return; }
      const datang = kartu.map(k => {
        const atas = parseFloat(getComputedStyle(k).top) || 0;
        const jarak = k.getBoundingClientRect().top - atas;
        return halus(Math.min(1, Math.max(0, 1 - jarak / (innerHeight * 0.75))));
      });
      datang.forEach((a, i) => {
        let tertutup = 0;
        for (let j = i + 1; j < datang.length; j++) tertutup += datang[j];
        tertutup = Math.min(3, tertutup);
        const rx = -(1 - a) * 24 + tertutup * 3, sk = 0.9 + 0.1 * a - tertutup * 0.04, ty = -tertutup * 10;
        isi[i].style.transform = `perspective(1800px) translateY(${ty.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) scale(${sk.toFixed(4)})`;
        const blur = Math.pow(1 - a, 2) * 10 + tertutup * 1.1;
        isi[i].style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "";
        redup[i].style.opacity = (tertutup * 0.14).toFixed(3);
      });
    };
    const jadwalKartu = () => { if (!raf) raf = requestAnimationFrame(gambar); };
    addEventListener("scroll", jadwalKartu, { passive: true });
    addEventListener("resize", jadwalKartu);
    new MutationObserver(jadwalKartu).observe($("#beranda"), { attributes: true, attributeFilter: ["class"] });
    jadwalKartu();
  }

  /* ---------- Garis kemajuan scroll di Beranda ---------- */
  const gulir = $(".bp-gulir");
  if (gulir && !kurang) {
    let raf = 0;
    const ukur = () => {
      raf = 0;
      if (!gulir.offsetParent && getComputedStyle(gulir).display === "none") return;
      const maks = document.documentElement.scrollHeight - innerHeight;
      gulir.style.setProperty("--gulir", maks > 0 ? Math.min(1, scrollY / maks).toFixed(4) : 0);
    };
    addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(ukur); }, { passive: true });
    addEventListener("resize", () => { if (!raf) raf = requestAnimationFrame(ukur); });
    ukur();
  }

  /* ---------- 5. Angka "Total pemeriksaan" menghitung naik ---------- */
  const total = $("#totalChecks");
  if (total && !kurang) {
    let sendiri = false;
    new MutationObserver(() => {
      if (sendiri) return;
      const akhir = parseInt(total.textContent, 10);
      if (!Number.isFinite(akhir) || akhir <= 0) return;
      const mulai = performance.now(), lama = 1000;
      const langkah = now => {
        const t = Math.min(1, (now - mulai) / lama), n = Math.round(akhir * (1 - Math.pow(1 - t, 3)));
        sendiri = true; total.textContent = t < 1 ? n : akhir; sendiri = false;
        if (t < 1) requestAnimationFrame(langkah);
      };
      requestAnimationFrame(langkah);
    }).observe(total, { childList: true, characterData: true, subtree: true });
  }

  /* ---------- 6. Kilau per huruf (label hero) ---------- */
  $$(".jb-kilau").forEach(el => {
    const teks = el.textContent;
    el.setAttribute("aria-label", teks);
    el.textContent = "";
    [...teks].forEach((c, i) => {
      const s = document.createElement("span");
      s.className = "kh"; s.textContent = c; s.style.setProperty("--i", i); s.setAttribute("aria-hidden", "true");
      el.appendChild(s);
    });
  });

  /* ---------- 7. Cincin "x/7 terisi" di Cek Risiko (hanya menghitung kolom yang sudah diisi) ---------- */
  const form = $("#riskForm"), progres = $("#jbProgres");
  if (form && progres) {
    const KOLOM = ["gender", "age", "hypertension", "heart_disease", "smoking_history", "blood_glucose_level"];
    const hitung = () => {
      const n = KOLOM.filter(k => String(form.elements[k]?.value ?? "").trim() !== "").length
        + ($("#weight").value.trim() && $("#height").value.trim() ? 1 : 0);   // berat + tinggi = BMI (1 data)
      progres.style.setProperty("--isi", Math.round(100 * n / 7));
      $("#jbProgresN").textContent = n;
      progres.classList.toggle("penuh", n === 7);
      progres.setAttribute("aria-label", `${n} dari 7 data terisi`);
    };
    form.addEventListener("input", hitung);
    form.addEventListener("change", hitung);
    form.addEventListener("reset", () => setTimeout(hitung, 0));
    progres.hidden = false;
    hitung();
  }

  /* ---------- pasang ulang saat halaman berganti atau setelah login ---------- */
  let tunda;
  const jadwal = () => { clearTimeout(tunda); tunda = setTimeout(tandaiKartu, 120); };
  const pengamat = new MutationObserver(ms => {
    if (ms.some(m => (m.target.classList?.contains("page") && m.target.classList.contains("active")) || m.target.id === "appShell")) jadwal();
  });
  $$(".page").forEach(p => pengamat.observe(p, { attributes: true, attributeFilter: ["class"] }));
  const shell = $("#appShell");
  if (shell) pengamat.observe(shell, { attributes: true, attributeFilter: ["hidden"] });
  jadwal();
})();
