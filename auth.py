"""
Login, riwayat di database, dan fitur admin (Flask Blueprint, didaftarkan di app.py).

Ringkasan endpoint:
  POST   /auth/daftar                      daftar akun user (wajib setuju penyimpanan data)
  POST   /auth/masuk                       login ({"sebagai": "admin"} = tab Admin, hanya akun admin)
  POST   /auth/keluar                      logout
  GET    /auth/saya                        akun yang sedang login
  POST   /auth/ganti-sandi                 ganti kata sandi sendiri (wajib kirim sandi lama)
  GET    /riwayat                          riwayat milik sendiri
  DELETE /riwayat                          hapus semua riwayat milik sendiri
  GET    /admin/statistik                  (admin) jumlah pengguna, pemeriksaan, % risiko tinggi
  GET    /admin/pengguna                   (admin) daftar pengguna
  PATCH  /admin/pengguna/<id>              (admin) aktifkan / nonaktifkan akun
  DELETE /admin/pengguna/<id>              (admin) hapus akun user permanen (wajib kirim email sebagai konfirmasi)
  POST   /admin/pengguna/<id>/reset-sandi  (admin) buat sandi sementara untuk user yang lupa sandi
  GET    /admin/grafik                     (admin) jumlah pemeriksaan per hari (14 hari) + total tinggi/rendah
  GET    /admin/ekspor.csv                 (admin) unduh semua riwayat sebagai CSV
  GET    /admin/pengguna/<id>/riwayat      (admin) riwayat seorang pengguna
  DELETE /admin/pengguna/<id>/riwayat      (admin) hapus semua riwayat seorang pengguna
  DELETE /admin/riwayat/<id>               (admin) hapus satu riwayat

Lupa kata sandi (keputusan 2026-11-15): website lokal tidak mengirim email, jadi pengguna menghubungi admin.
Admin membuat sandi sementara; selama wajib_ganti_sandi = 1, akun hanya bisa memakai /auth/saya,
/auth/ganti-sandi, dan /auth/keluar (cek risiko, riwayat, dan admin ditolak) sampai sandinya diganti.
"""
import csv
import datetime
import io
import json
import re
import secrets
import time
from functools import wraps
from flask import Blueprint, Response, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash
import db

bp = Blueprint("auth", __name__)
POLA_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PESAN_DB_MATI = "Database belum menyala. Nyalakan MySQL di XAMPP Control Panel, lalu coba lagi."

# Batas percobaan login gagal (disimpan di memori; hilang saat API dimatikan)
MAKS_GAGAL, JEDA_DETIK = 5, 15 * 60
_gagal = {}


def galat(pesan, kode=400):
    return jsonify({"error": pesan}), kode


@bp.errorhandler(db.DatabaseMati)
def _db_mati(_):
    return galat(PESAN_DB_MATI, 503)


def data_json():
    d = request.get_json(silent=True)
    return d if isinstance(d, dict) else {}


def publik(u):
    """Data akun yang aman dikirim ke browser (tanpa password_hash)."""
    return {"id": u["id"], "nama": u["nama"], "email": u["email"], "peran": u["peran"],
            "wajib_ganti_sandi": bool(u.get("wajib_ganti_sandi"))}


def pengguna_sekarang(izinkan_sandi_sementara=False):
    """Akun yang sedang login, atau None. Dicek ulang ke database agar akun yang dinonaktifkan langsung keluar.
    Akun yang masih memakai sandi sementara dari admin dianggap belum masuk (None), kecuali izinkan_sandi_sementara=True
    (dipakai /auth/saya dan /auth/ganti-sandi). Karena itu /predict di app.py juga menolaknya."""
    uid = session.get("user_id")
    if not uid:
        return None
    try:
        u = db.ambil("SELECT id, nama, email, peran, aktif, wajib_ganti_sandi FROM users WHERE id=%s", (uid,), satu=True)
    except db.DatabaseMati:
        return None
    if not u or not u["aktif"]:
        session.clear()
        return None
    if u["wajib_ganti_sandi"] and not izinkan_sandi_sementara:
        return None
    return u


