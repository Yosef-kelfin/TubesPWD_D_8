# Anggota 4 — Admin CS dan Serah Terima (CRUD 2)

Dokumentasi teknis untuk bagian **Anggota 4**.

File yang dipelajari:

- `admin_cs.xhtml`
- `serah_terima.xhtml`
- `riwayat_serah_terima.xhtml`
- `serah_terima.php`

Dokumen ini menjelaskan alur **Dashboard Admin CS**, **pencatatan serah terima**, dan **riwayat serah terima** pada aplikasi ATLOF.

Cakupan:

- logika bisnis dan aturan validasi;
- fungsi JavaScript yang dipakai;
- struktur XHTML, `id`, dan `class`;
- endpoint PHP dan query database;
- relasi tabel MySQL;
- styling dan perilaku responsif.

---

## 1. Ringkasan Sistem

ATLOF membedakan dua peran:

| Peran      | Hak akses                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------- |
| `user`     | Membuat laporan, melihat katalog, mengelola laporan sendiri.                                |
| `admin_cs` | Mengelola barang temuan yang dititipkan di kampusnya, mencatat penerimaan dan pengembalian. |

Admin CS terikat pada satu kampus melalui kolom `users.kampus_cs`. Nilainya salah satu dari:

- `Kampus 1`
- `Kampus 2`
- `Kampus 3`
- `Kampus 4`

Barang dianggap titipan CS jika kolom `laporan.penyimpanan` bernilai persis:

```text
CS Kampus 1
CS Kampus 2
CS Kampus 3
CS Kampus 4
```

Karena itu admin Kampus 1 hanya melihat dan mengelola barang dengan `penyimpanan = 'CS Kampus 1'`.

---

## 2. Peta File

| File                         | Peran                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------ |
| `admin_cs.xhtml`             | Halaman dashboard Admin CS: ringkasan angka, pencarian, filter, daftar barang, pagination. |
| `serah_terima.xhtml`         | Halaman kelola satu barang: info barang, form penerimaan/pengembalian, riwayat barang.     |
| `riwayat_serah_terima.xhtml` | Halaman seluruh riwayat transaksi kampus: pencarian, filter jenis, pagination.             |
| `js/app.js`                  | Logika frontend: ambil data, filter, render, validasi form, kirim ke server.               |
| `serah_terima.php`           | API khusus serah terima: list, create, update, delete.                                     |
| `laporan.php`                | API laporan: list, detail, create, update, delete, status, status_cs.                      |
| `database/atlof_db.sql`      | Skema tabel `users`, `laporan`, `serah_terima`, dan seed data.                             |
| `css/style.css`              | Styling dashboard, form serah terima, kartu riwayat, dan responsif.                        |

---

## 3. Aktor dan Sumber Sesi

Saat login, `proses_login.php` menyimpan data berikut ke `$_SESSION`:

```php
$_SESSION['is_logged_in'] = true;
$_SESSION['user_id']      = (int) $user['id'];
$_SESSION['nama']         = $user['nama'];
$_SESSION['email']        = $user['email'];
$_SESSION['role']         = $user['role'];       // user | admin_cs
$_SESSION['kampus_cs']    = $user['kampus_cs'];  // Kampus 1..4
$_SESSION['teams']        = $user['teams'];
$_SESSION['telepon']      = $user['telepon'];
$_SESSION['foto']         = $user['foto'] ?? null;
```

Frontend menyimpan salinan ringan di `sessionStorage` melalui `muatSesiServer()`:

```text
atlofMasuk      = "ya"
atlofSesiServer = "ya"
atlofAkun       = { nama, email, teams, telepon, role, kampus_cs, foto }
```

`sessionStorage` hanya cache. Sumber kebenaran tetap sesi PHP dan MySQL.

---

## 4. Alur Bisnis End-to-End

### 4.1 Barang masuk ke CS

1. User atau Admin CS membuat laporan `ditemukan`.
2. User memilih penyimpanan, misalnya `CS Kampus 2`.
3. Server `laporan.php?aksi=create` mengisi:
    - `status = 'belum_dikembalikan'`
    - `status_cs = 'menunggu'` jika pembuat bukan admin kampus tersebut.
    - `status_cs = 'diterima'` jika yang membuat adalah admin kampus tersebut.
4. Barang muncul di dashboard admin kampus yang sesuai.

### 4.2 Admin mencatat penerimaan

1. Admin membuka `serah_terima.xhtml?id=ID_LAPORAN`.
2. JS memastikan laporan ada dan `penyimpanan = 'CS <kampus admin>'`.
3. Form otomatis berjudul **Catat penerimaan barang**.
4. Admin mengisi nama penyerah dan keterangan opsional.
5. `POST serah_terima.php?aksi=create` menyimpan baris `jenis = 'penerimaan'`.
6. Server menghitung ulang status:
    - `laporan.status_cs = 'diterima'`
    - `laporan.status = 'belum_dikembalikan'`

### 4.3 Admin mencatat pengembalian

1. Setelah penerimaan ada, form berubah menjadi **Catat pengembalian barang**.
2. Admin wajib mencentang konfirmasi verifikasi kepemilikan.
3. `POST serah_terima.php?aksi=create` menyimpan baris `jenis = 'pengembalian'`.
4. Server menghitung ulang status:
    - `laporan.status_cs = 'dikembalikan'`
    - `laporan.status = 'sudah_dikembalikan'`
5. Form disembunyikan karena alur sudah selesai.

### 4.4 Sequence diagram

