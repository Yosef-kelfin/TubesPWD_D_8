# Anggota 3 — CRUD Laporan Barang (CRUD 1)

Dokumentasi teknis untuk bagian **Anggota 3**.

File yang dipelajari:

- `buat_laporan.xhtml`
- `edit_laporan.xhtml`
- `laporan_saya.xhtml`
- `laporan.php` (bagian `create`, `update`, `delete`, dan `status`)

Fokus:

- proses INSERT, UPDATE, DELETE;
- validasi form;
- upload foto barang;
- pengecekan kepemilikan laporan.

---

## 1. Gambaran Besar

Bagian ini mengelola siklus hidup laporan dari pembuatan sampai penghapusan.

```mermaid
flowchart LR
    A[buat_laporan.xhtml] -->|POST| B[laporan.php?aksi=create]
    A -->|INSERT| C[(laporan)]
    C -->|id baru| D[laporan_saya.xhtml]

    D -->|click Edit| E[edit_laporan.xhtml?id=X]
    E -->|POST| F[laporan.php?aksi=update]
    F -->|WHERE id AND user_id| C

    D -->|click Hapus| G[laporan.php?aksi=delete]
    G -->|WHERE id AND user_id| C

    D -->|click status| H[laporan.php?aksi=status]
    H -->|UPDATE status| C
```

Semua aksi memerlukan login dan kepemilikan laporan, kecuali status yang dikhususkan untuk Admin CS lewat endpoint terpisah (`status_cs`).

---

## 2. Halaman `buat_laporan.xhtml`

Struktur utama:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Form | `#form-laporan` | `method="post"`, `enctype="multipart/form-data"`. |
| Aksi | `action="#"` | Kirim lewat JavaScript, bukan submit biasa. |
| Jenis | `input[name="jenis"]` | Radio `hilang` atau `ditemukan`. |
| Nama | `#nama-barang` | Nama barang. |
| Kategori | `#kategori` | Select. |
| Tanggal | `#tanggal` | Input readonly dengan kalender. |
| Kalender | `#kotak-kalender`, `.kalender` | Popup tanggal buatan JavaScript. |
| Lokasi | `#lokasi` | Select kampus. |
| Detail lokasi | `#wadah-detail-lokasi`, `#detail-lokasi` | Muncul jika "Lainnya". |
| Penyimpanan | `#wadah-penyimpanan`, `#penyimpanan` | Muncul jika "ditemukan". |
| Deskripsi | `#deskripsi` | Textarea. |
| Foto | `#foto` | Input file. |
| Telepon | `#telepon` | Nomor WhatsApp opsional. |
| Tombol | `.aksi-form` | Kirim laporan / Batal. |

### 2.1 Logika kondisional form

JavaScript `aturFormLaporan()`:

- Jika jenis **ditemukan**, `#wadah-penyimpanan` ditampilkan.
- Jika lokasi **Lainnya**, `#wadah-detail-lokasi` ditampilkan.
- Admin CS: `#telepon` diisi otomatis dari profil.

### 2.2 Validasi foto

Di halaman ini, foto opsional. Tapi kalau diisi:

- Tipe: JPG, PNG, WEBP.
- Ukuran maksimal: **1 MB**.

---

## 3. Halaman `edit_laporan.xhtml`

Hampir sama dengan buat_laporan, bedanya:

- Form id: `#form-edit`.
- Judul: "Edit laporan".
- Tombol submit: "Simpan perubahan".
- Aksi tombol Batal: kembali ke `laporan_saya.xhtml`.

JavaScript memuat data lama ke form kalau ada parameter `?id=` dan laporan milik pengguna yang login:

```js
dataEdit = cariBarang(editId);
if (dataEdit && dataEdit.pelaporEmail != dataAkun().email) {
    window.location.href = 'laporan_saya.xhtml';
    return;
}
```

Pengecekan kepemilikan dilakukan **di browser dan di server**.

---

## 4. Halaman `laporan_saya.xhtml`

Halaman untuk melihat laporan milik sendiri.

Struktur:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Statistik | `#total-saya`, `#jumlah-hilang`, `#jumlah-ditemukan` | Hitungan. |
| Grid | `#barang-saya` | Wadah kartu. |
| Kosong | `#kosong-saya` | Muncul kalau belum ada laporan. |

Setiap kartu dibungkus `.kartu-kelola` dan berisi:

- Kartu barang;
- Panel ubah status (jika bukan titipan CS);
- Tombol Edit dan Hapus.

ID yang dihasilkan JavaScript:

```text
kelola-ID
status-ID
```

