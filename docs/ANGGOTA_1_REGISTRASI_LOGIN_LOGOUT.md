# Anggota 1 — Registrasi, Login, dan Logout

Dokumentasi teknis untuk bagian **Anggota 1**.

File yang dipelajari:

- `login.xhtml`
- `pendaftaran.xhtml`
- `akses_akun.xhtml`
- `proses_login.php`
- `proses_daftar.php`
- `cek_sesi.php`
- `logout.php`

Fokus:

- cara form mengirim data ke PHP;
- validasi email;
- `password_hash()` dan `password_verify()`;
- session;
- login berdasarkan role;
- logout.

---

## 1. Gambaran Besar

Sistem akun ATLOF memakai pola klasik:

```text
Form XHTML -> POST ke PHP -> query MySQL -> set session -> redirect
```

Data akun disimpan di tabel `users` pada MySQL. Browser tidak menyimpan password. Yang disimpan di browser hanya penanda sesi ringan di `sessionStorage`, dan itu hanya cache.

Alur utama:

```mermaid
flowchart LR
    A[pendaftaran.xhtml] -->|POST| B[proses_daftar.php]
    B -->|INSERT users| C[(MySQL)]
    B -->|set session| D[Session PHP]
    D -->|redirect| E[index.xhtml]

    F[login.xhtml] -->|POST| G[proses_login.php]
    G -->|SELECT users| C
    G -->|password_verify| G
    G -->|set session| D
    D -->|redirect admin_cs| H[admin_cs.xhtml]
    D -->|redirect user| E

    I[cek_sesi.php] -->|baca session| D
    J[logout.php] -->|hapus session| D
```

---

## 2. Halaman `akses_akun.xhtml`

Halaman ini adalah perantara.

Tujuannya: saat pengguna membuka halaman yang butuh login, mereka diarahkan ke sini dulu, bukan langsung ke form login.

Elemen penting:

| Elemen | Fungsi |
|---|---|
| `#akses-masuk` | Tombol menuju `login.xhtml`, membawa parameter `?tujuan=`. |
| `#akses-daftar` | Tombol menuju `pendaftaran.xhtml`, membawa parameter `?tujuan=`. |
| `.halaman-akses` | Pembungkus yang memusatkan kotak. |
| `.kotak-akses` | Kartu putih berisi ajakan masuk. |
| `.aksi-tengah` | Baris tombol di tengah. |
| `.link-kembali` | Tautan kembali ke beranda. |

JavaScript mengisi tautan ini:

```js
if (ambil('akses-masuk')) {
    var lokasiTujuan = encodeURIComponent(tujuanSebelumnya());
    ambil('akses-masuk').href = 'login.xhtml?tujuan=' + lokasiTujuan;
    ambil('akses-daftar').href = 'pendaftaran.xhtml?tujuan=' + lokasiTujuan;
    if (sudahMasuk()) window.location.href = tujuanSebelumnya();
}
```

Artinya:

1. Ambil tujuan asal dari URL.
2. Validasi tujuan.
3. Tempelkan ke tombol Masuk dan Daftar.
4. Kalau sudah login, langsung lempar ke tujuan.

`tujuanSebelumnya()` memakai regex:

```js
/^[a-z_]+\.xhtml(?:\?id=\d+)?$/
```

Hanya halaman `.xhtml` di folder ini yang boleh dituju. Ini mencegah *open redirect*, yaitu pengguna dikirim ke situs jahat setelah login.

---

## 3. Halaman `login.xhtml`

Struktur:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Form | `#form-login` | `action="proses_login.php"`, `method="post"`. |
| Tujuan | `#input-tujuan` | Hidden input berisi halaman asal. |
| Email | `#email` | Input teks. |
| Password | `#password` | Input password di dalam `.wadah-password`. |
| Tombol mata | `.tombol-mata` | `data-target="password"`. |
| Daftar | `#link-daftar` | Tautan ke pendaftaran, tetap membawa `?tujuan=`. |
| Panel promosi | `.panel-samping` | Teks ajakan di kiri. |
| Form card | `.kotak-form` | Kartu form di kanan. |

Saat form dikirim, `js/app.js` mencegat submit:

```js
ambil('form-login').onsubmit = function (event) {
    event.preventDefault();
    var email = ambil('email').value.trim().toLowerCase();
    var password = ambil('password').value;
    var tujuan = tujuanSebelumnya();

    if (!cekEmail(email) || !password) {
        pesan('Masukkan email dan password yang benar.');
        return;
    }

    // kirim FormData ke proses_login.php
};
```

Validasi di browser:

- email tidak kosong;
- format email masuk akal;
- password tidak kosong.

Validasi ini hanya untuk kenyamanan. Validasi sebenarnya tetap di PHP.

### 3.1 Tombol mata password

Tombol memakai atribut `data-target`:

```html
<button type="button" class="tombol-mata" data-target="password">
```

JavaScript mencari input berdasarkan `data-target`, lalu mengganti:

```text
type="password"  <->  type="text"
```

Ikon mata buka dan tutup juga ditukar. Perilaku ini dipakai di login, pendaftaran, dan profil.

### 3.2 Setelah login sukses

JavaScript:

1. Menyimpan profil ringkas ke `sessionStorage`.
2. Menandai `atlofMasuk = 'ya'`.
3. Mengarahkan ke `data.redirect` dari server.

Jika role `admin_cs`, redirect ke `admin_cs.xhtml`. Jika user biasa, redirect ke tujuan awal atau `index.xhtml`.

---

## 4. Halaman `pendaftaran.xhtml`

Struktur:

| Bagian | Elemen | Keterangan |
|---|---|---|
| Form | `#form-daftar` | `action="proses_daftar.php"`. |
| Tujuan | `#input-tujuan-daftar` | Hidden input. |
| Nama | `#nama` | Nama lengkap. |
| Email | `#email` | Email akun. |
| Teams | `#teams` | Email mahasiswa UAJY. |
| Password | `#password` | Password. |
| Konfirmasi | `#konfirmasi` | Konfirmasi password. |
| Login | `#link-login` | Tautan ke login. |

Validasi di JavaScript:

```js
if (!nama || !cekEmail(email) || !teams || password.length < 8) {
    pesan('Lengkapi data dengan benar. Password minimal 8 karakter.');
    return;
}
if (!cekTeams(teams)) {
    pesan('Format email belum sesuai. Pastikan menggunakan email mahasiswa UAJY.');
    return;
}
if (password !== konfirmasi) {
    pesan('Konfirmasi password tidak sama.');
    return;
}
```

`cekEmail()`:

```js
/^[^\s@]+@[^\s@]+\.[^\s@]+$/
```

`cekTeams()`:

```js
/^\d{9}@students\.uajy\.ac\.id$/
```

Artinya:

- 9 digit NIM;
- `@students.uajy.ac.id`;
- huruf kecil.

Catatan penting: frontend memakai minimal **8** karakter, sedangkan backend memakai minimal **6** karakter. Ini tidak konsisten, tetapi tidak berbahaya karena frontend lebih ketat. Jika ingin diseragamkan, ubah salah satunya.

---

## 5. Backend `proses_daftar.php`

### 5.1 Deteksi jenis request

File ini mendukung dua mode:

1. **AJAX/JSON** — dipakai `js/app.js` lewat `fetch`.
2. **Form POST biasa** — dipakai kalau JavaScript mati.

Deteksi:

```php
$isJsonRequest = (
    (isset($_SERVER['CONTENT_TYPE']) && strpos($_SERVER['CONTENT_TYPE'], 'application/json') !== false) ||
    (isset($_SERVER['HTTP_ACCEPT']) && strpos($_SERVER['HTTP_ACCEPT'], 'application/json') !== false) ||
    (isset($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest')
);
```

### 5.2 Fungsi respon

`kirimResponDaftar()` mengirim:

- JSON kalau request AJAX;
- redirect kalau form biasa.

Untuk error, pesan juga disimpan ke `$_SESSION['pesan_error']` lalu diarahkan ke:

```text
pendaftaran.xhtml?error=...
```

### 5.3 Validasi server

Urutannya:

1. Method harus `POST`.
2. Ambil input dari JSON atau `$_POST`.
3. Trim nama, email, Teams.
4. Email dan Teams dijadikan huruf kecil.
5. Semua kolom wajib.
6. `filter_var($email, FILTER_VALIDATE_EMAIL)`.
7. Regex Teams UAJY.
8. Password harus sama dengan konfirmasi.
9. Password minimal 6 karakter.
10. Cek email duplikat.

Query cek duplikat:

```sql
SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1
```

### 5.4 Hash password

```php
$hashedPassword = password_hash($password, PASSWORD_DEFAULT);
```

`PASSWORD_DEFAULT` saat ini menghasilkan bcrypt. Hash disimpan di kolom `users.password`.

Password asli **tidak pernah** disimpan.

### 5.5 Simpan user

```sql
INSERT INTO users (nama, email, password, teams, role)
VALUES (?, ?, ?, ?, ?)
```