```mermaid
sequenceDiagram
    actor Admin as Admin CS
    participant UI as serah_terima.xhtml + app.js
    participant API as serah_terima.php
    participant DB as MySQL

    Admin->>UI: Buka ?id=ID_LAPORAN
    UI->>API: GET ?aksi=list
    API->>DB: SELECT catatan WHERE kampus_cs = ?
    DB-->>API: daftar catatan
    API-->>UI: JSON
    UI-->>Admin: tampilkan status dan riwayat

    Admin->>UI: isi form lalu simpan
    UI->>API: POST ?aksi=create
    API->>DB: validasi laporan dan jenis berikutnya
    API->>DB: INSERT serah_terima
    API->>DB: UPDATE laporan status_cs dan status
    API-->>UI: JSON sukses

    UI->>API: GET ?aksi=list (refresh)
    UI-->>Admin: render ulang status dan riwayat
```

---

## 5. Aturan Status dan Validasi

### 5.1 Status yang dipakai

| Kolom                | Nilai                | Arti                                  |
| -------------------- | -------------------- | ------------------------------------- |
| `laporan.status`     | `masih_dicari`       | Laporan barang hilang masih dicari.   |
| `laporan.status`     | `sudah_ditemukan`    | Barang hilang sudah ditemukan.        |
| `laporan.status`     | `belum_dikembalikan` | Barang temuan belum dikembalikan.     |
| `laporan.status`     | `sudah_dikembalikan` | Barang temuan sudah dikembalikan.     |
| `laporan.status_cs`  | `menunggu`           | Belum dicatat diterima CS.            |
| `laporan.status_cs`  | `diterima`           | Sudah dicatat diterima CS.            |
| `laporan.status_cs`  | `dikembalikan`       | Sudah dicatat dikembalikan.           |
| `serah_terima.jenis` | `penerimaan`         | Catatan barang diterima CS.           |
| `serah_terima.jenis` | `pengembalian`       | Catatan barang diserahkan ke pemilik. |

### 5.2 Urutan wajib

```mermaid
stateDiagram-v2
    [*] --> menunggu
    menunggu --> diterima: catat penerimaan
    diterima --> dikembalikan: catat pengembalian + verifikasi
    dikembalikan --> diterima: hapus catatan pengembalian
    diterima --> menunggu: hapus catatan penerimaan
```

Aturan:

1. Pengembalian tidak boleh dicatat sebelum penerimaan.
2. Penerimaan tidak boleh dihapus selama pengembalian masih ada.
3. Satu laporan hanya boleh punya satu penerimaan dan satu pengembalian.
4. Pengembalian wajib centang verifikasi kepemilikan.
5. Admin hanya boleh mengelola catatan kampusnya sendiri.
6. Edit catatan hanya boleh mengubah `nama_pihak` dan `catatan`.
7. Jenis transaksi dan barang tidak boleh diubah lewat form edit.

### 5.3 Kapan catatan serah terima dihapus otomatis

Saat laporan diubah lewat `laporan.php?aksi=update`:

- jika `jenis` berubah, atau
- jika `penyimpanan` berubah,

maka semua baris `serah_terima` untuk laporan itu dihapus. Tujuannya agar catatan lama tidak menempel pada barang yang berbeda.

Saat laporan dihapus, semua catatan serah terima ikut terhapus karena foreign key `ON DELETE CASCADE`.

---

## 6. Database

### 6.1 Tabel `users`

| Kolom       | Tipe                    | Keterangan                                            |
| ----------- | ----------------------- | ----------------------------------------------------- |
| `id`        | INT PK AI               | ID pengguna.                                          |
| `nama`      | VARCHAR(100)            | Nama lengkap.                                         |
| `email`     | VARCHAR(100) UNIQUE     | Email login.                                          |
| `password`  | VARCHAR(255)            | Hash password.                                        |
| `teams`     | VARCHAR(100)            | Email Microsoft Teams.                                |
| `telepon`   | VARCHAR(25)             | Nomor WhatsApp; untuk Admin CS menjadi nomor layanan. |
| `foto`      | VARCHAR(255)            | Path foto profil.                                     |
| `role`      | ENUM('user','admin_cs') | Peran pengguna.                                       |
| `kampus_cs` | VARCHAR(50)             | Kampus yang dikelola Admin CS.                        |

### 6.2 Tabel `laporan`

Kolom penting untuk serah terima:

| Kolom         | Tipe                                       | Keterangan                                   |
| ------------- | ------------------------------------------ | -------------------------------------------- |
| `id`          | INT PK AI                                  | ID laporan.                                  |
| `user_id`     | INT FK                                     | Pembuat laporan.                             |
| `jenis`       | ENUM('hilang','ditemukan')                 | Jenis laporan.                               |
| `penyimpanan` | VARCHAR(50)                                | `CS Kampus 1..4`, `Dibawa penemu`, atau `-`. |
| `status`      | ENUM                                       | Status utama laporan.                        |
| `status_cs`   | ENUM('menunggu','diterima','dikembalikan') | Status penanganan CS.                        |
| `status_cs`   | NULL                                       | Barang tidak dititipkan di CS.               |

Indeks yang relevan:

- `idx_laporan_status`
- `idx_laporan_penyimpanan`
- `fk_laporan_user` → `users.id` dengan `ON DELETE CASCADE`

### 6.3 Tabel `serah_terima`

