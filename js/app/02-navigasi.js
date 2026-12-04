/* HealthCheck / NAVIGASI: pindah halaman (page) dan menu samping (laci Menu).
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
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