Role selalu `user` untuk pendaftaran publik. Admin CS tidak dibuat lewat form ini; admin CS disiapkan lewat seed database.

### 5.6 Login otomatis setelah daftar

Setelah insert:

```php
session_regenerate_id(true);
$_SESSION['is_logged_in'] = true;
$_SESSION['user_id']      = $userId;
$_SESSION['nama']         = $nama;
$_SESSION['email']        = $emailLower;
$_SESSION['role']         = $role;
$_SESSION['kampus_cs']    = null;
$_SESSION['teams']        = $teams;
$_SESSION['telepon']      = '';
```

`session_regenerate_id(true)` penting untuk mencegah *session fixation*.

Lalu user diarahkan ke `tujuan` atau `index.xhtml`.

---

## 6. Backend `proses_login.php`

### 6.1 Validasi awal

1. Method harus `POST`.
2. Ambil input JSON atau `$_POST`.
3. Trim email, password, tujuan.
4. Tujuan divalidasi dengan regex yang sama seperti di JS.
5. Email dan password tidak boleh kosong.
6. `filter_var` memastikan format email valid.

### 6.2 Query user

```sql
SELECT id, nama, email, password, teams, telepon, foto, role, kampus_cs
FROM users
WHERE LOWER(email) = ?
LIMIT 1
```

Memakai `mysqli_prepare()` dan `bind_param('s', $emailLower)`. Ini mencegah SQL injection.

Jika user tidak ada:

```text
Email belum terdaftar. Silakan daftar terlebih dahulu.
```

### 6.3 Verifikasi password

```php
if (password_verify($password, $user['password'])) {
    $passwordBenar = true;
} elseif ($password === $user['password']) {
    // fallback data lama yang masih plaintext
    $passwordBenar = true;
    $newHash = password_hash($password, PASSWORD_DEFAULT);
    // update hash di database
}
```

Kenapa ada fallback?

Karena bisa saja data lama dimasukkan manual lewat phpMyAdmin dalam bentuk plaintext. Fallback ini membuat login tetap bisa, lalu otomatis mengubahnya menjadi hash bcrypt.

Untuk keamanan produksi, sebaiknya tidak ada password plaintext sama sekali. Fallback ini hanya jaring penyelamat.

### 6.4 Pesan error berdasarkan role

```php
$pesanGagal = ($user['role'] === 'admin_cs')
    ? 'Password akun CS tidak sesuai.'
    : 'Password tidak sesuai.';
```

Pesan dibedakan supaya admin CS tahu akunnya memang akun khusus.

Catatan keamanan: pesan "email belum terdaftar" vs "password salah" membocorkan apakah sebuah email terdaftar. Untuk aplikasi produksi, biasanya digabung menjadi satu pesan umum.

### 6.5 Session setelah login

```php
session_regenerate_id(true);

$_SESSION['is_logged_in'] = true;
$_SESSION['user_id']      = (int) $user['id'];
$_SESSION['nama']         = $user['nama'];
$_SESSION['email']        = $user['email'];
$_SESSION['role']         = $user['role'];
$_SESSION['kampus_cs']    = $user['kampus_cs'];
$_SESSION['teams']        = $user['teams'];
$_SESSION['telepon']      = $user['telepon'];
$_SESSION['foto']         = $user['foto'] ?? null;
```

### 6.6 Redirect berdasarkan role

```php
$redirectUrl = ($user['role'] === 'admin_cs')
    ? 'admin_cs.xhtml'
    : 'index.xhtml';
```

Data user yang dikembalikan ke JavaScript **tidak berisi password**.

---

## 7. `cek_sesi.php`

Endpoint ini hanya membaca session, tidak mengubah apa pun.

Jika login:

```json
{
  "status": "logged_in",
  "is_logged": true,
  "user": {
    "id": 5,
    "nama": "Kelvin Utama",
    "email": "kelvin@students.uajy.ac.id",
    "role": "user",
    "kampus_cs": null,
    "teams": "kelvin@students.uajy.ac.id",
    "telepon": "081234567890",
    "foto": ""
  }
}
```

Jika belum login:

```json
{
  "status": "guest",
  "is_logged": false,
  "user": null
}
```

Di frontend, `muatSesiServer()` memakai endpoint ini untuk:

- menyalin profil ke `sessionStorage`;
- membersihkan state lama jika server bilang logout;
- mencegah "sesi hantu" di browser.

---

## 8. `logout.php`

Urutannya:

1. `session_start()`.
2. Kosongkan `$_SESSION`.
3. Hapus cookie sesi jika memakai cookie.
4. `session_destroy()`.
5. Jika request AJAX, balas JSON.
6. Jika bukan, redirect ke `index.xhtml`.