| Kolom        | Tipe                              | Keterangan                                  |
| ------------ | --------------------------------- | ------------------------------------------- |
| `id`         | INT PK AI                         | ID catatan.                                 |
| `laporan_id` | INT FK                            | Laporan yang ditangani.                     |
| `user_id`    | INT FK                            | Admin CS yang mencatat.                     |
| `kampus_cs`  | VARCHAR(50)                       | Kampus petugas.                             |
| `jenis`      | ENUM('penerimaan','pengembalian') | Jenis transaksi.                            |
| `nama_pihak` | VARCHAR(100)                      | Nama penyerah atau penerima.                |
| `catatan`    | TEXT                              | Keterangan tambahan opsional.               |
| `waktu`      | DATETIME                          | Waktu transaksi; diisi `NOW()` oleh server. |

Constraint penting:

```sql
UNIQUE KEY uniq_laporan_jenis (laporan_id, jenis)
```

Artinya satu laporan tidak bisa punya dua penerimaan atau dua pengembalian.

Foreign key:

```sql
FOREIGN KEY (laporan_id) REFERENCES laporan(id) ON DELETE CASCADE
FOREIGN KEY (user_id)    REFERENCES users(id)   ON DELETE CASCADE
```

### 6.4 ERD

```mermaid
erDiagram
    users ||--o{ laporan : "membuat"
    users ||--o{ serah_terima : "mencatat sebagai petugas"
    laporan ||--o{ serah_terima : "memiliki catatan"

    users {
        int id PK
        varchar nama
        varchar email
        varchar telepon
        enum role
        varchar kampus_cs
    }

    laporan {
        int id PK
        int user_id FK
        enum jenis
        varchar penyimpanan
        enum status
        enum status_cs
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

---

## 7. Backend PHP

### 7.1 Endpoint `serah_terima.php`

| Metode | Endpoint                                  | Fungsi                                    |
| ------ | ----------------------------------------- | ----------------------------------------- |
| GET    | `serah_terima.php?aksi=list`              | Daftar catatan untuk kampus admin.        |
| GET    | `serah_terima.php?aksi=list&laporan_id=1` | Daftar catatan untuk satu laporan.        |
| POST   | `serah_terima.php?aksi=create`            | Simpan penerimaan atau pengembalian baru. |
| POST   | `serah_terima.php?aksi=update`            | Ubah nama pihak atau keterangan.          |
| POST   | `serah_terima.php?aksi=delete`            | Hapus catatan.                            |

### 7.2 Autentikasi

Semua aksi wajib memenuhi:

```php
$_SESSION['is_logged_in'] === true
$_SESSION['role'] === 'admin_cs'
$_SESSION['kampus_cs'] !== ''
$_SESSION['user_id'] > 0
```

Jika gagal:

- `401` → belum login.
- `403` → bukan Admin CS.

### 7.3 Aksi `list`

Query:

```sql
SELECT s.*, u.nama AS petugas, u.email AS email_cs, l.nama_barang
FROM serah_terima s
INNER JOIN users u ON u.id = s.user_id
INNER JOIN laporan l ON l.id = s.laporan_id
WHERE s.kampus_cs = ?
ORDER BY s.id DESC
```

Jika `laporan_id` dikirim, ditambahkan:

```sql
AND s.laporan_id = ?
```

Hasil dipetakan oleh `ubahCatatanSerah()` menjadi JSON:

```json
{
    "id": 10,
    "id_laporan": 25,
    "kampus_cs": "Kampus 2",
    "email_cs": "cs2uajy@gmail.com",
    "jenis": "penerimaan",
    "nama_pihak": "Budi",
    "catatan": "Kondisi baik",
    "petugas": "Admin CS Kampus 2",
    "waktu": "30-11-2026 10:15",
    "nama_barang": "Tumbler biru"
}
```

### 7.4 Aksi `create`

Langkah server:

1. Pastikan request `POST`.
2. Ambil `laporan_id`, `nama_pihak`, `catatan`, `cek_verifikasi`.
3. Validasi:
    - `laporan_id > 0`
    - `nama_pihak` tidak kosong
    - panjang `nama_pihak` maksimal 100
4. Ambil laporan dari database.
5. Tolak jika laporan tidak ada (`404`).
6. Tolak jika `laporan.penyimpanan !== 'CS ' . $kampus` (`403`).
7. Hitung catatan yang sudah ada:
    - belum ada penerimaan → jenis baru `penerimaan`
    - sudah ada penerimaan, belum ada pengembalian → jenis baru `pengembalian`
    - keduanya ada → tolak (`400`)
8. Jika jenis `pengembalian`, wajib `cek_verifikasi` bernilai `1`, `on`, `true`, atau `ya`.
9. Insert:

```sql
INSERT INTO serah_terima
(laporan_id, user_id, kampus_cs, jenis, nama_pihak, catatan, waktu)
VALUES (?, ?, ?, ?, ?, ?, NOW())
```

10. Panggil `sinkronStatusLaporan()`.
11. Kembalikan baris baru sebagai JSON.

### 7.5 Aksi `update`

Hanya mengubah:

- `nama_pihak`
- `catatan`

Validasi:

1. `id` valid.
2. Catatan ada.
3. `catatan.kampus_cs === $kampus`.

Jenis transaksi dan `laporan_id` tidak diubah. Status laporan tidak perlu disinkronkan karena tidak berubah.

### 7.6 Aksi `delete`

Validasi:

1. `id` valid.
2. Catatan ada.
3. `catatan.kampus_cs === $kampus`.

Aturan tambahan:

- Jika yang dihapus `penerimaan`, server mengecek apakah masih ada `pengembalian`.
- Jika ada, penghapusan ditolak dengan pesan:

```text
Hapus catatan pengembalian terlebih dahulu sebelum menghapus penerimaan.
```

Setelah delete berhasil, `sinkronStatusLaporan()` dipanggil ulang.

### 7.7 Fungsi `sinkronStatusLaporan()`

Fungsi ini adalah sumber perhitungan status.

```php
$diterima = false;
$kembali  = false;

