# Anggota 5 — Profil, Database, dan Struktur Website

Dokumentasi teknis untuk bagian **Anggota 5**.

File yang dipelajari:

- `profil.xhtml`
- `simpan_profil.php`
- `ubah_password.php`
- `koneksi.php`
- `database/atlof_db.sql`
- `.htaccess`

Fokus:

- edit profil;
- ganti password;
- koneksi MySQL;
- struktur tiga tabel;
- primary key, foreign key, dan relasi antartabel;
- pengaturan halaman utama.

Catatan tambahan: halaman profil juga memakai `ubah_foto_profil.php` untuk foto profil, meski tidak tercantum dalam daftar utama.

---

## 1. Gambaran Besar

Bagian ini mengelola identitas pengguna, akses database, dan pengaturan dasar website.

```mermaid
flowchart LR
    A[profil.xhtml] -->|POST| B[simpan_profil.php]
    A -->|POST| C[ubah_password.php]
    A -->|POST| D[ubah_foto_profil.php]
    B -->|UPDATE users| E[(MySQL)]
    C -->|UPDATE users.password| E
    D -->|UPDATE users.foto| E

    F[koneksi.php] -->|mysqli_connect| E
    G[database/atlof_db.sql] -->|CREATE TABLE| E
    H[.htaccess] -->|DirectoryIndex + MIME| I[Web server]
```

---

## 2. Halaman `profil.xhtml`

Halaman ini menampilkan identitas dan menyediakan form edit profil serta ganti password.

Struktur:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Judul | `.profil-atas-judul`, `h1` | "Profil saya". |
| Avatar | `#avatar-profil`, `.avatar` | Foto atau inisial. |
| Nama | `#nama-profil` | Nama lengkap. |
| Email | `#email-profil` | Email akun. |
| Peran | `#label-peran-profil` | "Admin CS", hanya admin. |
| Teams | `#info-teams` | Kontak Microsoft Teams. |
| Kampus CS | `#info-kampus-cs` | Hanya admin. |
| Telepon | `#info-telepon` | WhatsApp layanan, hanya admin. |
| Identitas admin | `#identitas-admin`, `#identitas-wa` | Sembunyi untuk user biasa. |
| Ubah foto | `#tombol-ubah-foto`, `#input-foto-profil` | Memicu input file. |
| Hapus foto | `#tombol-hapus-foto` | Hanya muncul kalau ada foto. |
| Edit profil | `#tombol-edit-profil` | Buka `#form-profil`. |
| Ganti password | `#tombol-ganti-password` | Buka `#form-password`. |
| Keluar | `#tombol-logout` | Panggil `keluar()`. |
| Form profil | `#form-profil` | Nama, email (readonly), Teams, nomor CS. |
| Form password | `#form-password` | Password lama, baru, konfirmasi. |
| Batal | `.batal-profil` | Tutup form. |

### 2.1 Perbedaan user dan admin

| Elemen | User Biasa | Admin CS |
|---|---|---|
| `#label-peran-profil` | Disembunyikan | Ditampilkan |
| `#identitas-admin` | Disembunyikan | Ditampilkan |
| `#identitas-wa` | Disembunyikan | Ditampilkan |
| `#form-nomor-cs` | Disembunyikan | Ditampilkan |
| Email | Bisa diubah | Bisa diubah |
| Teams | Wajib | Opsional |
| Telepon | Tidak bisa diubah | Bisa diubah |

### 2.2 Upload foto profil

- Tombol "Ubah foto" memicu `#input-foto-profil` yang tersembunyi.
- File yang dipakai: JPG, PNG, WEBP.
- Maksimum ukuran: **2 MB**.
- Unggah ke `ubah_foto_profil.php`.
- Foto lama bisa dihapus dengan konfirmasi.

---

## 3. Backend `simpan_profil.php`

Endpoint JSON untuk memperbarui profil.

### 3.1 Autentikasi

```php
if (empty($_SESSION['is_logged_in'])) {
    balasProfil('error', 'Silakan masuk terlebih dahulu.', null, 401);
}
```

### 3.2 Input

Menerima JSON atau `$_POST`:

```text
nama, teams, telepon
```

### 3.3 Validasi