PESAN_GANTI_DULU = "Ganti kata sandi sementara Anda terlebih dahulu di halaman Akun."


def wajib_login(fn):
    @wraps(fn)
    def bungkus(*a, **kw):
        u = pengguna_sekarang(izinkan_sandi_sementara=True)
        if not u:
            return galat("Silakan masuk terlebih dahulu.", 401)
        if u["wajib_ganti_sandi"]:
            return galat(PESAN_GANTI_DULU, 403)
        return fn(u, *a, **kw)
    return bungkus


def wajib_admin(fn):
    @wraps(fn)
    def bungkus(*a, **kw):
        u = pengguna_sekarang(izinkan_sandi_sementara=True)
        if not u:
            return galat("Silakan masuk terlebih dahulu.", 401)
        if u["wajib_ganti_sandi"]:
            return galat(PESAN_GANTI_DULU, 403)
        if u["peran"] != "admin":
            return galat("Halaman ini hanya untuk admin.", 403)
        return fn(u, *a, **kw)
    return bungkus


def simpan_riwayat(nilai, skor, label):
    """Dipanggil dari /predict. Menyimpan hasil bila pengguna sedang login. Mengembalikan True bila tersimpan."""
    u = pengguna_sekarang()
    if not u:
        return False
    try:
        db.ubah("INSERT INTO riwayat (user_id, input, skor, label) VALUES (%s, %s, %s, %s)",
                (u["id"], json.dumps(nilai), round(skor, 4), label))
        return True
    except db.DatabaseMati:
        return False


def baris_riwayat(r):
    return {"id": r["id"], "waktu": r["waktu"].strftime("%Y-%m-%d %H:%M"), "label": r["label"],
            "skor": float(r["skor"]), "input": json.loads(r["input"])}


# ------------------------------------------------------------------ akun
@bp.post("/auth/daftar")
def daftar():
    d = data_json()
    nama = str(d.get("nama", "")).strip()
    email = str(d.get("email", "")).strip().lower()
    sandi = str(d.get("password", ""))
    if not 2 <= len(nama) <= 100:
        return galat("Nama wajib diisi (2-100 karakter).")
    if not POLA_EMAIL.match(email) or len(email) > 190:
        return galat("Format email tidak valid.")
    if not 8 <= len(sandi) <= 128:
        return galat("Kata sandi minimal 8 karakter.")
    if d.get("setuju") is not True:
        return galat("Anda perlu menyetujui penyimpanan hasil cek risiko untuk membuat akun.")
    if db.ambil("SELECT id FROM users WHERE email=%s", (email,), satu=True):
        return galat("Email sudah terdaftar. Silakan masuk.", 409)
    uid, _ = db.ubah("INSERT INTO users (nama, email, password_hash, peran, setuju_simpan) "
                     "VALUES (%s, %s, %s, 'user', NOW())", (nama, email, generate_password_hash(sandi)))
    session.clear()
    session["user_id"] = uid
    return jsonify({"pesan": "Akun berhasil dibuat.", "pengguna": {"id": uid, "nama": nama, "email": email, "peran": "user",
                                                           "wajib_ganti_sandi": False}}), 201


@bp.post("/auth/masuk")
def masuk():
    d = data_json()
    email = str(d.get("email", "")).strip().lower()
    sandi = str(d.get("password", ""))
    kunci = f"{request.remote_addr}|{email}"
    gagal = [t for t in _gagal.get(kunci, []) if time.time() - t < JEDA_DETIK]
    if len(gagal) >= MAKS_GAGAL:
        return galat("Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.", 429)
    u = db.ambil("SELECT * FROM users WHERE email=%s", (email,), satu=True)
    if not u or not check_password_hash(u["password_hash"], sandi):
        _gagal[kunci] = gagal + [time.time()]
        return galat("Email atau kata sandi salah.", 401)
    if not u["aktif"]:
        return galat("Akun ini dinonaktifkan oleh admin.", 403)
    if d.get("sebagai") == "admin" and u["peran"] != "admin":
        return galat("Akun ini bukan admin. Gunakan tab Masuk.", 403)
    _gagal.pop(kunci, None)
    session.clear()
    session["user_id"] = u["id"]
    return jsonify({"pesan": "Berhasil masuk.", "pengguna": publik(u)})


