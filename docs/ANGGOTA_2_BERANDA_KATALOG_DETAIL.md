# Anggota 2 — Beranda, Katalog, dan Detail Barang

Dokumentasi teknis untuk bagian **Anggota 2**.

File yang dipelajari:

- `index.xhtml`
- `katalog.xhtml`
- `detail.xhtml`
- `laporan.php` (bagian `list` dan `detail`)

Fokus:

- cara mengambil laporan dari database;
- menampilkan kartu barang;
- pencarian dan filter;
- menampilkan detail berdasarkan `id`;
- query `SELECT`.

---

## 1. Gambaran Besar

Bagian ini adalah tampilan publik untuk mencari dan melihat barang hilang maupun ditemukan.

Alur umum:

```mermaid
flowchart LR
    A[Halaman XHTML] -->|DOM loaded| B[js/app.js render]
    B -->|fetch| C[laporan.php?aksi=list]
    C -->|SELECT join users| D[(MySQL)]
    D -->|JSON daftar| C
    C-->>B: cache sessionStorage
    B-->>A: render kartu barang

    E[detail.xhtml?id=12] -->|fetch| F[laporan.php?aksi=detail&id=12]
    F -->|SELECT by id| D
    F-->>E: JSON satu laporan
    E-->>A: render detail barang
```

Semua data asli ada di MySQL. JavaScript hanya ambil, cache sementara, lalu gambar ke layar.

---

## 2. Halaman `index.xhtml` — Beranda

Beranda berisi dua wajah:

1. **Pengunjung/tamu** — melihat petunjuk kerja dan tombol masuk.
2. **Pengguna login** — melihat 6 laporan terbaru.

Struktur penting:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Hero | `.hero`, `.hero-isi` | Pembuka berwarna biru. |
| Tiga langkah | `.tiga-langkah`, `.kartu-langkah`, `.nomor-langkah` | 01 Masuk, 02 Cari, 03 Hubungi. |
| Bagian cara | `#bagian-cara`, `.bagian-cara` | Ditampilkan untuk tamu. |
| Bagian terbaru | `#bagian-terbaru`, `.bagian-terbaru` | Ditampilkan untuk user login. |
| Grid terbaru | `#barang-terbaru`, `.grid-barang` | Wadah kartu 6 laporan. |
| Kosong | `#tidak-ada-terbaru` | Muncul kalau belum ada laporan. |
| Aksi tamu | `#aksi-beranda-tamu` | Tombol masuk atau daftar. |
| Aksi masuk | `#aksi-beranda-masuk` | Tombol katalog dan buat laporan. |

### 2.1 Logika JavaScript

```js
function tampilkanBeranda() {
    if (!ambil('bagian-cara') || !sudahMasuk()) return;

    ambil('bagian-cara').style.display = 'none';
    ambil('bagian-terbaru').style.display = 'block';
    ambil('aksi-beranda-tamu').style.display = 'none';
    ambil('aksi-beranda-masuk').style.display = 'flex';

    var terbaru = semuaLaporan().slice(0, 6);
    tampilkanBarang('barang-terbaru', terbaru);

    var kosong = ambil('tidak-ada-terbaru');
    if (kosong) kosong.style.display = terbaru.length ? 'none' : 'block';
}
```

- `semuaLaporan()` mengembalikan `cacheLaporan` dari `sessionStorage`.
- Jika kosong, grid dikosongkan.
- Maksimal 6 kartu.

---

## 3. Halaman `katalog.xhtml` — Katalog

Katalog menampilkan seluruh laporan dengan pencarian dan filter di sisi kiri.

Struktur penting:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Form pencarian | `#form-cari`, `.pencarian` | Form GET ke `katalog.xhtml`. |
| Input pencarian | `#cari` | Nama atau ciri barang. |
| Filter jenis | `#filter-jenis` | Hilang / Ditemukan / Semua. |
| Filter kategori | `#filter-kategori` | Tumbler, Pakaian, Elektronik, dll. |
| Filter lokasi | `#filter-lokasi` | Kampus 1-4, Lainnya. |
| Filter status | `#filter-status` | Masih dicari, belum dikembalikan, dll. |
| Tombol Terapkan | `#tombol-filter` | Memicu `filterBarang()`. |
| Tombol Reset | `#tombol-reset` | Mengosongkan semua filter. |
| Jumlah | `#jumlah-barang` | Teks "X laporan ditemukan". |
| Grid | `#semua-barang`, `.grid-katalog` | Daftar kartu. |
| Kosong | `#tidak-ada` | Muncul kalau tidak ada hasil. |

Layout `.layout-katalog`:

```css
grid-template-columns: 245px minmax(0, 1fr);
```

Kolom kiri `.panel-filter` sticky, kolom kanan daftar barang.

### 3.1 Fungsi `filterBarang()`