| Pemeriksaan | Syarat |
|---|---|
| Nama | Wajib, maksimal 100 karakter. |
| Teams | Maksimal 100 karakter. |
| Telepon | Maksimal 100 karakter. |
| Teams (non-admin) | Wajib. |
| Format Teams | `^\d{9}@students\.uajy\.ac\.id$`. |
| Telepon admin | Jika diisi, pola `^\+?[\d\s-]{8,20}$`. |

Non-admin **tidak boleh** mengubah nomor layanan CS. Nilai telepon dipertahankan dari session.

### 3.4 Update database

Admin CS:

```sql
UPDATE users SET nama = ?, teams = ?, telepon = ? WHERE id = ?
```

User biasa:

```sql
UPDATE users SET nama = ?, teams = ? WHERE id = ?
```

Semua pakai `mysqli_prepare()` dan `bind_param()`. Setelah sukses, session diupdate dan data terbaru dikembalikan ke frontend.

---

## 4. Backend `ubah_password.php`

Endpoint JSON untuk mengganti password.

### 4.1 Autentikasi

```php
if (empty($_SESSION['is_logged_in']) || !$_SESSION['is_logged_in']) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'Silakan masuk terlebih dahulu.']);
    exit;
}
```

### 4.2 Input

```text
password_lama, password_baru, konfirmasi
```

### 4.3 Validasi

1. Semua kolom wajib.
2. `password_baru === konfirmasi`.
3. `password_baru` minimal 8 karakter.

### 4.4 Verifikasi password lama

```php
$lamaCocok = false;
if (password_verify($passwordLama, $user['password'])) {
    $lamaCocok = true;
} elseif ($passwordLama === $user['password']) {
    $lamaCocok = true;
}
```

Fallback plaintext ada untuk data lama yang belum di-hash. Setelah verifikasi, password baru di-hash dengan `password_hash($passwordBaru, PASSWORD_DEFAULT)`.

### 4.5 Update

```sql
UPDATE users SET password = ? WHERE id = ?
```

Jika berhasil, balas JSON sukses. Form dibersihkan di frontend.

---

## 5. `koneksi.php`

Koneksi dasar ke MySQL.

```php
$host = 'localhost';
$user = 'root';
$pass = '';
$db   = 'atlof_db';

$conn = mysqli_connect($host, $user, $pass, $db);
```

Jika gagal:

- Jika request menerima JSON, balas JSON error dengan kode 500.
- Jika bukan, `die()` dengan pesan.

Karakter diatur ke `utf8mb4`:

```php
mysqli_set_charset($conn, 'utf8mb4');
```

Catatan: ini konfigurasi development XAMPP (root tanpa password). Untuk produksi, ganti kredensial dan simpan di luar root web.

---

## 6. `database/atlof_db.sql`

Skema database lengkap.

### 6.1 Pembuatan database

```sql
CREATE DATABASE IF NOT EXISTS `atlof_db`
DEFAULT CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;
```

### 6.2 Tabel `users`

```sql
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nama` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `teams` VARCHAR(100) DEFAULT NULL,
  `telepon` VARCHAR(25) DEFAULT NULL,
  `foto` VARCHAR(255) DEFAULT NULL,
  `role` ENUM('user', 'admin_cs') NOT NULL DEFAULT 'user',
  `kampus_cs` VARCHAR(50) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 6.3 Tabel `laporan`

