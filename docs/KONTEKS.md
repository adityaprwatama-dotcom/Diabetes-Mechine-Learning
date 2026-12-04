# KONTEKS PROYEK: Cek Risiko Diabetes ("Seimbang")

Dokumen ini adalah memori jangka panjang proyek. Perbarui bagian "Status" setiap selesai mengerjakan sesuatu.

## 1. Siapa dan apa
- Pemilik: Tresure, mahasiswa Rekayasa Perangkat Lunak, pemula Python. Proyek kelompok "Projek Akhir III".
- Produk: website skrining risiko diabetes berbasis machine learning (bukan diagnosis).
- Pemangku kepentingan: pengguna dan dokter.
- Fitur utama: form cek risiko, hasil prediksi, faktor risiko utama, rekomendasi.
- Ada template SRS (Software_Requirements_Specification_Template.docx) yang harus diisi.
- Ruang lingkup harus realistis untuk proyek mahasiswa.

## 2. Riwayat keputusan
1. Awalnya memilih antara diabetes dan katarak. Katarak (gambar, CNN) ditinggalkan; dipilih **diabetes** (data tabel, lebih mudah untuk pemula).
2. Algoritma: **Logistic Regression** (utama, mudah dijelaskan) dan Gradient Boosting (pembanding).
3. Dataset berpindah tiga kali:
   - **Pima** (768 baris): hanya perempuan, jadi tidak cocok untuk situs umum.
   - **BRFSS 2015** (253.680 baris): laki-laki dan perempuan, tetapi tanpa kolom kadar gula darah.
   - **Diabetes Prediction Dataset** (100.000 baris, aktif sekarang): ada gender dan blood_glucose_level.
4. Aturan dosen: fitur di form harus sesuai kolom dataset. Belum dipastikan apakah semua kolom wajib dipakai.
5. Kolom hasil laboratorium (HbA1c) dibuang dari form karena pengguna awam jarang tahu nilainya. Kadar gula darah dipindah ke bagian "Data diri".
6. Istilah di UI: "skor risiko model", bukan peluang pasti.

## 3. Pemetaan form ke dataset
| Pertanyaan di form | Kolom dataset |
|---|---|
| Jenis kelamin (Female/Male) | gender |
| Usia | age |
| Berat + tinggi (dihitung di browser) | bmi |
| Kadar gula darah | blood_glucose_level |
| Hipertensi | hypertension |
| Penyakit jantung | heart_disease |
| Riwayat merokok (6 pilihan) | smoking_history |
| (tidak dipakai) | HbA1c_level |

## 4. Metrik
- Pima: akurasi 0,734, recall 0,704, AUC 0,813.
- BRFSS: Logistic Regression akurasi 0,730, presisi 0,309, recall 0,759, AUC 0,817; Gradient Boosting recall 0,792, AUC 0,824.
- **Diabetes Prediction Dataset (data asli, dilatih 2026-11-05)** dengan `python train_model_dpd.py`. File ada di `dataset/diabetes_prediction_dataset.csv`, bentuknya (100000, 9).
  - Pembersihan: 18 baris gender "Other" dan 3.854 duplikat dibuang, sisa 96.128 baris. Data uji 20% = 19.226 baris (1.696 positif).
  - Logistic Regression (model yang dipakai): akurasi 0,813, presisi 0,294, recall 0,802, F1 0,431, AUC 0,901.
  - Confusion matrix: TN 14.268, FP 3.262, FN 336, TP 1.360.
  - Recall per gender: Female 0,780 (n=11.178), Male 0,828 (n=8.048).
  - Pembanding Gradient Boosting: akurasi 0,827, presisi 0,320, recall 0,858, F1 0,466, AUC 0,930.
  - Koefisien terbesar: blood_glucose_level 1,273; age 1,128; hypertension 0,808; heart_disease 0,785; bmi 0,621.
  - **Perbandingan dengan HbA1c** (dijalankan sekali 2026-11-05 dengan skrip sementara yang sudah dihapus atas permintaan Tresure; data uji yang sama, model tidak disimpan). Tanpa → dengan HbA1c: akurasi 0,813 → 0,885; presisi 0,294 → 0,427; recall 0,802 → 0,876; F1 0,431 → 0,574; AUC 0,901 → 0,960; recall Female 0,780 → 0,857; recall Male 0,828 → 0,898; salah alarm 3.262 → 1.997; kasus terlewat 336 → 210. Artinya HbA1c jelas membantu model; tidak memakainya adalah pertukaran demi kemudahan pengguna awam.
