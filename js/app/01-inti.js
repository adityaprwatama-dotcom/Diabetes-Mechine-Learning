/* HealthCheck / INTI: alamat API, fungsi bantu ($, esc), pemanggil API (panggil), notifikasi kecil (toast).
   File ini dimuat PERTAMA; file lain memakai isinya.
   Bagian dari js/app/ (dulu satu file js/app.js). Semua file di folder ini berbagi variabel global,
   jadi URUTAN pemuatan di index.html jangan diubah. */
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