```sql
CREATE TABLE IF NOT EXISTS `laporan` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT NOT NULL,
  `nama_barang` VARCHAR(150) NOT NULL,
  `jenis` ENUM('hilang', 'ditemukan') NOT NULL,
  `kategori` ENUM('tumbler', 'pakaian_jaket', 'elektronik', 'dompet_kartu', 'kunci', 'lainnya') NOT NULL,
  `tanggal` DATE NOT NULL,
  `lokasi` VARCHAR(50) NOT NULL,
  `detail_lokasi` VARCHAR(150) DEFAULT NULL,
  `penyimpanan` VARCHAR(50) DEFAULT NULL,
  `status` ENUM('masih_dicari', 'sudah_ditemukan', 'belum_dikembalikan', 'sudah_dikembalikan') NOT NULL,
  `status_cs` ENUM('menunggu', 'diterima', 'dikembalikan') DEFAULT NULL,
  `deskripsi` TEXT NOT NULL,
  `foto` VARCHAR(255) DEFAULT NULL,
  `telepon` VARCHAR(25) DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_laporan_user` (`user_id`),
  KEY `idx_laporan_status` (`status`),
  KEY `idx_laporan_penyimpanan` (`penyimpanan`),
  CONSTRAINT `fk_laporan_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 6.4 Tabel `serah_terima`

```sql
CREATE TABLE IF NOT EXISTS `serah_terima` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `laporan_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `kampus_cs` VARCHAR(50) NOT NULL,
  `jenis` ENUM('penerimaan', 'pengembalian') NOT NULL,
  `nama_pihak` VARCHAR(100) NOT NULL,
  `catatan` TEXT DEFAULT NULL,
  `waktu` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_laporan_jenis` (`laporan_id`, `jenis`),
  KEY `idx_serah_kampus` (`kampus_cs`),
  CONSTRAINT `fk_serah_laporan` FOREIGN KEY (`laporan_id`) REFERENCES `laporan` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_serah_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