Tombol:

```html
onclick="simpanStatus(ID)"
onclick="hapusLaporan(ID)"
```

---

## 5. Backend `laporan.php` — Bagian CRUD

Semua fungsi utama ada di satu file. Bagian ini membahas `create`, `update`, `delete`, dan `status`.

### 5.1 Autentikasi

```php
if (empty($_SESSION['is_logged_in'])) {
    balas('error', 'Silakan masuk terlebih dahulu.', null, 401);
}

$userId = (int)($_SESSION['user_id'] ?? 0);
$role   = $_SESSION['role'] ?? 'user';
$kampus = $_SESSION['kampus_cs'] ?? '';
```

Jika `userId <= 0`, balas `401`.

### 5.2 Helper `tanggalKeSql()`

Input form pakai format `DD-MM-YYYY`. Fungsi ini:

1. Mengecek regex `^(\d{2})-(\d{2})-(\d{4})$`.
2. Mengecek `checkdate()` supaya tidak ada tanggal palsu seperti 31-02.
3. Mengembalikan `YYYY-MM-DD` untuk MySQL, atau `null` kalau invalid.

### 5.3 Aksi `create`

URL: `POST laporan.php?aksi=create`

Validasi:

| Pemeriksaan | Syarat |
|---|---|
| Nama | Tidak kosong. |
| Deskripsi | Tidak kosong. |
| Tanggal | Format valid. |
| Jenis | `hilang` atau `ditemukan`. |
| Kategori | Ada dalam daftar valid. |
| Lokasi | Ada dalam daftar valid. |
| `Lainnya` | `detail_lokasi` wajib. |
| `hilang` | `penyimpanan` dipaksa `-`. |
| `ditemukan` | `penyimpanan` harus valid. |
| Telepon | Jika diisi, pola `+?[\d\s-]{8,20}`. |

Jenis kategori valid:

```text
tumbler, pakaian_jaket, elektronik, dompet_kartu, kunci, lainnya
```

Lokasi valid:

```text
Kampus 1, Kampus 2, Kampus 3, Kampus 4, Lainnya
```

Penyimpanan valid:

```text
CS Kampus 1, CS Kampus 2, CS Kampus 3, CS Kampus 4, Dibawa penemu
```

Status awal:

| Jenis | Status | Status CS |
|---|---|---|
| hilang | `masih_dicari` | NULL |
| ditemukan | `belum_dikembalikan` | NULL atau `menunggu` / `diterima` |

Jika ditemukan dan `penyimpanan` dimulai `CS Kampus`, maka:

- Admin CS punya kampus yang cocok → `status_cs = 'diterima'`.
- Selain itu → `status_cs = 'menunggu'`.

### 5.4 Upload foto

Fungsi `simpanFotoLaporan()`:

1. Cek apakah ada file.
2. Cek error upload.
3. Ukuran maksimal **1 MB**.
4. Ekstensi: `jpg`, `jpeg`, `png`, `webp`.
5. MIME: `image/jpeg`, `image/png`, `image/webp` (dicek dengan `finfo`).
6. Nama file acak:

```text
laporan_<userId>_<time>_<4 hex bytes>.<ext>
```

7. Simpan ke `uploads/laporan/`.
8. Hapus foto lama kalau ada.

Foto asli tidak pernah disimpan dengan nama asli. Ini mengurangi risiko nama file duplikat dan injeksi.

### 5.5 Simpan ke database

```sql
INSERT INTO laporan
(user_id, nama_barang, jenis, kategori, tanggal, lokasi, detail_lokasi,
 penyimpanan, status, status_cs, deskripsi, foto, telepon)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
```

Setelah sukses:

- `sinkronkanTeleponCs()` untuk admin CS;
- Ambil baris baru;
- Balas JSON sukses.

### 5.6 Aksi `update`

URL: `POST laporan.php?aksi=update`

Langkah:

1. Pastikan method `POST`.
2. Ambil `id` dan semua field.
3. Validasi sama seperti create.
4. Ambil data lama lewat `ambilSatuLaporan($conn, $id)`.
5. **Pengecekan kepemilikan:**

```php
if ((int)$lama['user_id'] !== $userId) {
    balas('error', 'Kamu hanya dapat mengubah laporan milikmu sendiri.', null, 403);
}
```

6. Jika foto baru diunggah, hapus foto lama dengan `hapusFotoLaporan()`.
7. **Jika jenis atau penyimpanan berubah**, hapus semua catatan serah terima terkait:

```sql
DELETE FROM serah_terima WHERE laporan_id = ?
```