- **Perbandingan 6 algoritma** (2026-11-23, permintaan dosen) dengan `python banding_model.py` (data/fitur/pembagian sama dengan `train_model_dpd.py`, tidak menyimpan model). Akurasi / presisi / recall / F1 / AUC / terlewat / salah alarm: Logistic Regression 81,3 / 29,4 / 80,2 / 43,1 / 90,1% / 336 / 3.262; Decision Tree (max_depth 8) 81,8 / 30,3 / 82,3 / 44,3 / 91,5% / 301 / 3.203; Random Forest (200 pohon) 85,8 / 36,0 / 77,7 / 49,2 / 91,8% / 379 / 2.344; Gradient Boosting 82,7 / 32,0 / 85,8 / 46,6 / 93,0% / 241 / 3.094; KNN (k=15) 94,2 / 88,1 / 39,3 / 54,4 / 87,5% / 1.029 / 90; Naive Bayes 87,8 / 37,7 / 58,0 / 45,7 / 85,5% / 713 / 1.624. Data uji 8,8% positif, jadi menebak "tidak" semua = akurasi 91,2%; akurasi tinggi KNN menyesatkan. Logistic Regression tetap dipakai (recall tinggi, mudah dijelaskan, bobot dipakai untuk fitur "faktor"); Gradient Boosting paling unggul, selisih AUC 2,9 poin.
- Catatan: dataset ini sangat tidak seimbang (sekitar 8,5% positif), jadi akurasi saja menyesatkan; laporkan recall dan presisi.

## 5. Desain (Figma "RuangGula")
- **Nama website diputuskan: "HealthCheck"** (2026-11-05, keputusan Tresure). Nama lama "Seimbang" dan "RuangGula" tidak dipakai lagi.
- Kelompok punya prototipe Figma bernama "RuangGula" (palet hijau tua). Tampilan situs sekarang: dasbor hijau dengan menu samping, font DM Sans dan Manrope.
- Permintaan: perindah tampilan dengan ilustrasi keluarga dan darah TANPA mengubah struktur halaman Figma dan tanpa mengubah algoritma.
- Aset ilustrasi SVG sudah pernah dibuat (7 file, folder `ilustrasi-ruanggula/`). Pakai ulang bila ada.

