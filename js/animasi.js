/* Animasi tampilan dasbor HealthCheck (hanya tampilan; tidak mengubah logika, form, atau algoritma).
   Memakai satu library saja: Motion (motion.dev, js/vendor/motion.js). GSAP + ScrollTrigger tidak dipakai lagi (2026-11-30).
   - Judul utama halaman (h1) dipecah per kata, kata muncul bergantian. Hanya SEKALI per halaman, supaya
     tidak terasa lambat saat sering berpindah menu.
   - Kartu masuk dengan efek pegas saat terlihat (setiap kali halaman dibuka).
   - Efek terangkat saat di-hover hanya untuk kartu yang memang bisa diklik (kartu Edukasi).
   Halaman di website ini hanya disembunyikan/ditampilkan (class "active"), jadi animasi kartu dipasang ulang
   setiap kali menu berganti. Bila "kurangi gerakan" aktif atau library gagal dimuat, tidak ada yang berubah. */
(() => {
  const Motion = window.Motion;
  if (!Motion) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("anim-aktif");

  const { animate, inView, stagger } = Motion;
  const bisaHover = matchMedia("(hover: hover)").matches;

  // Judul yang dianimasikan: h1 halaman. Dilewati judul ber-id (teksnya diisi js/app.js).
  const JUDUL = ".page h1";
  const LEWATI = "[id]";
  const KARTU = ".panel:not(#resultPanel):not(.edu-detail), .stats article, .edu-card, .hero";
  const BISA_KLIK = ".edu-card";
  const MULUS = [0.215, 0.61, 0.355, 1];   // sama dengan "power3.out" yang dipakai sebelumnya

  /* ---------- pecah judul per kata lalu per huruf (tag di dalamnya seperti <em>/<br> tetap) ----------
     Tema Jade Bloom (2026-12-04): gaya "Blur Reveal" dari 21st.dev, huruf muncul dari buram ke tajam.
     Kata dibungkus .kata (tidak terpotong ke baris baru), tiap huruf .kata-isi. */
  function pecahKata(el) {
    if (el.dataset.kata) return;
    el.dataset.kata = "1";
    const telusuri = node => {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 3) {
          const bagian = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          bagian.forEach(b => {
            if (!b) return;
            if (/^\s+$/.test(b)) { frag.appendChild(document.createTextNode(b)); return; }
            const luar = document.createElement("span"); luar.className = "kata";
            [...b].forEach(c => {
              const isi = document.createElement("span"); isi.className = "kata-isi"; isi.textContent = c;
              luar.appendChild(isi);
            });
            frag.appendChild(luar);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") telusuri(n);
      });
    };
    telusuri(el);
  }

  const sudahJudul = new WeakSet();   // judul yang sudah pernah dianimasikan
  let hentiKartu = [];

  function pasangJudul(halaman) {
    halaman.querySelectorAll(JUDUL).forEach(h => {
      if (h.matches(LEWATI) || h.closest("[hidden]") || sudahJudul.has(h)) return;
      sudahJudul.add(h);
      pecahKata(h);
      const kata = [...h.querySelectorAll(".kata-isi")];
      if (!kata.length) return;
      animate(kata,
        { filter: ["blur(10px)", "blur(0px)"], transform: ["translateY(8px)", "translateY(0px)"], opacity: [0, 1] },
        { duration: 0.65, ease: MULUS, delay: stagger(Math.min(0.035, 0.9 / kata.length)) });
    });
  }

  function pasangKartu(halaman) {
    halaman.querySelectorAll(KARTU).forEach((k, i) => {
      if (k.closest("[hidden]") && !k.matches(".panel")) return;
      k.style.opacity = "0";
      k.style.transform = "translateY(28px) scale(0.97)";
      const henti = inView(k, () => {
        animate(k, { opacity: [0, 1], y: [28, 0], scale: [0.97, 1] },
          { type: "spring", stiffness: 170, damping: 22, mass: 0.9, delay: Math.min(i, 6) * 0.06 });
      }, { amount: 0.12 });
      hentiKartu.push(henti);
    });
  }

  // Hover hanya untuk kartu yang bisa diklik (dipasang sekali per elemen)
  function pasangHover() {
    if (!bisaHover) return;
    document.querySelectorAll(".page " + BISA_KLIK).forEach(k => {
      if (k.dataset.hoverMotion) return;
      k.dataset.hoverMotion = "1";
      const pegas = { type: "spring", stiffness: 320, damping: 20 };
      k.addEventListener("mouseenter", () => animate(k, { y: -6, scale: 1.015 }, pegas));
      k.addEventListener("mouseleave", () => animate(k, { y: 0, scale: 1 }, pegas));
    });
  }

  function mulaiHalaman() {
    hentiKartu.forEach(h => h && h()); hentiKartu = [];
    const halaman = document.querySelector(".page.active");
    if (!halaman || document.getElementById("appShell")?.hidden) return;
    pasangJudul(halaman);
    pasangKartu(halaman);
    pasangHover();
  }

  // Jalankan ulang saat menu berganti (class "active" pindah) atau saat website tampil setelah login.
  let tunda;
  const jadwal = () => { clearTimeout(tunda); tunda = setTimeout(mulaiHalaman, 30); };
  const pengamat = new MutationObserver(ms => {
    if (ms.some(m => (m.target.classList?.contains("page") && m.target.classList.contains("active")) || m.target.id === "appShell")) jadwal();
  });
  document.querySelectorAll(".page").forEach(p => pengamat.observe(p, { attributes: true, attributeFilter: ["class"] }));
  const shell = document.getElementById("appShell");
  if (shell) pengamat.observe(shell, { attributes: true, attributeFilter: ["hidden"] });
  jadwal();
})();