```

### 6.5 ERD

```mermaid
erDiagram
    users ||--o{ laporan : "membuat"
    users ||--o{ serah_terima : "mencatat sebagai petugas"
    laporan ||--o{ serah_terima : "memiliki catatan"

    users {
        int id PK
        varchar nama
        varchar email UNIQUE
        varchar password
        varchar teams
        varchar telepon
        varchar foto
        enum role
        varchar kampus_cs
        timestamp created_at
    }

    laporan {
        int id PK
        int user_id FK
        varchar nama_barang
        enum jenis
        enum kategori
        date tanggal
        varchar lokasi
        varchar detail_lokasi
        varchar penyimpanan
        enum status
        enum status_cs
        text deskripsi
        varchar foto
        varchar telepon
    }

    serah_terima {
        int id PK
        int laporan_id FK
        int user_id FK
        varchar kampus_cs
        enum jenis
        varchar nama_pihak
        text catatan
        datetime waktu
    }
```

### 6.6 Relasi

| Relasi | Kolom | Tindakan saat hapus |
|---|---|---|
| `users → laporan` | `users.id` → `laporan.user_id` | `ON DELETE CASCADE` |
| `laporan → serah_terima` | `laporan.id` → `serah_terima.laporan_id` | `ON DELETE CASCADE` |
| `users → serah_terima` | `users.id` → `serah_terima.user_id` | `ON DELETE CASCADE` |

Artinya: hapus user akan menghapus laporan dan catatan serahnya. Hapus laporan akan menghapus catatan serahnya.

### 6.7 Seed data

Ada 4 admin CS (satu per kampus) dan beberapa user contoh. Password admin:

```text
cs1uajyATLOF
cs2uajyATLOF
cs3uajyATLOF
cs4uajyATLOF
```

Password user contoh: `Password123!`.

---

## 7. `.htaccess`

File ini mengatur perilaku web server, terutama di shared hosting.

```apache
# DirectoryIndex bawaan XAMPP tidak mencantumkan index.xhtml.
DirectoryIndex index.xhtml index.html index.php

# Pastikan shared hosting (mis. InfinityFree) tidak mengirim .xhtml sebagai text/plain.
AddType text/html .xhtml
AddType font/woff2 .woff2
AddType image/svg+xml .svg
```

Fungsi:

1. `DirectoryIndex index.xhtml` — saat membuka folder, server langsung menjalankan `index.xhtml`.
2. `AddType text/html .xhtml` — memastikan file `.xhtml` diproses sebagai HTML, bukan teks biasa.
3. `AddType font/woff2 .woff2` — supaya font woff2 dikenali browser.
4. `AddType image/svg+xml .svg` — supaya ikon SVG dikenali.

---

## 8. Fungsi JavaScript Terkait

| Fungsi | Baris | Peran |
|---|---:|---|
| `perbaruiProfil()` | 1346 | Tampilkan data profil. |
| `tampilkanForm(id)` | 1384 | Pindah antara data, form profil, dan form password. |
| `tutupFormProfil()` | 1392 | Kembali ke mode baca. |
| `keluar()` | 314 | Logout. |
| `simpanSesi()` | 216 | Simpan profil ke `sessionStorage`. |
| `dataAkun()` | 299 | Ambil profil dari cache. |
| `adalahAdmin()` | 304 | Cek role admin. |
| `cekTeams()` | 550 | Validasi email UAJY. |
| `bersihkan()` | 421 | Escape HTML. |
| `pesan()` | 178 | Toast notifikasi. |

### 8.1 Upload foto di JavaScript

1. Pilih file via `#input-foto-profil`.
2. Validasi tipe (JPG/PNG/WEBP) dan ukuran (maksimal 2 MB).
3. Kosongkan input agar file sama bisa dipilih lagi.
4. Kirim `FormData` ke `ubah_foto_profil.php`.
5. Jika sukses, perbarui `sessionStorage` dan render ulang profil.

### 8.2 Ganti password di JavaScript

1. Validasi minimal 8 karakter.
2. Validasi konfirmasi sama.
3. Kirim `FormData` ke `ubah_password.php`.
4. Jika sukses, reset form dan tutup.

---

## 9. Styling Profil

| Kelas | Peran |
|---|---|
| `.halaman-profil` | Pembungkus halaman profil. |
| `.profil-container` | Maksimal 820 px, di tengah. |
| `.profil-kartu` | Kartu profil, padding 34 px. |
| `.profil-atas` | Baris avatar + nama. |
| `.avatar` | Lingkaran 72 px, inisial atau foto. |
| `.profil-identitas` | Grid baris identitas. |
| `.detail-identitas` | Satu baris label + nilai. |
| `.nilai-kosong` | Nilai belum diisi, miring dan redup. |
| `.label-peran` | Badge peran admin. |
| `.panel-form` | Wadah form edit. |
| `.aksi-foto-profil` | Baris tombol foto. |
| `.tombol-bahaya` | Tombol hapus/Keluar, warna merah. |

---

## 10. Checklist Pengujian

1. Buka `profil.xhtml` tanpa login → dialihkan ke akses.
2. Login user biasa → tampilkan nama, email, Teams, avatar.
3. Login admin CS → tambahan kampus, peran, dan nomor WhatsApp muncul.
4. Edit profil dengan nama kosong → ditolak.
5. Edit profil dengan Teams bukan format UAJY → ditolak.
6. Edit profil admin → nomor WhatsApp bisa diubah.
7. Edit profil user biasa → nomor WhatsApp tidak berubah.
8. Simpan profil → data di session dan tampilan berubah.
9. Ganti password dengan password lama salah → ditolak.
10. Ganti password baru < 8 karakter → ditolak.
11. Ganti password konfirmasi berbeda → ditolak.
12. Ganti password benar → sukses, form dibersihkan.
13. Ubah foto profil → file > 2 MB ditolak, format salah ditolak.
14. Hapus foto → konfirmasi dulu, lalu foto hilang.
15. Buka `koneksi.php` langsung di browser → harus tidak menampilkan password/kredensial sensitif.

---

## 11. Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| Profil tidak muncul | Belum login atau session rusak | Login ulang. |
| Edit profil ditolak | Teams tidak sesuai format UAJY | Gunakan email mahasiswa. |
| Ganti password gagal | Password lama salah | Cek password yang benar. |
| Foto tidak berubah | Ukuran > 2 MB atau format salah | Periksa petunjuk. |
| Admin tidak melihat kampus | `kampus_cs` kosong di database | Isi kolom kampus admin. |
| `index.xhtml` tidak terbuka | `.htaccess` tidak aktif | Aktifkan `mod_dir` di Apache. |
| Font atau ikon tidak muncul | MIME type tidak dikenali | Pastikan `AddType` di `.htaccess`. |

---

## 12. Ringkasan

- Profil memakai `simpan_profil.php` untuk nama, Teams, dan nomor CS.
- Password diganti lewat `ubah_password.php` dengan verifikasi password lama.
- Password selalu di-hash dengan `bcrypt` (`password_hash` / `password_verify`).
- Database punya tiga tabel: `users`, `laporan`, `serah_terima`.
- Semua relasi pakai foreign key dengan `ON DELETE CASCADE`.
- `koneksi.php` adalah titik koneksi MySQL tunggal.
- `.htaccess` mengatur halaman utama dan tipe file `.xhtml`, font, serta SVG.