@bp.post("/auth/keluar")
def keluar():
    session.clear()
    return jsonify({"pesan": "Berhasil keluar."})


@bp.get("/auth/saya")
def saya():
    u = pengguna_sekarang(izinkan_sandi_sementara=True)
    return jsonify({"masuk": bool(u), "pengguna": publik(u) if u else None})


@bp.post("/auth/ganti-sandi")
def ganti_sandi():
    """Ganti kata sandi sendiri. Wajib login dan wajib tahu sandi lama (juga dipakai untuk mengganti sandi sementara)."""
    u = pengguna_sekarang(izinkan_sandi_sementara=True)
    if not u:
        return galat("Silakan masuk terlebih dahulu.", 401)
    d = data_json()
    lama, baru = str(d.get("password_lama", "")), str(d.get("password_baru", ""))
    kunci = f"ganti|{u['id']}"
    gagal = [t for t in _gagal.get(kunci, []) if time.time() - t < JEDA_DETIK]
    if len(gagal) >= MAKS_GAGAL:
        return galat("Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.", 429)
    baris = db.ambil("SELECT password_hash FROM users WHERE id=%s", (u["id"],), satu=True)
    if not baris or not check_password_hash(baris["password_hash"], lama):
        _gagal[kunci] = gagal + [time.time()]
        return galat("Kata sandi lama salah.")
    if not 8 <= len(baru) <= 128:
        return galat("Kata sandi baru minimal 8 karakter.")
    if baru == lama:
        return galat("Kata sandi baru harus berbeda dari kata sandi lama.")
    db.ubah("UPDATE users SET password_hash=%s, wajib_ganti_sandi=0 WHERE id=%s", (generate_password_hash(baru), u["id"]))
    _gagal.pop(kunci, None)
    return jsonify({"pesan": "Kata sandi berhasil diganti.", "pengguna": publik({**u, "wajib_ganti_sandi": 0})})


# ------------------------------------------------------------------ riwayat milik sendiri
@bp.get("/riwayat")
@wajib_login
def riwayat_saya(u):
    rows = db.ambil("SELECT * FROM riwayat WHERE user_id=%s ORDER BY waktu DESC, id DESC LIMIT 100", (u["id"],))
    return jsonify({"riwayat": [baris_riwayat(r) for r in rows]})


@bp.delete("/riwayat")
@wajib_login
def hapus_riwayat_saya(u):
    _, n = db.ubah("DELETE FROM riwayat WHERE user_id=%s", (u["id"],))
    return jsonify({"pesan": f"{n} riwayat dihapus.", "dihapus": n})


# ------------------------------------------------------------------ kendali data pribadi (2026-12-01)
KOLOM_CSV_SAYA = ["waktu", "gender", "age", "bmi", "blood_glucose_level", "hypertension",
                  "heart_disease", "smoking_history", "skor", "label"]