Di frontend, `keluar()` melakukan dua hal:

1. Membersihkan `sessionStorage`.
2. Memanggil `logout.php` lewat `fetch`, lalu redirect.

```js
fetch('logout.php', {
    method: 'POST',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
}).finally(function () {
    window.location.href = 'index.xhtml';
});
```

`finally` memastikan redirect tetap terjadi walau request logout gagal.

---

## 9. Struktur Database yang Dipakai

Tabel `users`:

| Kolom | Tipe | Keterangan |
|---|---|---|
| `id` | INT PK AI | ID user. |
| `nama` | VARCHAR(100) | Nama lengkap. |
| `email` | VARCHAR(100) UNIQUE | Email login. |
| `password` | VARCHAR(255) | Hash bcrypt. |
| `teams` | VARCHAR(100) | Email Teams. |
| `telepon` | VARCHAR(25) | Nomor WhatsApp. |
| `foto` | VARCHAR(255) | Foto profil. |
| `role` | ENUM('user','admin_cs') | Peran. |
| `kampus_cs` | VARCHAR(50) | Kampus admin. |
| `created_at` | TIMESTAMP | Waktu dibuat. |
| `updated_at` | TIMESTAMP | Waktu diubah. |

Seed admin CS:

```text
cs1uajy@gmail.com  -> Kampus 1
cs2uajy@gmail.com  -> Kampus 2
cs3uajy@gmail.com  -> Kampus 3
cs4uajy@gmail.com  -> Kampus 4
```

---

## 10. Fungsi JavaScript Terkait

| Fungsi | Fungsi |
|---|---|
| `mintaJson()` | Membungkus `fetch` menjadi `{ ok, data }`. |
| `muatSesiServer()` | Sinkronisasi session PHP ke `sessionStorage`. |
| `tujuanSebelumnya()` | Membaca dan memvalidasi `?tujuan=`. |
| `halamanAkun()` | Cek apakah halaman login/pendaftaran. |
| `cekEmail()` | Validasi format email. |
| `cekTeams()` | Validasi email mahasiswa UAJY. |
| `simpanSesi()` | Simpan JSON ke `sessionStorage`. |
| `bacaSesi()` | Baca JSON dari `sessionStorage`. |
| `sudahMasuk()` | Cek penanda login di browser. |
| `dataAkun()` | Ambil profil dari cache. |
| `adalahAdmin()` | Cek role admin. |
| `pasangHeaderAkun()` | Ganti tombol Masuk/Daftar menjadi Profil/Keluar. |
| `pasangTautanAkses()` | Cegat tautan khusus jika belum login. |
| `cekAksesHalaman()` | Penjaga akses halaman. |
| `keluar()` | Logout browser + server. |

---

## 11. Class dan ID Penting

### `login.xhtml`

`id`:

```text
form-login, input-tujuan, email, password, link-daftar, menu-akun
```

`class`:

```text
grid-akun, panel-samping, kotak-form, field, wadah-password,
tombol-mata, ikon-mata-tutup, ikon-mata-buka, tombol, tombol-kuning,
lebar-penuh, subjudul, label-kecil, teks-emas, footer-utama, footer-isi,
footer-tentang, footer-merk, footer-menu, footer-kampus, footer-bawah,
header-utama, navbar, logo, menu-links, menu-akun, container
```

### `pendaftaran.xhtml`

`id`:

```text
form-daftar, input-tujuan-daftar, nama, email, teams, password,
konfirmasi, link-login, menu-akun
```

`class`:

```text
grid-akun, panel-samping, panel-tengah, kotak-form, field,
wadah-password, tombol-mata, tombol, tombol-kuning, lebar-penuh,
subjudul, footer-utama, footer-isi, footer-tentang, footer-merk,
footer-menu, footer-kampus, footer-bawah, header-utama, navbar, logo,
menu-links, menu-akun, container
```

### `akses_akun.xhtml`

`id`:

```text
akses-masuk, akses-daftar, menu-akun
```

`class`:

```text
halaman-akses, kotak-akses, aksi, aksi-tengah, link-kembali, tombol,
tombol-kuning, tombol-outline, footer-utama, footer-isi, footer-tentang,
footer-merk, footer-menu, footer-kampus, footer-bawah, header-utama,
navbar, logo, menu-links, menu-akun, container
```

---

## 12. Styling