Tujuannya: catatan serah terima tidak boleh menempel pada barang yang berubah.
8. Hitung status baru:

- hilang + status lama `belum_dikembalikan` / `sudah_dikembalikan` → `masih_dicari`.
- ditemukan + status lama `masih_dicari` / `sudah_ditemukan` → `belum_dikembalikan`.
9. Update `status_cs`:

- Bukan ditemukan atau bukan CS → NULL.
- Penyimpanan berubah → `diterima` kalau admin kampus itu, kalau bukan `menunggu`.
10. Update database.

### 5.7 Aksi `delete`

URL: `POST laporan.php?aksi=delete`

1. Pengecekan kepemilikan.
2. `DELETE FROM laporan WHERE id = ?`.
3. `hapusFotoLaporan()` untuk foto asli.
4. Catatan serah terima ikut terhapus karena `ON DELETE CASCADE`.

### 5.8 Aksi `status`

URL: `POST laporan.php?aksi=status`

Digunakan pengguna biasa untuk mengubah status laporan sendiri.

Aturan:

1. Pengecekan kepemilikan.
2. Jika barang ditemukan dan dititipkan CS (`penyimpanan` dimulai `CS Kampus`), ditolak:

```text
Status pengembalian dikelola oleh CS tempat barang dititipkan.
```

3. Pilihan status:

| Jenis | Pilihan |
|---|---|
| hilang | `masih_dicari`, `sudah_ditemukan` |
| ditemukan | `belum_dikembalikan`, `sudah_dikembalikan` |

4. Update `status` di `laporan`.

Admin CS tidak boleh pakai endpoint ini untuk mengubah status; pakai `status_cs` atau `serah_terima.php`.

---

## 6. Fungsi JavaScript Terkait

| Fungsi | Baris | Peran |
|---|---:|---|
| `aturFormLaporan(idForm)` | 1213 | Logika bersama buat dan edit. |
| `tanggalBenar(input)` | 1082 | Validasi DD-MM-YYYY. |
| `pasangKalender()` | 1096 | Popup tanggal buatan JS. |
| `perbaruiLaporanSaya()` | 977 | Render laporan milik user. |
| `pilihanStatus(b, awalan)` | 956 | Dropdown status sesuai jenis. |
| `simpanStatus(id)` | 1026 | Ubah status lewat `aksi=status`. |
| `hapusLaporan(id)` | 1058 | Hapus lewat `aksi=delete`. |
| `cariBarang(id)` | 827 | Cari satu laporan. |
| `semuaLaporan()` | 454 | Cache laporan. |
| `laporanMilikSaya()` | 252 | Filter pelapor email. |
| `buatKartu(b)` | 461 | Kartu barang. |
| `tampilkanBarang(id, daftar)` | 498 | Render daftar. |
| `kirimData(url, data)` | 110 | POST FormData. |
| `muatLaporanServer()` | 172 | Muat daftar dari server. |
| `pesan()` | 178 | Toast. |
| `bersihkan()` | 421 | Escape HTML. |

### 6.1 `simpanStatus(id)`

```js
var baru = ambil('status-' + id).value;
var laporan = cariBarang(id);

if (!laporan || laporan.pelaporEmail != dataAkun().email) return;
```

Pengecekan kepemilikan dilakukan di browser dulu, baru kirim ke server. Setelah sukses, cache dimuat ulang dan `perbaruiLaporanSaya()` dijalankan.

### 6.2 `hapusLaporan(id)`

Konfirmasi dulu:

```js
if (!confirm('Yakin ingin menghapus laporan ini?')) return;
```

Kemudian `POST laporan.php?aksi=delete`.

### 6.3 Kalender tanggal

`pasangKalender()` membuat popup tanggal murni JavaScript karena halaman pakai XHTML 1.0 Strict. `input type="date"` tidak dipakai supaya markup tetap valid.

---

## 7. Upload Foto

Aturan:

| Aspek | Nilai |
|---|---|
| Maksimum ukuran | 1 MB |
| Ekstensi | jpg, jpeg, png, webp |
| MIME | image/jpeg, image/png, image/webp |
| Lokasi | `uploads/laporan/` |
| Nama file | Acak, tidak pakai nama asli |

Di profil foto maksimal 2 MB (file `ubah_foto_profil.php`), sedangkan foto laporan maksimal 1 MB.

Saran keamanan: jangan unggah foto KTP, KTM, SIM, atau dokumen identitas dengan data terbaca jelas. Ini ada di petunjuk bantuan di form.

---

## 8. Pengecekan Kepemilikan