// loop semua catatan laporan
if ($baris['jenis'] === 'penerimaan') $diterima = true;
if ($baris['jenis'] === 'pengembalian') $kembali = true;

$statusCs = $kembali ? 'dikembalikan' : ($diterima ? 'diterima' : 'menunggu');
$status   = $kembali ? 'sudah_dikembalikan' : 'belum_dikembalikan';
```

Lalu:

```sql
UPDATE laporan SET status_cs = ?, status = ? WHERE id = ?
```

Catatan: penghitungan ini selalu dari seluruh catatan, bukan menambah/mengurangi angka. Jadi hasilnya tetap benar walau ada edit atau hapus.

### 7.8 Endpoint `laporan.php?aksi=status_cs`

Endpoint ini juga bisa mengubah status CS, tetapi **UI utama tidak memakainya**. UI serah terima memakai `serah_terima.php`.

Aturan endpoint ini:

- hanya `admin_cs`
- status valid: `menunggu`, `diterima`, `dikembalikan`
- barang harus `penyimpanan = 'CS ' . $kampus`
- tidak boleh melompat dari `menunggu` langsung ke `dikembalikan`

### 7.9 Kode HTTP yang dipakai

| Kode  | Arti                                            |
| ----- | ----------------------------------------------- |
| `200` | Berhasil.                                       |
| `400` | Input tidak valid atau aturan bisnis dilanggar. |
| `401` | Belum login.                                    |
| `403` | Bukan admin, atau bukan barang kampusnya.       |
| `404` | Laporan atau catatan tidak ditemukan.           |
| `405` | Metode HTTP salah.                              |
| `500` | Kesalahan database/server.                      |

### 7.10 Keamanan query

Semua query memakai `mysqli_prepare()` dan `mysqli_stmt_bind_param()`. Tidak ada input user yang ditempel langsung ke SQL.

---

## 8. Frontend XHTML

### 8.1 `admin_cs.xhtml`

Struktur utama:

| Bagian     | Elemen                                                                                     | Keterangan                            |
| ---------- | ------------------------------------------------------------------------------------------ | ------------------------------------- |
| Header     | `.header-utama`, `.navbar`, `#menu-akun`                                                   | Header dan tombol akun.               |
| Judul      | `.halaman-admin.dashboard-cs`, `#subjudul-admin`                                           | Judul dan nama kampus.                |
| Ringkasan  | `.ringkasan-admin`, `#admin-total`, `#admin-menunggu`, `#admin-diterima`, `#admin-selesai` | Empat angka ringkasan.                |
| Kontak     | `.baris-kontak-cs`, `#nomor-wa-admin`                                                      | Nomor WhatsApp layanan.               |
| Filter     | `#cari-admin`, `#filter-status-admin`                                                      | Pencarian dan filter status.          |
| Hasil      | `#jumlah-hasil-admin`, `#daftar-admin`, `#kosong-admin`                                    | Jumlah hasil, daftar, keadaan kosong. |
| Pagination | `#halaman-dashboard`, `#admin-sebelumnya`, `#info-halaman-admin`, `#admin-berikutnya`      | Navigasi halaman.                     |

`#daftar-admin` sengaja kosong. Isinya dibuat oleh JavaScript.

`#kosong-admin` dan `#halaman-dashboard` awalnya `display: none`.

### 8.2 `serah_terima.xhtml`

| Bagian         | Elemen                                                                                                                   | Keterangan                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Kembali        | `.link-kembali`                                                                                                          | Kembali ke dashboard.                      |
| Kepala         | `.serah-kepala`                                                                                                          | Judul halaman dan tombol riwayat.          |
| Keadaan kosong | `#serah-tidak-ada`                                                                                                       | Muncul jika barang bukan milik kampus ini. |
| Konten         | `#serah-konten`                                                                                                          | Awalnya tersembunyi.                       |
| Info barang    | `#serah-nama-barang`, `#serah-status-badge`, `#serah-id-laporan`, `#serah-kampus`, `#serah-penyimpanan`, `#serah-status` | Identitas dan status barang.               |
| Form           | `#form-serah-baru`, `#id-catatan-edit-baru`, `#jenis-serah-tampil`, `#nama-pihak-serah`, `#keterangan-serah-baru`        | Form penerimaan/pengembalian.              |
| Verifikasi     | `#konfirmasi-kembali`, `#cek-verifikasi-serah`                                                                           | Hanya tampil untuk pengembalian.           |
| Tombol         | `#tombol-simpan-serah`, `#batal-edit-serah`                                                                              | Simpan dan batal edit.                     |
| Riwayat        | `#riwayat-barang-serah`, `#kosong-riwayat-barang`                                                                        | Daftar catatan barang ini.                 |

`#jenis-serah-tampil` adalah input `readonly`. Nilainya diisi JS, bukan user.

`#batal-edit-serah` awalnya `display: none` dan hanya muncul saat mode edit.

### 8.3 `riwayat_serah_terima.xhtml`

| Bagian     | Elemen                                                                                       | Keterangan                  |
| ---------- | -------------------------------------------------------------------------------------------- | --------------------------- |
| Judul      | `#keterangan-riwayat-cs`                                                                     | Nama kampus.                |
| Filter     | `#cari-riwayat-cs`, `#jenis-riwayat-cs`                                                      | Pencarian dan filter jenis. |
| Jumlah     | `#jumlah-riwayat-cs`                                                                         | Jumlah catatan yang cocok.  |
| Daftar     | `#daftar-riwayat-cs`, `#riwayat-cs-kosong`                                                   | Daftar dan keadaan kosong.  |
| Pagination | `#halaman-riwayat-cs`, `#riwayat-sebelumnya`, `#info-halaman-riwayat`, `#riwayat-berikutnya` | Navigasi halaman.           |

