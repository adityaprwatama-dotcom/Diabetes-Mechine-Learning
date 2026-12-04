/* HealthCheck / AKUN: masuk, daftar, keluar, ganti kata sandi, unduh/hapus data sendiri (layar login dan halaman Akun).
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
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