@bp.get("/riwayat/ekspor.csv")
@wajib_login
def ekspor_csv_saya(u):
    """Unduh data saya: hanya riwayat milik akun yang sedang masuk."""
    rows = db.ambil("SELECT waktu, input, skor, label FROM riwayat WHERE user_id=%s ORDER BY waktu DESC, id DESC", (u["id"],))
    buf = io.StringIO()
    tulis = csv.writer(buf, delimiter=";")
    tulis.writerow(["nama", sel_aman(u["nama"])])
    tulis.writerow(["email", sel_aman(u["email"])])
    tulis.writerow([])
    tulis.writerow(KOLOM_CSV_SAYA)
    for r in rows:
        x = json.loads(r["input"])
        tulis.writerow([sel_aman(v) for v in [r["waktu"].strftime("%Y-%m-%d %H:%M"), x.get("gender"), x.get("age"), x.get("bmi"),
                        x.get("blood_glucose_level"), x.get("hypertension"), x.get("heart_disease"),
                        x.get("smoking_history"), float(r["skor"]), r["label"]]])
    nama_file = f"data_saya_healthcheck_{datetime.date.today().isoformat()}.csv"
    return Response("﻿" + buf.getvalue(), mimetype="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{nama_file}"', "Cache-Control": "no-store"})


@bp.delete("/auth/akun")
@wajib_login
def hapus_akun_saya(u):
    """Hapus akun sendiri beserta seluruh riwayat (ON DELETE CASCADE). Wajib kata sandi. Admin tidak boleh (agar admin tidak habis)."""
    if u["peran"] == "admin":
        return galat("Akun admin tidak dapat dihapus dari website.", 403)
    d = data_json()
    kunci = f"hapus|{u['id']}"
    gagal = [t for t in _gagal.get(kunci, []) if time.time() - t < JEDA_DETIK]
    if len(gagal) >= MAKS_GAGAL:
        return galat("Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.", 429)
    if d.get("paham") is not True:
        return galat("Centang pernyataan bahwa penghapusan tidak dapat dibatalkan.")
    baris = db.ambil("SELECT password_hash FROM users WHERE id=%s", (u["id"],), satu=True)
    if not baris or not check_password_hash(baris["password_hash"], str(d.get("password", ""))):
        _gagal[kunci] = gagal + [time.time()]
        return galat("Kata sandi salah. Akun tidak dihapus.")
    db.ubah("DELETE FROM users WHERE id=%s", (u["id"],))
    _gagal.pop(kunci, None)
    session.clear()
    return jsonify({"pesan": "Akun dan seluruh riwayat Anda sudah dihapus."})


# ------------------------------------------------------------------ admin
@bp.get("/admin/statistik")
@wajib_admin
def statistik(_):
    p = db.ambil("SELECT COUNT(*) AS total, COALESCE(SUM(aktif), 0) AS aktif FROM users WHERE peran='user'", satu=True)
    r = db.ambil("SELECT COUNT(*) AS total, COALESCE(SUM(label='Risiko tinggi'), 0) AS tinggi, "
                 "COALESCE(SUM(waktu >= NOW() - INTERVAL 7 DAY), 0) AS minggu_ini FROM riwayat", satu=True)
    total, tinggi = int(r["total"]), int(r["tinggi"])
    return jsonify({
        "pengguna": int(p["total"]), "pengguna_aktif": int(p["aktif"]),
        "pemeriksaan": total, "pemeriksaan_7_hari": int(r["minggu_ini"]),
        "risiko_tinggi": tinggi, "persen_risiko_tinggi": round(100 * tinggi / total, 1) if total else 0.0,
    })


@bp.get("/admin/pengguna")
@wajib_admin
def daftar_pengguna(_):
    rows = db.ambil(
        "SELECT u.id, u.nama, u.email, u.peran, u.aktif, u.wajib_ganti_sandi, u.dibuat, COUNT(r.id) AS jumlah, MAX(r.waktu) AS terakhir "
        "FROM users u LEFT JOIN riwayat r ON r.user_id = u.id GROUP BY u.id ORDER BY u.dibuat DESC")
    return jsonify({"pengguna": [{
        "id": x["id"], "nama": x["nama"], "email": x["email"], "peran": x["peran"], "aktif": bool(x["aktif"]),
        "wajib_ganti_sandi": bool(x["wajib_ganti_sandi"]),
        "dibuat": x["dibuat"].strftime("%Y-%m-%d"), "jumlah_pemeriksaan": int(x["jumlah"]),
        "terakhir": x["terakhir"].strftime("%Y-%m-%d %H:%M") if x["terakhir"] else None} for x in rows]})


@bp.patch("/admin/pengguna/<int:uid>")
@wajib_admin
def ubah_status(admin, uid):
    aktif = data_json().get("aktif")
    if not isinstance(aktif, bool):
        return galat("Kirim {\"aktif\": true} atau {\"aktif\": false}.")
    if uid == admin["id"]:
        return galat("Admin tidak dapat menonaktifkan akunnya sendiri.")
    if not db.ambil("SELECT id FROM users WHERE id=%s", (uid,), satu=True):
        return galat("Pengguna tidak ditemukan.", 404)
    db.ubah("UPDATE users SET aktif=%s WHERE id=%s", (int(aktif), uid))
    return jsonify({"pesan": "Akun diaktifkan." if aktif else "Akun dinonaktifkan.", "aktif": aktif})


@bp.get("/admin/pengguna/<int:uid>/riwayat")
@wajib_admin
def riwayat_pengguna(_, uid):
    u = db.ambil("SELECT id, nama, email, peran FROM users WHERE id=%s", (uid,), satu=True)
    if not u:
        return galat("Pengguna tidak ditemukan.", 404)
    rows = db.ambil("SELECT * FROM riwayat WHERE user_id=%s ORDER BY waktu DESC, id DESC", (uid,))
    return jsonify({"pengguna": u, "riwayat": [baris_riwayat(r) for r in rows]})


@bp.delete("/admin/pengguna/<int:uid>/riwayat")
@wajib_admin
def hapus_riwayat_pengguna(_, uid):
    _, n = db.ubah("DELETE FROM riwayat WHERE user_id=%s", (uid,))
    return jsonify({"pesan": f"{n} riwayat dihapus.", "dihapus": n})


@bp.delete("/admin/riwayat/<int:rid>")
@wajib_admin
def hapus_satu_riwayat(_, rid):
    _, n = db.ubah("DELETE FROM riwayat WHERE id=%s", (rid,))
    if not n:
        return galat("Riwayat tidak ditemukan.", 404)
    return jsonify({"pesan": "Riwayat dihapus.", "dihapus": n})


@bp.delete("/admin/pengguna/<int:uid>")
@wajib_admin
def hapus_akun(admin, uid):
    """Hapus akun user beserta seluruh riwayatnya (ON DELETE CASCADE). Tidak bisa dibatalkan."""
    if uid == admin["id"]:
        return galat("Admin tidak dapat menghapus akunnya sendiri.")
    u = db.ambil("SELECT id, email, peran FROM users WHERE id=%s", (uid,), satu=True)
    if not u:
        return galat("Pengguna tidak ditemukan.", 404)
    if u["peran"] == "admin":
        return galat("Akun admin tidak dapat dihapus dari website.", 403)
    if str(data_json().get("konfirmasi_email", "")).strip().lower() != u["email"]:
        return galat("Email konfirmasi tidak sama. Akun tidak dihapus.")
    db.ubah("DELETE FROM users WHERE id=%s", (uid,))
    return jsonify({"pesan": "Akun dan seluruh riwayatnya dihapus.", "dihapus": uid})


# Huruf/angka yang mudah dibedakan saat dibacakan atau diketik ulang (tanpa 0/O, 1/l/I)
HURUF_SANDI = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789"


@bp.post("/admin/pengguna/<int:uid>/reset-sandi")
@wajib_admin
def reset_sandi(admin, uid):
    """Lupa kata sandi: buat sandi sementara acak. Hanya ditampilkan sekali ke admin; pengguna wajib menggantinya."""
    if uid == admin["id"]:
        return galat("Untuk sandi Anda sendiri, gunakan form Ganti kata sandi di halaman Akun.")
    u = db.ambil("SELECT id, email, peran FROM users WHERE id=%s", (uid,), satu=True)
    if not u:
        return galat("Pengguna tidak ditemukan.", 404)
    if u["peran"] == "admin":
        return galat("Sandi akun admin tidak dapat direset dari website.", 403)
    sementara = "".join(secrets.choice(HURUF_SANDI) for _ in range(10))
    db.ubah("UPDATE users SET password_hash=%s, wajib_ganti_sandi=1 WHERE id=%s", (generate_password_hash(sementara), uid))
    for k in [k for k in _gagal if k.endswith("|" + u["email"])]:   # buka blokir login gagal untuk email ini
        _gagal.pop(k, None)
    r = jsonify({"pesan": "Sandi sementara dibuat. Berikan kepada pengguna secara langsung; sandi ini hanya ditampilkan sekali.",
                 "sandi_sementara": sementara, "email": u["email"]})
    r.headers["Cache-Control"] = "no-store"
    return r


HARI_GRAFIK = 14


@bp.get("/admin/grafik")
@wajib_admin
def grafik(_):
    hari_ini = db.ambil("SELECT CURDATE() AS d", satu=True)["d"]
    rows = db.ambil("SELECT DATE(waktu) AS d, COALESCE(SUM(label='Risiko tinggi'), 0) AS tinggi, "
                    "COALESCE(SUM(label<>'Risiko tinggi'), 0) AS rendah FROM riwayat "
                    "WHERE waktu >= CURDATE() - INTERVAL %s DAY GROUP BY DATE(waktu)", (HARI_GRAFIK - 1,))
    per_hari = {r["d"]: r for r in rows}
    harian = []
    for i in range(HARI_GRAFIK - 1, -1, -1):
        d = hari_ini - datetime.timedelta(days=i)
        r = per_hari.get(d, {"tinggi": 0, "rendah": 0})
        harian.append({"tanggal": d.isoformat(), "tinggi": int(r["tinggi"]), "rendah": int(r["rendah"])})
    t = db.ambil("SELECT COALESCE(SUM(label='Risiko tinggi'), 0) AS tinggi, "
                 "COALESCE(SUM(label<>'Risiko tinggi'), 0) AS rendah FROM riwayat", satu=True)
    return jsonify({"harian": harian, "total": {"tinggi": int(t["tinggi"]), "rendah": int(t["rendah"])}})


KOLOM_CSV = ["waktu", "nama", "email", "gender", "age", "bmi", "blood_glucose_level", "hypertension",
             "heart_disease", "smoking_history", "skor", "label"]


def sel_aman(v):
    """Cegah 'CSV injection': teks yang diawali = + - @ tidak dijalankan sebagai rumus oleh Excel."""
    v = "" if v is None else str(v)
    return "'" + v if v[:1] in ("=", "+", "-", "@", "\t", "\r") else v


@bp.get("/admin/ekspor.csv")
@wajib_admin
def ekspor_csv(_):
    rows = db.ambil("SELECT r.waktu, r.input, r.skor, r.label, u.nama, u.email FROM riwayat r "
                    "JOIN users u ON u.id = r.user_id ORDER BY r.waktu DESC, r.id DESC")
    buf = io.StringIO()
    tulis = csv.writer(buf, delimiter=";")   # titik koma: dibaca rapi oleh Excel berbahasa Indonesia
    tulis.writerow(KOLOM_CSV)
    for r in rows:
        x = json.loads(r["input"])
        tulis.writerow([sel_aman(v) for v in [r["waktu"].strftime("%Y-%m-%d %H:%M"), r["nama"], r["email"],
                        x.get("gender"), x.get("age"), x.get("bmi"), x.get("blood_glucose_level"),
                        x.get("hypertension"), x.get("heart_disease"), x.get("smoking_history"),
                        float(r["skor"]), r["label"]]])
    nama_file = f"riwayat_healthcheck_{datetime.date.today().isoformat()}.csv"
    return Response("\ufeff" + buf.getvalue(), mimetype="text/csv; charset=utf-8",   # \ufeff (BOM): agar Excel membaca UTF-8
                    headers={"Content-Disposition": f'attachment; filename="{nama_file}"', "Cache-Control": "no-store"})