Setiap perubahan data memeriksa `user_id` session vs `user_id` laporan:

| Aksi | Pengecekan |
|---|---|
| update | `lama.user_id === userId` |
| delete | `lama.user_id === userId` |
| status | `lama.user_id === userId` |
| create | Tidak perlu, user otomatis pemilik. |

Di browser, JavaScript juga mengecek `pelaporEmail` sebelum mengirim. Ini mencegah request sengaja dari konsol browser, tetapi validasi server tetap menjadi pertahanan akhir.

---

## 8. Status dan Transisi

Di `laporan_saya.xhtml`, dropdown status berbeda:

| Jenis | Opsi status |
|---|---|
| hilang | Masih dicari, Sudah ditemukan |
| ditemukan | Belum dikembalikan, Sudah dikembalikan |

Jika barang ditemukan dititipkan CS, pelapor **tidak boleh** mengubah statusnya. Itu kewenangan Admin CS.

---

## 9. Styling

### 9.1 Form laporan

| Kelas | Peran |
|---|---|
| `.halaman-form` | Pembungkus halaman form. |
| `.form-besar` | Kartu form maksimal 780/920 px. |
| `.pengantar` | Teks pengantar di atas form. |
| `.pilih-jenis` | Baris radio Hilang/Ditemukan. |
| `.dua-kolom` | Grid dua kolom untuk kategori dan tanggal. |
| `.tanggal-pilih` | Wadah input tanggal + kalender. |
| `.kalender` | Popup tanggal. |
| `.field` | Label + input/select/textarea. |
| `.aksi-form` | Baris tombol form. |
| `.bantuan` | Teks petunjuk kecil. |
| `.label-kecil` | Label teknis. |
| `.field em` | Tanda wajib berwarna merah. |

### 9.2 Laporan Saya

| Kelas | Peran |
|---|---|
| `.statistik` | Baris hitungan. |
| `.grid-barang` | Grid kartu. |
| `.kartu-kelola` | Wadah kartu + panel aksi. |
| `.aksi-kelola` | Tombol Edit/Hapus. |
| `.pengaturan-status` | Panel ubah status. |
| `.catatan-status` | Keterangan titipan CS. |
| `.kosong` | Keadaan belum ada laporan. |

### 9.3 Respon form

| Kelas | Warna | Arti |
|---|---|---|
| `.pesan-gagal` | Merah | Error. |
| `.pesan-berhasil` | Hijau | Sukses. |

---

## 10. Checklist Pengujian

1. Buka `buat_laporan.xhtml` tanpa login → dialihkan ke akses.
2. Buat laporan hilang tanpa foto → berhasil.
3. Buat laporan ditemukan dengan foto > 1 MB → ditolak.
4. Buat laporan ditemukan dengan foto format tidak valid → ditolak.
5. Pilih lokasi "Lainnya" tanpa detail → ditolak.
6. Ubah jenis dari ditemukan ke hilang → penyimpanan disembunyikan.
7. Simpan laporan → muncul di `laporan_saya.xhtml`.
8. Klik Edit pada laporan milik sendiri → form terbuka.
9. Klik Edit pada laporan orang lain → gagal atau dialihkan.
10. Ubah status laporan sendiri → berhasil.
11. Ubah status barang dititipan CS → ditolak.
12. Hapus laporan sendiri → hilang dari daftar.
13. Edit lalu ubah jenis atau penyimpanan → catatan serah terima lama dihapus.
14. Periksa foto lama dihapus dari folder saat diganti.

---

## 11. Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| Foto tidak tersimpan | Ukuran > 1 MB atau ekstensi tidak valid | Periksa petunjuk di form. |
| Tanggal tidak tersimpan | Format bukan DD-MM-YYYY atau tanggal palsu | Gunakan kalender. |
| Tidak bisa edit | Bukan pemilik laporan | Cek `user_id`. |
| Status tidak berubah | Barang dititipan CS | Hanya Admin CS yang boleh. |
| Catatan serah hilang setelah edit | Jenis atau penyimpanan berubah | Normal, catatan lama tidak valid lagi. |

---

## 12. Ringkasan

- Pembuatan pakai `INSERT`, update pakai `UPDATE`, hapus pakai `DELETE`.
- Semua aksi memerlukan login dan kepemilikan.
- Foto divalidasi tipe dan ukuran sebelum disimpan.
- Tanggal divalidasi agar tidak palsu.
- Ubah jenis/penyimpanan akan menghapus catatan serah terima lama.
- Status pengembalian barang dititipkan CS hanya boleh diubah Admin CS.