---

## 9. JavaScript

Semua fungsi ada di `js/app.js`.

### 9.1 Lapisan data

| Fungsi                 | Baris | Fungsi                                                                 |
| ---------------------- | ----: | ---------------------------------------------------------------------- |
| `mintaJson(url, opsi)` |    92 | Pembungkus `fetch`, hasil `{ ok, data }`.                              |
| `kirimData(url, data)` |   110 | POST `FormData` dengan header AJAX.                                    |
| `muatSesiServer()`     |   125 | Sinkronisasi sesi PHP ke `sessionStorage`.                             |
| `muatLaporanServer()`  |   172 | Ambil `laporan.php?aksi=list` ke `cacheLaporan`.                       |
| `muatSerahServer()`    |   197 | Ambil `serah_terima.php?aksi=list` ke `cacheSerah`, hanya untuk admin. |

### 9.2 Utilitas

| Fungsi                        | Baris | Fungsi                                 |
| ----------------------------- | ----: | -------------------------------------- |
| `dataAkun()`                  |   299 | Profil dari `sessionStorage`.          |
| `adalahAdmin()`               |   304 | Cek login dan `role === 'admin_cs'`.   |
| `pesan(isi)`                  |   234 | Toast notifikasi.                      |
| `bersihkan(nilai)`            |   503 | Escape HTML sebelum masuk `innerHTML`. |
| `buatKartu(b)`                |   543 | Merakit HTML kartu barang.             |
| `tampilkanBarang(id, daftar)` |   580 | Render daftar kartu ke elemen.         |

### 9.3 Dashboard Admin CS

| Fungsi                   | Baris | Fungsi                                                                  |
| ------------------------ | ----: | ----------------------------------------------------------------------- |
| `statusCS(b)`            |  1710 | Menentukan status efektif: `status_cs`, fallback ke `status`.           |
| `namaStatusCS(status)`   |  1717 | Label: Menunggu diterima / Diterima CS / Sudah dikembalikan.            |
| `daftarBarangCS()`       |  1725 | Filter `jenis === 'ditemukan'` dan `penyimpanan === 'CS ' + kampus_cs`. |
| `tampilkanDashboardCS()` |  1746 | Hitung ringkasan, filter, urutkan, pagination, render.                  |
| `siapkanDashboardCS()`   |  1839 | Pasang event pencarian, filter, tombol halaman, lalu render.            |

Detail `tampilkanDashboardCS()`:

1. Ambil `daftarBarangCS()`.
2. Baca `#cari-admin` dan `#filter-status-admin`.
3. Hitung `menunggu`, `diterima`, `dikembalikan`.
4. Cocokkan nama atau id dengan kata kunci.
5. Urutkan `id` terbesar di atas.
6. Isi `#subjudul-admin`, empat angka, dan `#nomor-wa-admin`.
7. Pagination 4 item per halaman.
8. Render `.baris-admin` ke `#daftar-admin`.
9. Tampilkan/sembunyikan `#kosong-admin` dan `#halaman-dashboard`.

### 9.4 Serah terima

| Fungsi                                            | Baris | Fungsi                                                   |
| ------------------------------------------------- | ----: | -------------------------------------------------------- |
| `semuaCatatan()`                                  |  1869 | Ambil `cacheSerah` atau array kosong.                    |
| `catatanKampusSaya()`                             |  1875 | Filter catatan berdasarkan `kampus_cs` admin.            |
| `cariCatatan(id)`                                 |  1886 | Cari satu catatan di kampus sendiri.                     |
| `adaCatatan(daftar, idLaporan, jenis, kecualiId)` |  1897 | Cek duplikasi jenis per laporan.                         |
| `namaJenisSerah(jenis)`                           |  1907 | Label Penerimaan/Pengembalian.                           |
| `metaSerah(label, nilai, lebarPenuh)`             |  1914 | Merakit satu baris meta kartu riwayat.                   |
| `barangSerahSaya(idLaporan)`                      |  1946 | Pastikan laporan ada di daftar titipan kampus sendiri.   |
| `riwayatUntukBarang(idLaporan)`                   |  1956 | Catatan satu laporan, urut terbaru.                      |
| `jenisBerikutnyaSerah(daftar)`                    |  1976 | Mesin status: `penerimaan` → `pengembalian` → `selesai`. |
| `tampilkanHalamanSerah()`                         |  1990 | Render info barang, status, form, dan riwayat.           |
| `mulaiEditSerah(idCatatan)`                       |  2094 | Isi form dengan catatan yang dipilih.                    |
| `batalEditSerah()`                                |  2120 | Keluar dari mode edit.                                   |
| `hapusCatatanSerah(idCatatan)`                    |  2127 | Konfirmasi lalu hapus catatan.                           |
| `siapkanHalamanSerah()`                           |  2167 | Baca `?id=`, pasang event, render awal.                  |

### 9.5 Riwayat

| Fungsi                 | Baris | Fungsi                                                       |
| ---------------------- | ----: | ------------------------------------------------------------ |
| `tampilkanRiwayatCS()` |  2255 | Gabungkan catatan dengan barang, filter, pagination, render. |
| `siapkanRiwayatCS()`   |  2334 | Pasang event pencarian, filter, tombol halaman.              |