## 6. Login + MySQL (diputuskan Tresure 2026-11-06, dikerjakan di cabang `fitur-login`)
- Keputusan awal: cek risiko TIDAK wajib login (diganti, lihat "Perubahan" di bawah). Saat login, hasil cek risiko disimpan ke MySQL. Yang disimpan: akun + riwayat (input 7 fitur, skor, label, waktu).
- Admin bisa: lihat daftar pengguna, statistik (jumlah pengguna, pemeriksaan, % risiko tinggi, 7 hari), lihat/hapus riwayat pengguna, nonaktifkan/aktifkan akun. Admin tidak bisa daftar lewat website; dibuat dengan `python buat_admin.py`.
- Tabel (`schema.sql`): `users(id, nama, email unik, password_hash, peran user/admin, aktif, setuju_simpan, dibuat)` dan `riwayat(id, user_id FK ON DELETE CASCADE, input JSON, skor, label, waktu)`.
- Keamanan: hash werkzeug (scrypt), query berparameter, sesi cookie HttpOnly SameSite=Lax, CORS hanya 127.0.0.1:5500/localhost:5500 dengan credentials, batas 5 login gagal per 15 menit (memori), persetujuan wajib saat daftar, user MySQL khusus `healthcheck` (hanya SELECT/INSERT/UPDATE/DELETE di database healthcheck), kredensial di `.env`.
- Lingkungan: XAMPP di `C:\xampp`, MariaDB 10.4.32. `mysql.db` sempat rusak dan diperbaiki (lihat CLAUDE.md).
- Pengujian 2026-11-06: `test_api.py` tetap sama (skor 1%/99%/98%); `test_auth.py` 33/33 lulus (dua kali berturut-turut); uji tampilan Edge (tamu, daftar, cek tersimpan, user ditolak dari admin, keluar, masuk admin, statistik, riwayat, nonaktif/aktif, hapus) semua sesuai; MySQL mati: cek risiko tamu tetap jalan, login 503 dengan pesan jelas.
- **Perubahan 2026-11-06 (keputusan Tresure): login WAJIB.** Website dibuka langsung tampil layar Masuk/Daftar; menu dan halaman lain baru muncul setelah login. `/predict` juga menolak (401) bila belum login, jadi bukan hanya disembunyikan di tampilan. Mode tamu dan riwayat localStorage dihapus. Konsekuensi: MySQL harus menyala agar website bisa dipakai. Algoritma/model tidak berubah.
- Pengujian setelah perubahan (2026-11-06): `test_api.py` lulus (tanpa login 401; skor tetap 1%/99%/98%); `test_auth.py` 33/33 lulus (no. 1 kini "tamu ditolak 401"); uji tampilan Edge 13 langkah sesuai (layar login tampil pertama, menu tersembunyi, sandi salah ditolak, daftar, cek tersimpan, riwayat, user ditolak dari admin, muat ulang tetap masuk, keluar membersihkan layar, masuk admin, admin keluar); API mati: layar login menampilkan pesan "Tidak dapat terhubung ke API".
- **Fitur admin tambahan (2026-11-06, disetujui Tresure, 5 fitur):** (1) grafik batang pemeriksaan 14 hari (rendah/tinggi bertumpuk) + perbandingan total, tanpa library; (2) cari pengguna (nama/email, di browser); (3) unduh CSV semua riwayat (`GET /admin/ekspor.csv`, pemisah titik koma, BOM UTF-8, pengaman rumus Excel); (4) hapus akun user permanen (`DELETE /admin/pengguna/<id>`, wajib ketik ulang email; admin tidak bisa menghapus diri sendiri atau admin lain; riwayat ikut terhapus); (5) tab **Admin** di layar login (`/auth/masuk` dengan `sebagai: "admin"` menolak akun biasa, 403, tanpa sesi).
- Pengujian fitur admin (2026-11-06): `test_auth.py` 46/46 lulus (13 pengecekan baru no. 34-46); `test_api.py` lulus (skor tetap 1%/99%/98%); uji tampilan Edge 16 langkah sesuai (tab Admin, akun biasa ditolak, grafik 14 kolom, cari, unduh CSV, hapus akun salah email/batal/benar, keluar membersihkan dasbor).
- SRS versi 1.1 sudah memuat login, admin, ERD, dan kasus uji baru (lihat Status).

## 7. Kolaborasi GitHub
- Satu repo, cabang per anggota/fitur, pull request untuk digabung.
- Repo: https://github.com/adityaprwatama-dotcom/Diabetes-Mechine-Learning (public, cabang `main`). Awalnya diunggah lewat web GitHub 2026-11-03 (2 commit).
- `.gitignore`: `__pycache__/`, `*.pyc`, `venv/`, `.venv/`, `.env`.
- **Keputusan 2026-11-06 (pilihan A):** dataset CSV dan `model_diabetes.pkl` TETAP di-commit, supaya anggota bisa langsung menjalankan tanpa unduh Kaggle atau melatih ulang. Latih ulang hanya bila fitur berubah atau `.pkl` gagal dimuat.