Pencarian dan filter dipakai secara **AND**:

```js
var kata = ambil('cari').value.toLowerCase();
var jenis = ambil('filter-jenis').value;
var kategori = ambil('filter-kategori').value;
var lokasi = ambil('filter-lokasi').value;
var status = ambil('filter-status').value;

var daftar = semuaLaporan();
for (var i = 0; i < daftar.length; i++) {
    var b = daftar[i];

    if ((b.nama + ' ' + b.lokasi + ' ' + b.deskripsi).toLowerCase().indexOf(kata) == -1) continue;
    if (jenis && b.jenis != jenis) continue;
    if (kategori && b.kategori != kategori) continue;
    if (lokasi && b.lokasi != lokasi) continue;
    if (status && b.status != status) continue;

    hasil.push(b);
}
```

Catatan: semua filtering terjadi di **browser** setelah `laporan.php?aksi=list` diambil sekali. Filter tidak dikirim ulang ke server.

Kata kunci dicocokkan pada `nama`, `lokasi`, dan `deskripsi`.

Hasil dirender ke `#semua-barang`, jumlah ditampilkan di `#jumlah-barang`, dan `#tidak-ada` ditampilkan kalau kosong.

Tombol Reset mengosongkan semua input lalu memanggil `filterBarang()` lagi.

---

## 4. Halaman `detail.xhtml` — Detail Barang

Halaman ini menampilkan satu laporan berdasarkan parameter `?id=`.

Struktur penting:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Kembali | `.link-kembali` | Kembali ke katalog. |
| Foto | `#detail-foto` | Foto barang. |
| Badge jenis | `#detail-jenis` | Hilang / Ditemukan. |
| Badge status | `#detail-status` | Menunggu / Diterima / Selesai. |
| Nama | `#detail-nama` | Nama barang. |
| Pelapor | `#detail-pelapor` | "Dilaporkan oleh ...". |
| Kategori | `#detail-kategori` | Nama kategori. |
| Kampus | `#detail-lokasi` | Nama lengkap kampus. |
| Tanggal | `#detail-tanggal` | Tanggal kejadian. |
| Penyimpanan | `#detail-simpan` | Lokasi penyimpanan. |
| Deskripsi | `#detail-deskripsi` | Teks deskripsi. |
| Kontak | `#detail-info-kontak` | Teks kontak. |
| Teams | `#detail-teams` | Tautan Microsoft Teams. |
| Error Teams | `#detail-teams-error` | Jika kosong. |
| Atur WA | `#detail-atur-wa` | Tombol admin. |
| WhatsApp | `#detail-whatsapp`, `#detail-whatsapp-link` | Tautan `wa.me`. |

### 4.1 Logika JavaScript

```js
function tampilkanDetail() {
    if (!ambil('detail-nama') || !sudahMasuk()) return;

    var detailId = Number(new URLSearchParams(window.location.search).get('id'));
    var detail = cariBarang(detailId);

    if (detail) {
        ambil('detail-foto').src = detail.gambar;
        teks('detail-nama', detail.nama);
        // ... jenis, status, pelapor, kategori, lokasi, dll.
    } else {
        teks('detail-nama', 'Laporan tidak ditemukan');
    }
}
```

`cariBarang()` mencari di `semuaLaporan()` berdasarkan `id`. Jika tidak ada, tampilkan "Laporan tidak_FOUND".

#### Kontak WhatsApp

JavaScript:

1. Jika barang dititipkan di CS (`penyimpanan` diawali `CS Kampus `), kontak diambil dari `telepon_cs`.
2. Jika nomor CS kosong dan admin kampus terkait, tampilkan tombol atur WhatsApp.
3. Jika tidak dititipkan CS, gunakan `teams` pelapor untuk tautan Microsoft Teams.
4. Nomor telepon dibersihkan dari karakter non-digit, lalu awalan `0` diganti `62` untuk `wa.me`.

```js
var nomorWhatsapp = telepon.replace(/[^0-9]/g, '');
if (nomorWhatsapp.charAt(0) == '0') nomorWhatsapp = '62' + nomorWhatsapp.slice(1);
```

---

## 5. Backend `laporan.php` — Bagian List dan Detail

`laporan.php` adalah endpoint JSON untuk semua halaman laporan.

### 5.1 Autentikasi

Sebelum memproses apa pun:

```php
if (empty($_SESSION['is_logged_in'])) {
    balas('error', 'Silakan masuk terlebih dahulu.', null, 401);
}
```

Hanya pengguna login yang boleh mengakses daftar dan detail.

### 5.2 Aksi `list`

URL:

```text
laporan.php?aksi=list[&q=...&jenis=...&kategori=...&lokasi=...&status=...&terbaru=1&saya=1&cs=1]
```

Query dasar:

```sql
SELECT l.*, u.nama AS pelapor, u.email AS pelaporEmail, u.teams AS teams,
       (SELECT u2.telepon FROM users u2
        WHERE u2.role = 'admin_cs'
          AND u2.kampus_cs = REPLACE(l.penyimpanan, 'CS ', '')
        LIMIT 1) AS telepon_cs
FROM laporan l
INNER JOIN users u ON u.id = l.user_id
ORDER BY l.created_at DESC, l.id DESC
```

Filter opsional:

| Parameter | SQL |
|---|---|
| `q` | `nama_barang LIKE ? OR deskripsi LIKE ? OR lokasi LIKE ?` |
| `jenis` | `l.jenis = ?` |
| `kategori` | `l.kategori = ?` |
| `lokasi` | `l.lokasi = ?` |
| `status` | `l.status = ?` |
| `saya=1` | `l.user_id = ?` |
| `cs=1` | `l.penyimpanan = ?` (hanya admin CS) |

Jika `terbaru=1`, ditambahkan `LIMIT 6`.

Semua parameter dipakai prepared statement. Tidak ada input yang ditempel langsung ke SQL.

Hasil dipetakan oleh `ubahBarisLaporan()`:

```json
{
  "id": 12,
  "user_id": 5,
  "nama": "Tumbler biru",
  "jenis": "ditemukan",
  "kategori": "tumbler",
  "tanggal": "30-11-2026",
  "lokasi": "Kampus 2",
  "detail_lokasi": "",
  "penyimpanan": "CS Kampus 2",
  "status": "belum_dikembalikan",
  "status_cs": "menunggu",
  "deskripsi": "...",
  "pelapor": "Kelvin Utama",
  "pelaporEmail": "kelvin@students.uajy.ac.id",
  "teams": "kelvin@students.uajy.ac.id",
  "telepon": "",
  "telepon_cs": "081234567890",
  "foto": "",
  "gambar": "images/ph-tumbler.png"
}
```

Catatan: `gambar` adalah foto asli kalau ada, kalau tidak pakai placeholder sesuai kategori.

### 5.3 Aksi `detail`

URL:

```text
laporan.php?aksi=detail&id=12
```

Query:

```sql
SELECT l.*, u.nama AS pelapor, u.email AS pelaporEmail, u.teams AS teams,
       (SELECT u2.telepon FROM users u2
        WHERE u2.role = 'admin_cs'
          AND u2.kampus_cs = REPLACE(l.penyimpanan, 'CS ', '')
        LIMIT 1) AS telepon_cs
FROM laporan l
INNER JOIN users u ON u.id = l.user_id
WHERE l.id = ? LIMIT 1
```

Hasilnya satu objek JSON. Jika tidak ada, balas `404`.

### 5.4 `telepon_cs`

Subquery mencari nomor WhatsApp admin CS yang bertugas di kampus tempat barang dititipkan:

```sql
(SELECT u2.telepon FROM users u2
 WHERE u2.role = 'admin_cs'
   AND u2.kampus_cs = REPLACE(l.penyimpanan, 'CS ', '')
 LIMIT 1) AS telepon_cs
```

Contoh: kalau `penyimpanan = 'CS Kampus 2'`, maka cari admin CS dengan `kampus_cs = 'Kampus 2'`.

---

## 6. Relasi Database yang Dipakai

Bagian ini hanya memakai dua tabel:

| Tabel | Peran |
|---|---|
| `users` | Pelapor dan admin CS. |
| `laporan` | Data barang hilang/ditemukan. |

Relasi:

```mermaid
erDiagram
    users ||--o{ laporan : "membuat"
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
    users {
        int id PK
        varchar nama
        varchar email
        varchar teams
        varchar role
        varchar kampus_cs
    }
```

Foreign key:

```sql
FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
```

---

## 7. Fungsi JavaScript Terkait

| Fungsi | Baris | Peran |
|---|---:|---|
| `mintaJson()` | 92 | Pembungkus `fetch`. |
| `muatLaporanServer()` | 172 | Ambil `laporan.php?aksi=list` ke `cacheLaporan`. |
| `cacheLaporan` | 33 | Variabel global cache laporan. |
| `semuaLaporan()` | 454 | Kembalikan `cacheLaporan` atau `[]`. |
| `buatKartu(b)` | 461 | Merakit HTML satu kartu barang. |
| `tampilkanBarang(id, daftar)` | 498 | Render array ke elemen. |
| `tampilkanBeranda()` | 512 | Tampilkan 6 terbaru. |
| `filterBarang()` | 780 | Filter katalog di browser. |
| `cariBarang(id)` | 827 | Cari satu laporan. |
| `tampilkanDetail()` | 838 | Render detail berdasarkan `?id=`. |
| `namaKategori()` | 427 | Ubah kode kategori jadi label. |
| `namaStatus()` | 435 | Ubah kode status jadi label. |
| `kelasStatus()` | 445 | Map status ke kelas CSS. |
| `namaKampus()` | 265 | Ubah kode kampus jadi nama gedung. |
| `bersihkan()` | 421 | Escape HTML. |
| `pesan()` | 178 | Toast notifikasi. |
| `renderHalaman()` | 2360 | Titik render halaman. |
| `mulai()` | 2378 | Dua fase render. |