Detail `tampilkanRiwayatCS()`:

1. Ambil `catatanKampusSaya()`.
2. Untuk setiap catatan, cari barangnya lewat `barangSerahSaya()`.
3. Lewati catatan yang barangnya sudah tidak terlihat.
4. Cocokkan kata kunci dengan nama barang, id, atau nama pihak.
5. Filter jenis: `semua`, `penerimaan`, `pengembalian`.
6. Urutkan `id` terbesar di atas.
7. Pagination 8 catatan per halaman.
8. Render ke `#daftar-riwayat-cs`.

### 9.6 Bootstrap

| Fungsi            | Baris | Fungsi                                            |
| ----------------- | ----: | ------------------------------------------------- |
| `renderHalaman()` |  2360 | Panggil render sesuai elemen yang ada di halaman. |
| `mulai()`         |  2399 | Fase 1 cache, fase 2 sinkron server.              |

`renderHalaman()` memanggil:

```js
siapkanDashboardCS();
siapkanHalamanSerah();
siapkanRiwayatCS();
```

Masing-masing fungsi langsung keluar jika elemennya tidak ada. Jadi satu file JS aman dipakai semua halaman.

### 9.7 Alur submit form serah

1. `#form-serah-baru.onsubmit` mencegah reload.
2. Ambil `#nama-pihak-serah` dan `#keterangan-serah-baru`.
3. Nama wajib diisi.
4. Jika `idCatatanEditSerah` terisi → `aksi=update`.
5. Jika mode baru:
    - hitung `jenisBerikutnyaSerah()`
    - tolak jika `selesai`
    - wajib centang `#cek-verifikasi-serah` untuk pengembalian
    - konfirmasi `confirm()`
    - kirim `laporan_id`, `nama_pihak`, `catatan`, `cek_verifikasi`
6. Kirim `POST serah_terima.php?aksi=create|update`.
7. Jika sukses:
    - `muatLaporanServer()`
    - `muatSerahServer()`
    - reset `idCatatanEditSerah`
    - render ulang
    - tampilkan toast sukses.

---

## 10. Styling

### 10.1 Token warna

Dari `:root` di `css/style.css`:

```css
--warna-primer: #0b467a;
--warna-primer-terang: #0a5896;
--warna-emas: #f3ad1b;
--warna-teks: #1f2937;
--warna-teks-muda: #536379;
--warna-latar: #eef3f9;
```

Status:

```css
--status-menunggu-latar: #fff7e6;
--status-menunggu-teks: #9a6700;
--status-menunggu-border: #f0d19a;
--status-diterima-latar: #e7f1fb;
--status-diterima-teks: #07558c;
--status-diterima-border: #c6dcf0;
--status-selesai-latar: #e8f7ee;
--status-selesai-teks: #1c6b45;
--status-selesai-border: #bfe5cf;
```

### 10.2 Kelas dashboard

| Kelas                 | Fungsi                          |
| --------------------- | ------------------------------- |
| `.halaman-admin`      | Pembungkus halaman admin.       |
| `.dashboard-cs`       | Layout dashboard Admin CS.      |
| `.judul-dashboard`    | Baris judul dan tombol.         |
| `.tombol-dashboard`   | Grup tombol dashboard.          |
| `.ringkasan-admin`    | Grid empat kartu angka.         |
| `.angka-admin`        | Kartu angka ringkasan.          |
| `.panel-admin`        | Baris info dan kontak CS.       |
| `.baris-kontak-cs`    | Kotak nomor WhatsApp layanan.   |
| `.filter-dashboard`   | Baris pencarian dan filter.     |
| `.cari-dashboard`     | Kolom pencarian.                |
| `.status-dashboard`   | Kolom filter status.            |
| `.jumlah-hasil-admin` | Teks jumlah hasil.              |
| `.daftar-admin`       | Grid kartu barang.              |
| `.baris-admin`        | Satu baris barang di dashboard. |
| `.info-admin`         | Foto dan info barang.           |
| `.kontrol-admin`      | Area tombol aksi.               |
| `.halaman-dashboard`  | Baris pagination.               |
| `.kosong`             | Kotak keadaan kosong.           |

### 10.3 Kelas serah terima

| Kelas                           | Fungsi                           |
| ------------------------------- | -------------------------------- |
| `.halaman-serah`                | Pembungkus halaman serah terima. |
| `.serah-kepala`                 | Header gradien halaman.          |
| `.serah-kepala-teks`            | Blok judul header.               |
| `.serah-info-barang`            | Kartu info barang.               |
| `.serah-info-kepala`            | Baris nama dan badge status.     |
| `.serah-info-grid`              | Grid tiga kotak info.            |
| `.serah-info-kotak`             | Satu kotak info.                 |
| `.serah-info-label`             | Label kecil info.                |
| `.serah-status`                 | Teks status dengan titik warna.  |
| `.serah-status-badge`           | Badge status berbentuk pil.      |
| `.layout-serah-baru`            | Grid dua kolom form dan riwayat. |
| `.layout-serah-baru.tanpa-form` | Mode selesai: satu kolom.        |
| `.kotak-form`                   | Kartu form.                      |
| `.kotak-daftar-serah`           | Kartu riwayat barang.            |
| `.serah-list`                   | Wadah daftar riwayat.            |
| `.serah-kosong`                 | Keadaan kosong riwayat.          |
| `.serah-item`                   | Satu kartu catatan.              |
| `.serah-item-atas`              | Bagian atas kartu catatan.       |
| `.serah-judul`                  | Judul dan waktu catatan.         |
| `.serah-waktu`                  | Waktu transaksi.                 |
| `.serah-jenis`                  | Badge jenis transaksi.           |
| `.serah-jenis.pengembalian`     | Warna hijau untuk pengembalian.  |
| `.serah-meta`                   | Grid metadata catatan.           |
| `.serah-meta-item`              | Satu item metadata.              |
| `.serah-meta-label`             | Label metadata.                  |
| `.serah-meta-nilai`             | Nilai metadata.                  |
| `.serah-meta-item.lebar-penuh`  | Item selebar dua kolom.          |
| `.serah-id`                     | ID laporan pada kartu riwayat.   |
| `.filter-riwayat-cs`            | Grid filter riwayat.             |
| `.serah-jumlah`                 | Teks jumlah catatan.             |
| `.serah-pagination`             | Baris pagination riwayat.        |