## 8. Pertanyaan terbuka
1. Apakah dosen mengizinkan tidak memakai kolom HbA1c?
2. Hasil metrik asli pada Diabetes Prediction Dataset?
3. ~~Scope login/MySQL?~~ Terjawab 2026-11-06: login + MySQL + admin; awalnya opsional, lalu diubah menjadi WAJIB di hari yang sama (lihat Bagian 6).
4. ~~Nama akhir?~~ Terjawab: "HealthCheck" (2026-11-05).
5. Apakah akan di-deploy (opsional) atau cukup berjalan lokal?

## 9. Peta jalan (urut prioritas)
1. Periksa kondisi folder proyek nyata; pastikan dataset ada; latih model; catat metrik (Bagian 4).
2. Jalankan `test_api.py` dan uji form end-to-end.
3. Konfirmasi ke dosen (pertanyaan 1).
4. Terapkan desain Figma/ilustrasi ke HTML/CSS tanpa menyentuh algoritma.
5. Tambah "faktor risiko utama" dan rekomendasi di hasil (sesuai fitur utama SRS).
6. Login + MySQL bila disetujui.
7. Isi SRS, tabel pengujian, laporan; siapkan GitHub.

## 10. Batasan
- Bukan diagnosis; disclaimer wajib.
- Jangan menyimpan kredensial di Git.
- Data kesehatan: simpan seminimal mungkin dan dengan persetujuan.
- Tulis hanya hasil yang benar-benar dijalankan.