### 7.1 `buatKartu(b)`

Setiap kartu berisi:

- foto barang (`object-fit: cover`);
- badge jenis (`lencana hilang` atau `lencana ditemukan`);
- badge status (`lencana menunggu/diterima/selesai`);
- judul, kategori, lokasi, tanggal;
- tautan ke `detail.xhtml?id=ID`.

Semua teks dari database dilewatkan `bersihkan()` sebelum dimasukkan ke `innerHTML`.

### 7.2 Dua Fase Render

Di `mulai()`:

1. **Fase 1** — render cepat dari `sessionStorage` agar layout stabil.
2. **Fase 2** — muat sesi dan data dari server, lalu render ulang **hanya jika** `JSON.stringify` data berubah.

Tujuannya mencegah form yang sedang diketik hilang karena render ulang yang tidak perlu.

---

## 8. Styling

### 8.1 Beranda

| Kelas | Peran |
|---|---|
| `.hero` | Banner biru di atas. |
| `.hero-isi` | Padding vertikal besar. |
| `.judul-terpusat` | Judul rata tengah. |
| `.bagian-terbaru` | Bagian laporan terbaru. |
| `.tiga-langkah` | Grid tiga kartu langkah. |
| `.kartu-langkah` | Kartu langkah kerja. |

### 8.2 Katalog

| Kelas | Peran |
|---|---|
| `.pencarian` | Kotak pencarian. |
| `.baris-pencarian` | Input + tombol sejajar. |
| `.layout-katalog` | Grid filter + daftar. |
| `.panel-filter` | Panel filter sticky. |
| `.grid-katalog` | Grid kartu katalog. |
| `.kosong` | Kotak keadaan kosong. |
| `.field` | Label + select. |

### 8.3 Detail

| Kelas | Peran |
|---|---|
| `.detail-grid` | Dua kolom: foto dan info. |
| `.foto-detail` | Bingkai foto. |
| `.kotak-detail` | Konten informasi. |
| `.lencana-baris` | Wadah badge jenis dan status. |
| `.lencana` | Badge berbentuk pil. |
| `.tabel-detail` | Tabel label dan nilai. |
| `.kontak-detail` | Wadah kontak. |
| `.kontak-whatsapp` | Kotak WhatsApp. |

### 8.4 Badge

| Kelas | Warna | Arti |
|---|---|---|
| `.lencana.hilang` | Merah | Barang hilang. |
| `.lencana.ditemukan` | Hijau | Barang ditemukan. |
| `.lencana.menunggu` | Kuning | Masih dicari. |
| `.lencana.diterima` | Biru | Diterima CS. |
| `.lencana.selesai` | Hijau | Sudah dikembalikan. |

Semua memakai token warna dari `:root`.

---

## 9. Checklist Pengujian

1. Buka beranda tanpa login → hanya hero dan petunjuk.
2. Login → bagian terbaru muncul.
3. Cari barang di katalog.
4. Filter jenis, kategori, lokasi, dan status.
5. Reset filter → semua barang muncul kembali.
6. Klik kartu → detail barang dengan foto, status, dan kontak.
7. Coba `detail.xhtml?id=` dengan id tidak ada → "Laporan tidak ditemukan".
8. Coba `detail.xhtml?id=` milik barang CS → muncul nomor CS.
9. Coba detail barang non-CS → muncul tautan Teams.
10. Pastikan semua teks dari database tidak menampilkan HTML kasar (`bersihkan`).

---

## 15. Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| Katalog kosong | Cache `sessionStorage` belum diisi | Refresh halaman, data diambil dari server. |
| Foto barang pecah | `object-fit: cover` memotong gambar | Normal, rasio dipertahankan. |
| Kontak WhatsApp tidak muncul | `telepon` kosong | Gunakan Teams. |
| Detail tidak muncul | `?id=` tidak valid atau barang tidak ada | Cek id di URL dan database. |
| Filter tidak bekerja | Data belum dimuat dari server | Tunggu `muatLaporanServer` selesai. |

---

## 16. Ringkasan

- Data laporan diambil sekali dari `laporan.php?aksi=list`.
- Pencarian dan filter dijalankan di browser, bukan server.
- Detail menampilkan satu laporan berdasarkan `?id=`.
- Semua teks dari database di-escape dengan `bersihkan()`.
- Kontak menyesuaikan apakah barang dititipkan di CS atau bawa penemu.
