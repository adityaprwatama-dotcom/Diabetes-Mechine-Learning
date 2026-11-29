/* Animasi tampilan dasbor HealthCheck (hanya tampilan; tidak mengubah logika, form, atau algoritma).
   - GSAP + ScrollTrigger: judul (h1/h2/h3) dipecah per kata, kata muncul bergantian saat judul masuk layar.
   - Motion (motion.dev): kartu masuk dengan efek pegas saat terlihat, terangkat sedikit saat di-hover.
   Halaman di website ini hanya disembunyikan/ditampilkan (class "active"), jadi animasi dipasang ulang
   setiap kali menu berganti. Bila "kurangi gerakan" aktif atau library gagal dimuat, tidak ada yang berubah. */
(() => {
  const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger, Motion = window.Motion;
  if (!gsap || !ScrollTrigger || !Motion) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add("anim-aktif");

  const { animate, inView } = Motion;
  const bisaHover = matchMedia("(hover: hover)").matches;

  // Judul yang dianimasikan. Dilewati: judul ber-id (teksnya diisi js/app.js), judul kartu Edukasi
  // (sudah dipecah per huruf oleh js/app.js), isi hasil cek, dan detail Edukasi yang tersembunyi.
  const JUDUL = ".page h1, .page h2, .page h3";
  const LEWATI = "[id], .edu-card *, #resultPanel *, .edu-detail *, .result *";
  const KARTU = ".panel:not(#resultPanel):not(.edu-detail), .stats article, .edu-card, .hero";
  const TANPA_HOVER = ".hero, .form-panel, .chat-panel, .asisten-panel";

  /* ---------- pecah judul per kata (tag di dalamnya seperti <em>/<br> tetap) ---------- */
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
            const isi = document.createElement("span"); isi.className = "kata-isi"; isi.textContent = b;
            luar.appendChild(isi); frag.appendChild(luar);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") telusuri(n);
      });
    };
    telusuri(el);
  }

  let pemicu = [], hentiKartu = [];

  function pasangJudul(halaman) {
    halaman.querySelectorAll(JUDUL).forEach(h => {
      if (h.matches(LEWATI) || h.closest("[hidden]")) return;
      pecahKata(h);
      const kata = h.querySelectorAll(".kata-isi");
      if (!kata.length) return;
      gsap.set(kata, { yPercent: 110, opacity: 0, rotate: 4 });
      const tl = gsap.to(kata, {
        yPercent: 0, opacity: 1, rotate: 0, duration: 0.7, ease: "power3.out", stagger: 0.07, paused: true,
      });
      pemicu.push(ScrollTrigger.create({ trigger: h, start: "top 92%", once: true, onEnter: () => tl.play() }));
      pemicu.push({ kill: () => tl.kill() });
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

  // Hover kartu (dipasang sekali per elemen)
  function pasangHover() {
    if (!bisaHover) return;
    document.querySelectorAll(".page " + KARTU.split(", ").join(", .page ")).forEach(k => {
      if (k.dataset.hoverMotion || k.matches(TANPA_HOVER)) return;
      k.dataset.hoverMotion = "1";
      const pegas = { type: "spring", stiffness: 320, damping: 20 };
      k.addEventListener("mouseenter", () => animate(k, { y: -6, scale: 1.015 }, pegas));
      k.addEventListener("mouseleave", () => animate(k, { y: 0, scale: 1 }, pegas));
    });
  }

  function mulaiHalaman() {
    pemicu.forEach(p => p.kill()); pemicu = [];
    hentiKartu.forEach(h => h && h()); hentiKartu = [];
    const halaman = document.querySelector(".page.active");
    if (!halaman || document.getElementById("appShell")?.hidden) return;
    pasangJudul(halaman);
    pasangKartu(halaman);
    pasangHover();
    requestAnimationFrame(() => ScrollTrigger.refresh());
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
  addEventListener("load", () => ScrollTrigger.refresh());
  jadwal();
})();