## 11. Status (perbarui terus)
- [x] Situs, API, dan skrip pelatihan versi Diabetes Prediction Dataset dibuat dan lulus uji kode (data sintetis).
- [x] Dataset asli diunduh dan model dilatih (2026-11-05, metrik di Bagian 4)
- [x] Uji API dan form (2026-11-05): `test_api.py` 7/7 sesuai harapan; form di browser (Live Server) menampilkan "Risiko rendah" 7,1% untuk data uji (P, 45 th, 70 kg, 170 cm, gula 110); tinggi kosong ditolak browser. Catatan kecil "hasil lama tetap terlihat saat form diubah" sudah diperbaiki di `js/app.js` (2026-11-05), diuji otomatis di Edge.
- [x] Faktor risiko utama + rekomendasi di hasil (2026-11-05). `/predict` kini juga mengirim `faktor` (maks. 3, dihitung dari koefisien Logistic Regression dibanding acuan: rata-rata data latih untuk usia/BMI/gula, "tidak" untuk hipertensi/jantung, "never" untuk merokok; gender tidak ditampilkan; batas 0,1) dan `rekomendasi` (saran umum berbasis aturan). Skor/label tidak berubah. Diuji: `test_api.py` lulus, tampilan diuji di Edge.
- [ ] Konfirmasi dosen
- [ ] Desain Figma diterapkan
- [x] Login + MySQL + Dasbor Admin (2026-11-06, cabang `fitur-login`; semua uji lulus, lihat Bagian 6). Belum digabung ke `main`.
- [x] Login wajib di awal website (2026-11-06, cabang `fitur-login`; uji lulus, lihat Bagian 6).
- [x] Fitur admin tambahan: grafik, cari, CSV, hapus akun, tab Admin (2026-11-06, cabang `fitur-login`; 46/46 lulus).
- [x] Perbarui SRS untuk fitur login/admin (versi 1.1, 2026-11-06)
- [x] Perindah tampilan (efek dan animasi) (2026-11-07, hanya `css/style.css`, blok "Efek visual & animasi"; tanpa ubah JS/HTML/algoritma): isi halaman muncul bertahap, kartu terangkat saat hover, hero bergerak pelan (gradasi, lingkaran, ikon, alat ukur, keluarga), kolom form dan tombol berkilau, kartu hasil muncul + batang skor terisi dari 0, layar login dengan gradasi bergerak, semua animasi mati bila "kurangi gerakan" aktif. Diuji: `test_api.py` lulus (1%/99%/98%), `test_auth.py` 46/46, uji tampilan otomatis Edge 18/18 (dua kali berturut-turut, termasuk tampilan HP 390 px dan elemen `[hidden]` tetap tersembunyi).
- [x] Layar login baru (2026-11-07, cabang `login-baru` di atas `efek-visual`; keputusan Tresure): desain dua kolom ditiru dari komponen React "auth-section-1" tetapi ditulis ulang dengan HTML/CSS biasa (tanpa React/Tailwind/npm). Kiri: kartu form dengan tab Masuk/Daftar/Admin; kanan: panel gradasi hijau berbutir yang bergerak (CSS + noise SVG) dengan slogan dan "Kenapa perlu akun?". Warna hijau HealthCheck + gaya campuran (pilihan Tresure). Tombol Google/Apple, tombol unduh Windows, dan isian contoh dari komponen sengaja tidak dipakai. Semua `id`/`name`/`data-tab` tetap; `js/app.js` tidak diubah. Gerakan gradasi dipercepat atas permintaan Tresure (pilihan A): gumpalan cahaya 7–9 detik dengan jarak gerak lebih jauh + lapisan cahaya berputar 14 detik; animasi tekstur bintik (`steps(4)`, terlihat "jedak-jeduk") dihapus atas permintaan Tresure, teksturnya kini diam; tetap mati bila "kurangi gerakan" aktif (catatan: di laptop Tresure "Show animations in Windows" sempat mati sehingga semua animasi tidak tampil; sudah dinyalakan). Diuji: uji layar login Edge 19/19 (termasuk panel berubah dalam 3 detik), sebelumnya 17/17 (tab, daftar, keluar, masuk, sandi salah, akun biasa ditolak di tab Admin, HP 390 px, kolom 16px di HP, kurangi gerakan), `test_api.py` lulus (1%/99%/98%), `test_auth.py` 46/46.
- [x] GitHub: folder tersambung ke repo, commit `cf546e9` di-push 2026-11-06 (push memakai akun Adityaputt, kolaborator).
- [~] SRS: `docs/SRS_HealthCheck.docx` **versi 1.1** (2026-11-06, 32 halaman; kini versi 1.2, lihat butir di bawah): fitur F-01 s.d. F-30 (pengguna, akun/login, admin), 3 jenis pengguna (Pengguna, Admin, Pengembang), ERD + tabel users/riwayat, Use Case/Class/6 Sequence Diagram baru, 12 screenshot baru dengan akun contoh @uji (sudah dihapus), Tabel 4.1 semua endpoint, keamanan login, Lampiran A 37 kasus uji semuanya lulus (no. 1-18 diuji ulang setelah login wajib; MySQL mati diuji dengan DB_PORT salah lewat test client, MySQL asli tidak dimatikan). Waktu /predict kini rata-rata 370,2 ms (versi 1.0: 23,4 ms) karena tiap permintaan membuka sekitar 4 koneksi MySQL @ 82,9 ms; masih < 2 detik, perbaikan (pakai ulang koneksi) belum dikerjakan. Cadangan skrip versi 1.0: `D:\donwload\_alat-srs\buat_srs_v1_0.py`. Riwayat versi 1.0 (22 halaman; struktur dari contoh di `docs/referensi/`, tidak di-upload). Uji no. 16 (hapus riwayat) dan 17 (API mati) sudah dijalankan otomatis di Edge dan lulus; 17/17 kasus lulus. Masih perlu diisi manual oleh kelompok: NIM, dosen pengampu, logo kampus. Diagram dan dokumen dibuat dengan skrip di `D:\donwload\_alat-srs\` (di luar repo).
- [x] Game edukasi "Tangkap makanan sehat" (2026-11-08, cabang `fitur-game` di atas `login-baru`; disetujui Tresure, wajib login). File baru `game.html`, `css/game.css`, `js/game.js`, `js/audio.js`; `index.html` hanya ditambah 1 tautan menu "Main & Belajar". Gaya papan enamel warung dari `desain_Game/`. Aturan (di `KONFIG`): sehat +10 poin/gula +5, air putih +5/gula 0, manis -5 (min 0)/gula +18; gula 0-100 mulai 50 turun 1,2/detik, aman 20-70; 3 detik di luar zona aman = mangkuk -1 dan gula kembali 50; 3 mangkuk; level tiap 50 poin (kecepatan +12%, jeda makin pendek, porsi manis 30% sampai maks 45%). Suara/musik sintesis (pentatonik ~110 bpm, lookahead, tegang saat gula di luar zona). Diuji di browser bawaan: logika 17/17 lulus; alur mulai, jeda (P/Esc/tombol/tab disembunyikan), selesai, main lagi, daftar makanan, rekor, tombol musik/efek, tampilan HP 375 px tanpa geser horizontal; `test_api.py` lulus, `test_auth.py` 46/46. Suara belum didengar manusia (perlu dicek manual). Sumber fakta "Tahukah kamu?" belum diisi. Perbaikan 2026-11-08 (permintaan Tresure): tautan "Kembali ke HealthCheck" di atas game diganti menjadi tombol pil enamel (hijau tua, bingkai krem, panah di lingkaran kunyit, naik sedikit saat hover); hanya `game.html` dan `css/game.css`, `href` tetap. Diuji di Edge headless: desktop dan HP 375 px tanpa geser horizontal, tombol 173x52 px.
- [x] Lupa & ganti kata sandi (2026-11-15, cabang `fitur-sandi` di atas `fitur-game`; disetujui Tresure, pilihan "admin reset" karena website lokal tidak mengirim email). Ganti sandi: form di halaman Akun, `POST /auth/ganti-sandi` (wajib sandi lama, min 8, harus beda, 5 salah/15 menit = 429). Lupa sandi: tautan "Lupa kata sandi?" di tab Masuk (petunjuk hubungi admin; disembunyikan di tab Admin); admin menekan "Reset sandi" di daftar pengguna, `POST /admin/pengguna/<id>/reset-sandi` membuat sandi sementara acak 10 karakter (`secrets`, tanpa huruf mirip) yang hanya tampil sekali di kotak admin (hilang saat ditutup/keluar). Kolom baru `users.wajib_ganti_sandi` (`schema.sql` + `ALTER TABLE ... IF NOT EXISTS`; **database yang sudah ada wajib menjalankan ulang schema.sql**). Selama sandi sementara: `pengguna_sekarang()` mengembalikan None (jadi `/predict` 401 tanpa mengubah `app.py`), endpoint Login/Admin 403, yang boleh hanya `/auth/saya`, `/auth/ganti-sandi`, `/auth/keluar`; tampilan memaksa halaman Akun. Admin tidak bisa mereset sandinya sendiri (400) atau admin lain (403). File berubah: `schema.sql`, `auth.py`, `index.html`, `js/app.js`, `css/style.css`, `test_auth.py`; `app.py`, model, dataset tidak disentuh. Diuji: `test_auth.py` 61/61 (15 baru, no. 47-61), `test_api.py` lulus (1%/99%/98%), uji tampilan Edge headless (CDP lewat Node, tanpa library) 18/18 termasuk HP 390 px. Keterbatasan: sesi lain tidak otomatis keluar setelah sandi diganti (sesi cookie); admin yang lupa sandi belum ada jalur reset (`buat_admin.py` menolak email admin yang sudah ada). Catatan: saat dikerjakan, `index.html` sempat berisi salah ketik `idv="gate"` (layar login rusak); dikembalikan ke `id="gate"`.
- [x] SRS versi 1.2 (2026-11-15, 35 halaman): disunting langsung dari XML `.docx` (alat `D:\donwload\_alat-srs\` tidak ditemukan lagi), Daftar Isi diperbarui lewat Microsoft Word. Tambahan: riwayat revisi 1.2, F-31 s.d. F-33, kolom `wajib_ganti_sandi` di Tabel 3.3 (+ catatan bahwa ERD Gambar 3.1 dan Use Case Gambar 3.2 belum digambar ulang), subbab 4.1.4 dengan Gambar 4.13-4.16 (akun @uji, daftar pengguna disaring agar email asli tidak tampil), 2 endpoint di Tabel 4.1, poin keamanan "Lupa kata sandi" dan keterbatasan "Sesi setelah ganti sandi", Lampiran A kasus 38-53 (semua lulus, total 53). NIM, dosen, dan logo diisi Tresure sendiri.
- [x] SRS versi 1.3 (2026-11-24, 41 halaman): disunting lewat Microsoft Word (COM, PowerShell), Daftar Isi diperbarui otomatis. Tambahan: riwayat revisi 1.3; F-34 landing page, F-35/F-36 Tanya AI dan batasnya, F-37 maskot dokter, F-38 game (game dan Edukasi interaktif belum tercatat di v1.2); F-01/F-15/F-16 diperbarui; groq 1.7.0 dan baris "Layanan AI" di Tabel 2.3; subbab 3.3.6 + Tabel 3.8 perbandingan 6 algoritma (dijalankan ulang 2026-11-24, angka sama); catatan bahwa Use Case Gambar 3.2 dan Class Diagram Gambar 3.3 belum digambar ulang; subbab 4.1.5 dengan Gambar 4.17-4.20 (landing, Beranda + maskot, Tanya AI menjawab sungguhan lewat Groq, game; akun @uji dihapus setelahnya); `POST /asisten/chat` di Tabel 4.1; poin keamanan Tanya AI dan 4 keterbatasan baru di 5.3; Lampiran A kasus 54-66 (semua lulus, total 66). Uji 2026-11-24: `test_asisten.py` 15/15, `test_api.py` lulus, `test_auth.py` 61/61.
- [x] ADR `docs/ADR_HealthCheck.docx` (2026-11-24, 19 halaman, dibangun dari `docs/referensi/Template_ADR_Proyek_ML_Deteksi_Penyakit.docx` lewat Word COM; bagian contoh templat diganti). 7 ADR, masing-masing 3 alternatif dan rujukan ke SRS v1.3: 001 struktur (web statis + API Flask modular), 002 model dimuat di Flask, 003 Logistic Regression (Tabel 3.8), 004 tanpa HbA1c (**Proposed**, menunggu dosen), 005 MySQL XAMPP, 006 login wajib + sesi cookie, 007 Groq (**Proposed**, cabang `fitur-asisten` belum digabung). Status Accepted perlu dikonfirmasi kelompok. NIM dan dosen masih [ISI].
- [x] Gabung `fitur-asisten` ke `main` (2026-11-30, commit `5d95715`, tanpa konflik; uji sebelum push: `test_asisten.py` 15/15, `test_api.py` lulus, `test_auth.py` 61/61). File coba-coba teman (`selebw.html`, `helmi.html`, teks acak `m,g,ffg,h` di `game.html` baris 25) ikut masuk `main` dan sengaja dibiarkan (keputusan Tresure).
- [x] Perbaikan visual (2026-11-30, cabang `perbaikan-visual` di atas `main`; hanya tampilan: `index.html`, `css/style.css`, `css/animasi.css`, `js/app.js`, `js/animasi.js`; `app.py`/`auth.py`/model/dataset tidak disentuh; semua `id`/`name` lama tetap). (1) Hasil cek: batang + angka skor jingga untuk risiko tinggi/hijau untuk rendah, angka naik dari 0 (angka akhir = skor API), lencana ikon SVG. (2) Ikon menu + tombol menu HP jadi SVG. (3) Kontras: 49 warna teks pucat digelapkan (>= 4,5:1, `--muted` kini `#5d7069`); judul kartu Edukasi kuning/krem sebelumnya ~1,5:1. (4) Efek terangkat saat hover hanya untuk kartu Edukasi (yang bisa diklik). (5) Animasi judul per kata hanya h1, sekali per halaman. (6) Hanya Motion; GSAP + ScrollTrigger tidak dimuat lagi (file `js/vendor/gsap.min.js` dan `ScrollTrigger.min.js` masih ada, belum diputuskan dihapus). (7) Ikon berputar di tombol Proses/Masuk/Simpan sandi; kerangka (skeleton) di Riwayat dan Dasbor Admin saat pertama dimuat. (8) Riwayat kosong: ikon + tombol "Mulai cek risiko". (10) Transisi antar-halaman (View Transitions API, mati bila "kurangi gerakan"). (11) Toast untuk aksi berhasil (hasil tersimpan, hapus riwayat, masuk/keluar, aksi admin). (12) Grafik tren "skor risiko model" di Riwayat (>= 2 pemeriksaan, maks. 20; lingkaran = rendah, belah ketupat = tinggi karena warna hijau/jingga CVD ΔE 7,0; tooltip + keyboard). Tidak dikerjakan: (9) ilustrasi hero (sudah memakai maskot dokter), (13) mode gelap (keputusan Tresure). Diuji di Edge headless (CDP lewat Node): no. 1-3 20/20, no. 4-8 18/19, no. 10-12 19/19 (sekali gagal 4 cek saat uji dijalankan beruntun, tidak terulang di 3 percobaan berikutnya; data selalu tersimpan); `test_api.py` lulus, `test_auth.py` 61/61. **Masalah lama (bukan dari perubahan ini):** Dasbor Admin di HP 390 px melebar 11 px karena 2 panel grafik (terbukti sama sebelum perubahan). Digabung ke `main` 2026-12-01 (fast-forward ke `e379b50`, tanpa konflik); uji di `main` sebelum push: `test_asisten.py` 15/15, `test_api.py` lulus (401 tanpa login; 1%/99%/98%), `test_auth.py` 61/61.
- [x] Cetak/simpan PDF + kendali data pribadi (2026-12-01, cabang `fitur-cetak-data` di atas `main`; disetujui Tresure, saran no. 1 dan 3). (1) Tombol "Cetak / simpan PDF" di kartu Hasil dan tombol "Cetak" per baris di Riwayat: lembar A4 1 halaman (nama, waktu, 7 data + berat/tinggi, hasil, skor risiko model, faktor, rekomendasi, disclaimer) lewat jendela cetak browser (`@media print`, hanya aktif saat tombol dipakai lewat kelas `body.mencetak`; Ctrl+P biasa tidak terpengaruh). Cetakan dari Riwayat tanpa faktor/rekomendasi karena tidak disimpan di database (ada catatan di lembar). (2) Panel "Data saya" di halaman Akun: `GET /riwayat/ekspor.csv` (hanya data sendiri, format seperti ekspor admin) dan `DELETE /auth/akun` (wajib kata sandi + centang "paham", 5 salah/15 menit = 429, admin ditolak 403, riwayat ikut terhapus, sesi berakhir). Teks privasi di Akun dan Profil diperbarui. File: `auth.py`, `index.html`, `js/app.js`, `css/style.css`, `test_auth.py`; `app.py`/model/dataset tidak disentuh. Diuji: `test_auth.py` 72/72 (11 baru, no. 62-72), `test_api.py` lulus (401; 1%/99%/98%), `test_asisten.py` 15/15, uji tampilan Edge headless 19/20; satu-satunya yang gagal (Riwayat 411 px di HP) adalah efek uji yang mengecilkan jendela dari 1280 px. Di browser yang langsung dibuka 390 px, lebar halaman selalu 390 (60 kali pengukuran, termasuk saat toast tampil). SRS belum diperbarui. Belum di-merge ke `main`.
- [ ] Laporan