### 10.4 Kelas yang dibuat JavaScript

Dashboard:

```text
.baris-admin
.info-admin
.kontrol-admin
.lencana
.menunggu / .diterima / .selesai
.tombol
.tombol-outline
.tombol-kecil
```

Serah terima:

```text
.serah-item
.serah-item.penerimaan
.serah-item.pengembalian
.serah-item-atas
.serah-judul
.serah-waktu
.serah-jenis
.serah-jenis.penerimaan
.serah-jenis.pengembalian
.serah-meta
.serah-meta-item
.serah-meta-item.lebar-penuh
.serah-meta-label
.serah-meta-nilai
.serah-id
.aksi
.tombol
.tombol-outline
.tombol-kecil
.tombol-bahaya
```

### 10.5 Responsif

| Breakpoint          | Perubahan                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `max-width: 1100px` | Kartu dari 3 kolom jadi 2 kolom.                                                                         |
| `max-width: 980px`  | Header tidak sticky; menu bisa digeser.                                                                  |
| `max-width: 900px`  | `.layout-serah-baru` jadi satu kolom; filter dashboard wrap; ringkasan admin 2 kolom.                    |
| `max-width: 700px`  | `.daftar-admin` satu kolom; `.filter-riwayat-cs` satu kolom; kontrol admin lebar penuh; pagination wrap. |
| `max-width: 520px`  | `.ringkasan-admin` satu kolom; `.serah-meta` satu kolom; tombol aksi melebar.                            |

---

## 11. Daftar Lengkap `id` dan `class`

### 11.1 `admin_cs.xhtml`

`id`:

```text
admin-berikutnya, admin-diterima, admin-menunggu, admin-sebelumnya,
admin-selesai, admin-total, cari-admin, daftar-admin, filter-status-admin,
halaman-dashboard, info-halaman-admin, jumlah-hasil-admin, kosong-admin,
menu-akun, nomor-wa-admin, subjudul-admin
```

`class`:

```text
angka-admin, bagian, baris-kontak-cs, cari-dashboard, container,
daftar-admin, dashboard-cs, filter-dashboard, footer-bawah, footer-isi,
footer-kampus, footer-menu, footer-merk, footer-tentang, footer-utama,
halaman-admin, halaman-dashboard, header-utama, judul-bagian,
judul-dashboard, jumlah-hasil-admin, kosong, logo, menu-akun, menu-links,
navbar, panel-admin, ringkasan-admin, status-dashboard, subjudul, teks-abu,
teks-emas, tombol, tombol-dashboard, tombol-kecil, tombol-kuning,
tombol-outline
```

### 11.2 `serah_terima.xhtml`

`id`:

```text
batal-edit-serah, cek-verifikasi-serah, form-serah-baru,
id-catatan-edit-baru, jenis-serah-tampil, judul-form-serah-baru,
keterangan-form-serah, keterangan-serah-baru, konfirmasi-kembali,
kosong-riwayat-barang, kotak-form-serah, label-pihak-serah, menu-akun,
nama-pihak-serah, riwayat-barang-serah, serah-id-laporan, serah-kampus,
serah-konten, serah-nama-barang, serah-penyimpanan, serah-status,
serah-status-badge, serah-tidak-ada, tombol-simpan-serah
```

`class`:

```text
aksi, bagian, bantuan, centang, container, field, footer-bawah, footer-isi,
footer-kampus, footer-menu, footer-merk, footer-tentang, footer-utama,
halaman-serah, header-utama, kotak-daftar-serah, kotak-form,
layout-serah-baru, link-kembali, logo, menu-akun, menu-links, navbar,
serah-info-barang, serah-info-grid, serah-info-kepala, serah-info-kotak,
serah-info-label, serah-kepala, serah-kepala-teks, serah-kosong,
serah-list, serah-status, serah-status-badge, teks-abu, teks-emas, tombol,
tombol-kecil, tombol-kuning, tombol-outline, tombol-putih
```

### 11.3 `riwayat_serah_terima.xhtml`

`id`:

```text
cari-riwayat-cs, daftar-riwayat-cs, halaman-riwayat-cs,
info-halaman-riwayat, jenis-riwayat-cs, jumlah-riwayat-cs,
keterangan-riwayat-cs, menu-akun, riwayat-berikutnya, riwayat-cs-kosong,
riwayat-sebelumnya
```

`class`:

```text
bagian, container, field, filter-riwayat-cs, footer-bawah, footer-isi,
footer-kampus, footer-menu, footer-merk, footer-tentang, footer-utama,
halaman-serah, header-utama, judul-bagian, kotak-form, link-kembali, logo,
menu-akun, menu-links, navbar, serah-jumlah, serah-kosong, serah-list,
serah-pagination, subjudul, teks-abu, teks-emas, tombol, tombol-kecil,
tombol-kuning, tombol-outline
```