| Class | Peran |
|---|---|
| `.grid-akun` | Grid dua kolom untuk panel promosi + form. |
| `.panel-samping` | Panel gradien biru. |
| `.panel-tengah` | Panel pendaftaran dipusatkan vertikal. |
| `.kotak-form` | Kartu form putih. |
| `.field` | Pembungkus label + input. |
| `.wadah-password` | Wadah relatif untuk tombol mata. |
| `.tombol-mata` | Tombol ikon mata di kanan input. |
| `.lebar-penuh` | Tombol selebar form. |
| `.halaman-akses` | Wadah tengah halaman akses. |
| `.kotak-akses` | Kartu ajakan masuk. |
| `.link-kembali` | Tautan kembali. |

Responsif:

- `max-width: 900px` → `.grid-akun` jadi satu kolom, maksimal 640px.
- `max-width: 700px` → padding form dan kotak akses dikurangi.
- `max-width: 520px` → tombol aksi melebar.

---

## 13. Alur Lengkap

### Registrasi

```mermaid
sequenceDiagram
    actor User
    participant Form as pendaftaran.xhtml
    participant JS as app.js
    participant API as proses_daftar.php
    participant DB as MySQL

    User->>Form: isi nama, email, Teams, password
    Form->>JS: submit
    JS->>JS: validasi email, Teams, konfirmasi
    JS->>API: POST FormData
    API->>API: validasi server
    API->>DB: cek email duplikat
    API->>API: password_hash()
    API->>DB: INSERT users
    API->>API: session_regenerate_id + set session
    API-->>JS: JSON success + redirect
    JS-->>User: redirect ke tujuan
```

### Login

```mermaid
sequenceDiagram
    actor User
    participant Form as login.xhtml
    participant JS as app.js
    participant API as proses_login.php
    participant DB as MySQL

    User->>Form: isi email dan password
    Form->>JS: submit
    JS->>API: POST FormData
    API->>DB: SELECT user WHERE email
    API->>API: password_verify()
    API->>API: set session
    API-->>JS: JSON user + redirect
    JS->>JS: simpan cache sessionStorage
    JS-->>User: redirect admin_cs / index
```

### Logout

```mermaid
sequenceDiagram
    actor User
    participant JS as app.js
    participant API as logout.php

    User->>JS: klik Keluar
    JS->>JS: hapus sessionStorage
    JS->>API: POST logout.php
    API->>API: kosongkan session + hapus cookie
    API-->>JS: JSON success
    JS-->>User: redirect index.xhtml
```

---

## 14. Checklist Pengujian

1. Buka `pendaftaran.xhtml`.
2. Coba daftar dengan email biasa → harus ditolak.
3. Coba daftar dengan Teams bukan format UAJY → harus ditolak.
4. Coba daftar dengan password beda konfirmasi → harus ditolak.
5. Coba daftar dengan email yang sudah ada → harus ditolak.
6. Daftar dengan data benar → akun masuk dan langsung login.
7. Logout.
8. Login dengan password salah → harus ditolak.
9. Login dengan email belum terdaftar → harus ditolak.
10. Login user biasa → masuk ke `index.xhtml`.
11. Login admin CS → masuk ke `admin_cs.xhtml`.
12. Buka halaman khusus tanpa login → diarahkan ke `akses_akun.xhtml`.
13. Login, lalu buka `akses_akun.xhtml` → langsung dilempar ke tujuan.
14. Coba buka `login.xhtml?tujuan=https://situs-lain.com` → tujuan harus diganti.
15. Logout, lalu cek `cek_sesi.php` → harus `guest`.

---

## 15. Troubleshooting

| Gejala | Penyebab | Solusi |
|---|---|---|
| Login selalu gagal | Password di database plaintext dan fallback tidak cocok | Cek isi kolom password; hash ulang. |
| Daftar berhasil tapi tidak login | Session tidak tersimpan | Cek `session_start()` dan cookie browser. |
| Redirect ke halaman salah | `?tujuan=` tidak valid | Regex akan mengganti ke `katalog.xhtml`. |
| Admin masuk ke beranda | Role di database bukan `admin_cs` | Cek kolom `role`. |
| Logout tapi masih login | Hanya `sessionStorage` yang dibersihkan | Pastikan `logout.php` dipanggil dan session server mati. |
| Form tidak mengirim | JavaScript error | Buka console browser. |

---

## 16. Ringkasan

- Registrasi memakai `password_hash()` dan role selalu `user`.
- Login memakai `password_verify()` dan `session_regenerate_id(true)`.
- Session menyimpan identitas dan role.
- Admin CS diarahkan ke dashboard, user biasa ke beranda.
- Logout harus membersihkan browser dan server.
- `cek_sesi.php` menjadi jembatan antara session PHP dan tampilan JavaScript.