---

## 12. Contoh Data dan Perhitungan

Misalnya:

| Tabel          | Data                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `users`        | id 2, nama Admin CS Kampus 2, role `admin_cs`, kampus `Kampus 2`                                       |
| `laporan`      | id 25, jenis `ditemukan`, penyimpanan `CS Kampus 2`, status `belum_dikembalikan`, status_cs `menunggu` |
| `serah_terima` | belum ada                                                                                              |

Setelah admin mencatat penerimaan:

| Kolom                     | Nilai                |
| ------------------------- | -------------------- |
| `serah_terima.jenis`      | `penerimaan`         |
| `serah_terima.nama_pihak` | `Budi`               |
| `serah_terima.user_id`    | `2`                  |
| `serah_terima.kampus_cs`  | `Kampus 2`           |
| `laporan.status_cs`       | `diterima`           |
| `laporan.status`          | `belum_dikembalikan` |

Setelah admin mencatat pengembalian:

| Kolom                     | Nilai                |
| ------------------------- | -------------------- |
| `serah_terima.jenis`      | `pengembalian`       |
| `serah_terima.nama_pihak` | `Budi`               |
| `laporan.status_cs`       | `dikembalikan`       |
| `laporan.status`          | `sudah_dikembalikan` |

Jika catatan pengembalian dihapus:

- `status_cs` kembali `diterima`
- `status` kembali `belum_dikembalikan`

Jika catatan penerimaan kemudian dihapus:

- `status_cs` kembali `menunggu`
- `status` tetap `belum_dikembalikan`

---

## 13. Checklist Pengujian

1. Login sebagai Admin CS Kampus 1.
2. Buka `admin_cs.xhtml`.
3. Pastikan hanya barang `penyimpanan = 'CS Kampus 1'` yang muncul.
4. Pastikan angka total, menunggu, diterima, dan selesai sesuai.
5. Coba cari berdasarkan nama dan id.
6. Coba filter status.
7. Buka salah satu barang.
8. Catat penerimaan tanpa mengisi nama → harus ditolak.
9. Catat penerimaan dengan nama → status menjadi `diterima`.
10. Coba catat pengembalian tanpa centang verifikasi → harus ditolak.
11. Catat pengembalian dengan centang → status menjadi `dikembalikan`.
12. Coba hapus penerimaan saat pengembalian ada → harus ditolak.
13. Hapus pengembalian lalu hapus penerimaan → status kembali.
14. Buka `serah_terima.xhtml?id=` milik kampus lain → harus menampilkan "Barang tidak ditemukan".
15. Buka `riwayat_serah_terima.xhtml`.
16. Coba pencarian dan filter jenis.
17. Pastikan pagination bekerja.
18. Refresh halaman → data tetap benar karena diambil dari MySQL.

---

## 14. Troubleshooting

| Gejala                            | Penyebab umum                                                  | Solusi                                                           |
| --------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------- |
| Barang tidak muncul di dashboard  | `penyimpanan` bukan persis `CS Kampus X`.                      | Cek nilai di tabel `laporan`.                                    |
| Status tetap menunggu             | Belum ada catatan penerimaan.                                  | Catat penerimaan.                                                |
| Pengembalian ditolak              | Belum ada penerimaan atau checkbox verifikasi belum dicentang. | Catat penerimaan dulu, centang verifikasi.                       |
| Data lama tidak punya `status_cs` | Laporan dibuat sebelum alur serah terima.                      | Fallback JS memakai `status`; catat penerimaan untuk melengkapi. |
| Perubahan tidak terlihat          | Cache `sessionStorage` masih lama.                             | Refresh halaman; cache akan disegarkan dari server.              |
| Admin tidak bisa mengelola        | `kampus_cs` kosong atau bukan `admin_cs`.                      | Cek tabel `users` dan sesi login.                                |
| Nomor WhatsApp kosong             | `users.telepon` admin belum diisi.                             | Isi lewat halaman profil.                                        |

---

## 15. Glossary

| Istilah                    | Arti                                                                 |
| -------------------------- | -------------------------------------------------------------------- |
| **Admin CS**               | Petugas customer service kampus yang mengelola barang titipan.       |
| **Titipan**                | Barang temuan yang disimpan di CS kampus.                            |
| **Penerimaan**             | Catatan bahwa CS sudah menerima barang secara fisik.                 |
| **Pengembalian**           | Catatan bahwa barang sudah diserahkan ke pemilik yang terverifikasi. |
| **`status_cs`**            | Status penanganan barang dari sudut pandang CS.                      |
| **`kampus_cs`**            | Kampus tempat admin bertugas.                                        |
| **Petugas**                | Admin CS yang mencatat transaksi.                                    |
| **Pihak**                  | Nama penyerah saat penerimaan, atau nama penerima saat pengembalian. |
| **Verifikasi kepemilikan** | Pengecekan bahwa penerima benar-benar pemilik barang.                |

---

## 16. Ringkasan Singkat

- Dashboard Admin CS hanya menampilkan barang titipan kampusnya.
- Status barang dihitung dari catatan `serah_terima`, bukan diketik manual.
- Urutan wajib: penerimaan → pengembalian.
- Pengembalian wajib verifikasi kepemilikan.
- Semua aksi server memakai prepared statement dan cek kampus.
- Frontend memakai `sessionStorage` sebagai cache, MySQL sebagai sumber data.
- Satu laporan hanya boleh punya satu penerimaan dan satu pengembalian.
