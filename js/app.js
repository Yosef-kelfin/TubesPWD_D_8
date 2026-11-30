/*
   ATLOF - JAVASCRIPT FRONTEND
   Pemrograman Web Dasar

   PENJELASAN UNTUK PEMBACA
   ------------------------
   Anggap file ini sebagai "otak" yang dipakai bersama oleh semua halaman.
   File ini TIDAK menyimpan data penting di browser. Data asli ada di MySQL.
   Cara berbicara dengan MySQL adalah lewat file PHP, misalnya laporan.php.
   JavaScript hanya meminta data, lalu menggambarnya ke layar.

   Kenapa sessionStorage tetap dipakai?
   sessionStorage hanya berfungsi sebagai "foto sementara" dari data server.
   Foto ini dipakai saat halaman baru dibuka supaya tampilan tidak kosong
   atau bergeser menunggu fetch selesai. Kalau tab browser ditutup, foto ini
   ikut hilang. Itu sebabnya sessionStorage bukan tempat menyimpan akun asli.

   localStorage sudah tidak dipakai untuk data akun. Baris yang memanggil
   localStorage.removeItem() hanya membersihkan sisa data dari versi lama.

   ALUR KERJA (baca sesuai nomor ini)
     1. Lapisan data  : mintaJson, kirimData, muatSesi/Laporan/SerahServer.
        Semua request PHP lewat fetch. Hasil selalu { ok, data }.
     2. Utilitas      : ambil, teks, pesan, bersihkan, tanggalBenar.
        Ini "alat bantu" kecil yang dipakai hampir semua bagian.
     3. Akun & akses  : sesi, login, daftar, logout, penjaga halaman.
        Menentukan siapa boleh membuka halaman apa.
     4. Halaman user  : beranda, katalog, detail, laporan saya, profil.
     5. Halaman admin : dashboard CS, serah terima, riwayat serah terima.
     6. Bootstrap     : renderHalaman dan mulai (dua fase render).

   DUA FASE RENDER (penting!)
     Fase 1: gambar halaman secepatnya dari cache sessionStorage.
     Fase 2: ambil data terbaru dari server, lalu gambar ulang hanya
             jika datanya benar-benar berubah.
     Tujuannya: posisi footer tidak melompat dan form yang sedang diketik
     tidak ikut ter-reset.

   ATURAN EMAS SAAT MENGUBAH KODE
     - Setiap teks dari user atau database wajib lewat bersihkan() sebelum
       masuk ke innerHTML. Ini mencegah XSS.
     - Setiap perubahan data wajib ditulis ke server (PHP/MySQL), bukan
       hanya ke browser.
     - Sebelum edit/hapus/ubah status, cek dulu kepemilikan datanya.
     - Fungsi render selalu aman kalau elemen yang dicari tidak ada.
       Satu file JS dipakai semua halaman, jadi ini wajib.

   Catatan gaya kode: sengaja memakai var, function biasa, dan Promise .then
   supaya kompatibel dengan browser lama dan dokumen XHTML Strict.
*/

// ========================================================
// LAPISAN DATA SERVER
// --------------------------------------------------------
// "Endpoint" itu sekadar alamat PHP yang bisa dihubungi dari JavaScript.
// Contoh: laporan.php?aksi=list artinya "tolong kirim daftar laporan".
//
// Semua komunikasi lewat fetch(). fetch() mengembalikan Promise, jadi
// hasilnya dibaca di .then(), bukan langsung dipakai.
//
// Kenapa dibungkus jadi { ok, data }?
// Karena ada dua macam kegagalan yang berbeda:
//   1. HTTP gagal (misalnya 404 atau 500) -> ok = false.
//   2. HTTP sukses, tapi server bilang status:'error' -> ok = true,
//      tetapi hasil.data.status = 'error'.
// Pemanggil wajib memeriksa keduanya. Itu sebabnya pola ini dipakai terus.
// ========================================================
// Dua variabel ini adalah "foto sementara" hasil fetch sebelumnya.
// null artinya: belum ada foto, jadi anggap daftar masih kosong.
// Foto ini dipakai render pertama supaya tinggi halaman stabil.
// Ingat: foto boleh basi, tapi selalu diganti dari server di fase 2.
var cacheLaporan = bacaSesi('atlofCacheLaporan', null); // null = belum dimuat dari server
// Polanya sama persis, hanya untuk catatan serah terima Admin CS.
// Jadi kalau cacheSerah kosong, halaman serah menampilkan keadaan kosong.
var cacheSerah = bacaSesi('atlofCacheSerah', null); // null = belum dimuat dari server

// Bersihkan sisa data akun simulasi dari versi lama. Data akun sekarang
// hanya tersimpan di tabel users (MySQL), bukan di localStorage.
try {
    localStorage.removeItem('atlofAkunLokal');
    localStorage.removeItem('atlofPasswordCS');
} catch (error) {
    // localStorage bisa diblokir browser; abaikan karena tidak dipakai lagi.
}

// mintaJson: "penerjemah" untuk semua permintaan ke server.
// Kenapa dibungkus? Supaya pemanggil tidak perlu mengulang pola
// fetch -> res.json() -> cek res.ok di setiap tempat.
// Kalau server mengirim balasan bukan JSON, res.json() akan error.
// Error itu ditangkap .catch() di pemanggil, lalu pengguna melihat pesan
// gagal, bukan halaman rusak.
function mintaJson(url, opsi) {
    // Kirim request; opsi default {} mencegah error saat argumen kedua kosong.
    return fetch(url, opsi || {}).then(function (res) {
        // Baca body JSON, lalu bungkus bersama status ok milik Response.
        return res.json().then(function (data) {
            return { ok: res.ok, data: data };
        });
    });
}

// kirimData: varian POST khusus untuk FormData.
// FormData itu "kotak isian form" yang juga muat file foto.
// Makanya dipakai untuk simpan laporan, simpan profil, dan serah terima.
//
// Dua header di bawah punya peran berbeda:
//   X-Requested-With -> petanda untuk PHP: "ini request AJAX, bukan buka halaman".
//   Accept           -> permintaan kita: "tolong balas dengan JSON".
// Tanpa petanda itu, PHP bisa mengirim redirect HTML dan res.json() gagal.
function kirimData(url, data) {
    return mintaJson(url, {
        method: 'POST',
        body: data,
        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
    });
}

// Sesi PHP adalah sumber kebenaran saat aplikasi berjalan lewat Apache.
// muatSesiServer: sinkronisasi awal dengan sesi PHP.
//
// Kenapa harus lewat http/https?
// Kalau file .xhtml dibuka langsung dengan file://, PHP tidak jalan.
// Akibatnya endpoint seperti cek_sesi.php tidak bisa dihubungi dan aplikasi
// tidak bisa login. Buka lewat XAMPP/Laragon, bukan klik file langsung.
function muatSesiServer() {
    // Ambil status login dari cek_sesi.php; cache:no-store memastikan
    // respons selalu baru dan tidak diambil dari cache browser.
    return (
        mintaJson('cek_sesi.php', {
            headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
            cache: 'no-store',
        })
            .then(function (hasil) {
                var data = hasil.data;
                // Jika server menyatakan login, salin identitas pengguna ke sessionStorage
                // agar halaman berikutnya dapat merender header/profil tanpa menunggu.
                if (hasil.ok && data && data.is_logged && data.user) {
                    // Penanda login dan penanda bahwa sesi berasal dari server.
                    sessionStorage.setItem('atlofMasuk', 'ya');
                    sessionStorage.setItem('atlofSesiServer', 'ya');
                    // Simpan profil ringkas: nama, email, Teams, telepon, peran, kampus CS,
                    // dan foto. Nilai yang tidak dikirim server diganti string kosong/null.
                    simpanSesi('atlofAkun', {
                        nama: data.user.nama,
                        email: data.user.email,
                        teams: data.user.teams || '',
                        telepon: data.user.telepon || '',
                        role: data.user.role || 'user',
                        kampus_cs: data.user.kampus_cs || null,
                        foto: data.user.foto || '',
                    });
                    // Bila server bilang belum login tetapi browser masih menyimpan penanda
                    // sesi server, bersihkan seluruh state agar tidak terjadi sesi hantu.
                } else if (sessionStorage.getItem('atlofSesiServer') === 'ya') {
                    sessionStorage.removeItem('atlofMasuk');
                    sessionStorage.removeItem('atlofAkun');
                    sessionStorage.removeItem('atlofSesiServer');
                    sessionStorage.removeItem('atlofCacheLaporan');
                    sessionStorage.removeItem('atlofCacheSerah');
                    cacheLaporan = null;
                    cacheSerah = null;
                }
            })
            // Kegagalan jaringan tidak mengubah sesi lokal; data akan dicoba
            // dimuat lagi pada navigasi/permintaan berikutnya.
            .catch(function () {})
    );
}

// muatLaporanServer: unduh daftar laporan dari laporan.php?aksi=list.
// Dilewati bila pengguna belum login.
function muatLaporanServer() {
    if (!sudahMasuk()) return Promise.resolve();
    return mintaJson('laporan.php?aksi=list', {
        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
        cache: 'no-store',
    })
        .then(function (hasil) {
            // Tiga pemeriksaan sebelum data dipercaya:
            //   1. hasil.ok      -> HTTP tidak error.
            //   2. status success -> server bilang operasinya berhasil.
            //   3. Array.isArray  -> isinya benar-benar daftar, bukan objek aneh.
            // Kalau salah satu gagal, cache lama sengaja dibiarkan.
            // Hanya data yang lolos ketiganya yang boleh mengganti cache.
            if (hasil.ok && hasil.data && hasil.data.status === 'success' && Array.isArray(hasil.data.data)) {
                cacheLaporan = hasil.data.data;
                simpanSesi('atlofCacheLaporan', cacheLaporan);
            }
        })
        .catch(function () {
            // Gagal memuat data terbaru: cache lama tetap ditampilkan.
        });
}

// muatSerahServer: unduh catatan serah terima; hanya untuk Admin CS
// karena endpoint ini berisi data lintas pengguna.
function muatSerahServer() {
    if (!adalahAdmin()) return Promise.resolve();
    return mintaJson('serah_terima.php?aksi=list', {
        headers: { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
        cache: 'no-store',
    })
        .then(function (hasil) {
            if (hasil.ok && hasil.data && hasil.data.status === 'success' && Array.isArray(hasil.data.data)) {
                cacheSerah = hasil.data.data;
                simpanSesi('atlofCacheSerah', cacheSerah);
            }
        })
        .catch(function () {
            // Gagal memuat data terbaru: cache lama tetap ditampilkan.
        });
}

// ambil: alias pendek document.getElementById agar kode render ringkas.
function ambil(id) {
    return document.getElementById(id);
}

// teks: set textContent hanya jika elemen ada, mencegah error saat
// komponen tertentu tidak dipasang di halaman yang sedang dibuka.
function teks(id, isi) {
    if (ambil(id)) {
        ambil(id).textContent = isi;
    }
}

// pesanTimer menyimpan id timeout toast agar pemanggilan pesan berikutnya
// dapat membatalkan timer lama (toast tidak menutup terlalu cepat).
var pesanTimer = null;

// Tampilkan pesan di halaman, bukan alert(), agar tidak memutus alur visual.
// pesan: menampilkan notifikasi non-blocking di pojok kanan bawah.
// Pesan dibuat sekali lalu dipakai ulang; klik pada toast menutupnya.
function pesan(isi) {
    // Cari elemen toast global; jika belum ada, buat baru di akhir body.
    var kotak = ambil('pesan-global');
    if (!kotak) {
        // createElementNS dipakai agar elemen valid untuk dokumen XHTML Strict;
        // fallback createElement disiapkan untuk browser lama.
        kotak = document.createElementNS ? document.createElementNS('http://www.w3.org/1999/xhtml', 'div') : document.createElement('div');
        kotak.id = 'pesan-global';
        // Atribut aksesibilitas: role=status dan aria-live=polite membuat pembaca
        // layar mengumumkan pesan tanpa menghentikan aktivitas pengguna.
        kotak.title = 'Klik untuk menutup pesan';
        kotak.setAttribute('role', 'status');
        kotak.setAttribute('aria-live', 'polite');
        // Klik di mana pun pada toast langsung menyembunyikannya.
        kotak.onclick = function () {
            this.style.display = 'none';
        };
        document.body.appendChild(kotak);
    }
    // Cara menentukan warna toast sengaja disederhanakan:
    // kalau teks mengandung "berhasil", warnanya hijau; selain itu merah.
    // Jadi jangan menulis "Data tersimpan." untuk sukses.
    // Tambahkan kata "berhasil" supaya user tidak melihat pesan error palsu.
    var gagal = String(isi).toLowerCase().indexOf('berhasil') == -1;
    kotak.className = 'pesan-form' + (gagal ? ' gagal' : '');
    kotak.textContent = isi;
    kotak.style.display = 'block';
    // Toast otomatis hilang setelah 6 detik; clearTimeout mencegah timer
    // sebelumnya menutup toast baru.
    if (typeof setTimeout == 'function') {
        if (pesanTimer) clearTimeout(pesanTimer);
        pesanTimer = setTimeout(function () {
            kotak.style.display = 'none';
        }, 6000);
    }
}

// Simpan perubahan sementara selama tab browser masih dibuka.
// simpanSesi: menyimpan objek ke sessionStorage dalam bentuk JSON.
// sessionStorage bertahan selama tab terbuka dan terpisah per tab.
function simpanSesi(nama, data) {
    sessionStorage.setItem(nama, JSON.stringify(data));
}

// bacaSesi: membaca JSON dari sessionStorage. Jika data rusak/tidak valid,
// kembalikan nilaiAwal agar aplikasi tidak berhenti karena parse error.
function bacaSesi(nama, nilaiAwal) {
    var data = sessionStorage.getItem(nama);
    if (data) {
        try {
            return JSON.parse(data);
        } catch (error) {
            return nilaiAwal;
        }
    }
    return nilaiAwal;
}

// sudahMasuk: penanda login yang dipakai semua pengecekan halaman.
function sudahMasuk() {
    return sessionStorage.getItem('atlofMasuk') == 'ya';
}

// dataAkun: profil pengguna aktif dari sessionStorage, dengan nilai
// default aman bila belum ada data.
function dataAkun() {
    return bacaSesi('atlofAkun', { nama: 'Pengguna ATLOF', email: '', teams: '', role: 'user' });
}

// adalahAdmin: login aktif DAN peran pengguna adalah admin_cs.
function adalahAdmin() {
    return sudahMasuk() && dataAkun().role == 'admin_cs';
}

// laporanMilikSaya: menyaring semua laporan berdasarkan email pelapor
// yang sedang login, dipakai halaman "Laporan Saya".
function laporanMilikSaya() {
    var daftar = semuaLaporan();
    var email = dataAkun().email;
    var hasil = [];
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].pelaporEmail == email) hasil.push(daftar[i]);
    }
    return hasil;
}

// namaKampus: memetakan kode kampus ke nama gedung lengkap.
// Mendukung nama "CS Kampus X" dengan rekursi agar hasilnya
// "CS Kampus X - Gedung ...".
function namaKampus(nama) {
    var gedung = {
        'Kampus 1': 'Gedung Alfonsus Mrican',
        'Kampus 2': 'Gedung Thomas Aquinas',
        'Kampus 3': 'Gedung Bonaventura',
        'Kampus 4': 'Gedung Theresa',
    };
    if (gedung[nama]) return nama + ' - ' + gedung[nama];
    if (nama.indexOf('CS Kampus ') == 0) {
        var kampus = nama.replace('CS ', '');
        if (gedung[kampus]) return 'CS ' + namaKampus(kampus);
    }
    return nama;
}

// halamanIni: mengambil nama file dari path URL (mis. katalog.xhtml).
// Fallback index.xhtml dipakai bila path berakhir dengan slash.
function halamanIni() {
    var url = window.location.pathname.split('/');
    return url[url.length - 1] || 'index.xhtml';
}

// tujuanSebelumnya: membaca ?tujuan= supaya setelah login user kembali
// ke halaman yang tadi diminta, bukan selalu ke beranda.
//
// Kenapa pakai regex?
// Parameter URL bisa diisi alamat jahat seperti https://situs-lain.com.
// Kalau langsung dipakai, user bisa dikirim ke situs lain setelah login.
// Ini disebut open redirect. Regex di bawah hanya mengizinkan pola:
//   huruf kecil atau underscore + .xhtml
//   lalu opsional ?id=angka
// Contoh boleh: katalog.xhtml, detail.xhtml?id=12.
// Contoh ditolak: https://situs-lain.com, ../admin_cs.xhtml.
// Kalau ditolak, otomatis diganti katalog.xhtml.
function tujuanSebelumnya() {
    var parameter = new URLSearchParams(window.location.search);
    var tujuan = parameter.get('tujuan') || 'katalog.xhtml';
    // Hanya boleh pindah ke halaman dalam folder ini.
    if (!/^[a-z_]+\.xhtml(?:\?id=\d+)?$/.test(tujuan)) {
        tujuan = 'katalog.xhtml';
    }
    return tujuan;
}

// halamanAkun: true bila halaman saat ini login atau pendaftaran.
function halamanAkun() {
    return halamanIni() == 'login.xhtml' || halamanIni() == 'pendaftaran.xhtml';
}

// pergiKeAkses: mengarahkan pengguna ke halaman perantara akses_akun,
// sambil membawa tujuan asal yang sudah di-encode.
function pergiKeAkses(tujuan) {
    window.location.href = 'akses_akun.xhtml?tujuan=' + encodeURIComponent(tujuan);
}

// keluar: logout harus membersihkan DUA tempat sekaligus.
//   1. Browser -> hapus penanda login dan cache di sessionStorage.
//   2. Server  -> panggil logout.php supaya sesi PHP ikut mati.
// Kalau hanya browser yang dibersihkan, sesi server masih hidup.
//
// Kenapa pakai .finally()?
// Supaya tetap diarahkan ke beranda walau request logout gagal.
// Jadi user tidak terjebak di halaman yang tampaknya masih login.
function keluar() {
    sessionStorage.removeItem('atlofMasuk');
    sessionStorage.removeItem('atlofAkun');
    sessionStorage.removeItem('atlofSesiServer');
    sessionStorage.removeItem('atlofCacheLaporan');
    sessionStorage.removeItem('atlofCacheSerah');
    try {
        localStorage.removeItem('atlofAkunLokal');
        localStorage.removeItem('atlofPasswordCS');
    } catch (error) {
        // Abaikan bila localStorage diblokir; data utama ada di MySQL.
    }
    if (window.fetch) {
        fetch('logout.php', {
            method: 'POST',
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        }).finally(function () {
            window.location.href = 'index.xhtml';
        });
    } else {
        window.location.href = 'index.xhtml';
    }
}

// Cegah kunjungan langsung ke halaman khusus sebelum login.
// Pemeriksaan dijalankan dua kali: sebelum sesi PHP dimuat dan sesudahnya.
// Kenapa dua kali? Karena penanda di browser bisa tertinggal dari tab lama.
//
// halamanKhusus: halaman yang hanya boleh dibuka setelah login.
var halamanKhusus = [
    'katalog.xhtml',
    'detail.xhtml',
    'buat_laporan.xhtml',
    'edit_laporan.xhtml',
    'laporan_saya.xhtml',
    'profil.xhtml',
    'admin_cs.xhtml',
    'serah_terima.xhtml',
    'riwayat_serah_terima.xhtml',
];
// halamanAdminSaja: subset halaman yang hanya boleh dibuka Admin CS.
var halamanAdminSaja = ['admin_cs.xhtml', 'serah_terima.xhtml', 'riwayat_serah_terima.xhtml'];
// Simpan nama halaman sekali agar pengecekan tidak berulang.
var sekarang = halamanIni();

// cekAksesHalaman: penjaga akses terpusat.
// Dua aturan yang dijaga:
//   - Belum login membuka halaman khusus -> lempar ke akses_akun.xhtml.
//   - User biasa membuka halaman admin -> kembalikan ke beranda.
//
// Fungsi ini mengembalikan false kalau halaman akan di-redirect.
// Pemanggil lalu berhenti merender. Ini mencegah data sensitif sempat
// muncul di layar sebelum halaman berpindah.
function cekAksesHalaman() {
    if (!sudahMasuk() && halamanKhusus.indexOf(sekarang) != -1) {
        pergiKeAkses(sekarang + window.location.search);
        return false;
    }
    if (sudahMasuk() && !adalahAdmin() && halamanAdminSaja.indexOf(sekarang) != -1) {
        window.location.href = 'index.xhtml';
        return false;
    }
    return true;
}

// headerAkunSiap mencegah pemasangan ulang tombol akun saat render
// kedua (setelah data server dimuat).
var headerAkunSiap = false;

// Atur tombol Masuk/Daftar pada header.
// pasangHeaderAkun: mengganti area menu akun dengan tombol Profil/Keluar
// dan menambahkan menu Dashboard CS untuk admin. Fungsi idempoten berkat
// headerAkunSiap agar event handler tidak terpasang dua kali.
function pasangHeaderAkun() {
    if (!ambil('menu-akun') || !sudahMasuk() || headerAkunSiap) return;
    headerAkunSiap = true;
    ambil('menu-akun').innerHTML =
        '<a href="profil.xhtml" class="tombol tombol-outline tombol-kecil">Profil</a>' +
        '<button id="keluar-header" type="button" class="tombol tombol-kecil tombol-keluar">Keluar</button>';
    ambil('keluar-header').onclick = keluar;
    if (adalahAdmin()) {
        var daftarMenu = document.querySelector('.menu-links');
        if (daftarMenu) {
            daftarMenu.innerHTML += '<a href="admin_cs.xhtml"' + (sekarang == 'admin_cs.xhtml' ? ' class="aktif"' : '') + '>Dashboard CS</a>';
        }
    }
}

// Tautan katalog / laporan dari beranda harus melewati halaman akun.
// pasangTautanAkses: mencegat klik tautan ke halaman khusus saat pengguna
// belum login, lalu mengarahkannya ke halaman akses. IIFE dipakai agar
// nilai link pada loop tetap terikat benar ke masing-masing handler.
function pasangTautanAkses() {
    var tautan = document.getElementsByTagName('a');
    for (var t = 0; t < tautan.length; t++) {
        (function (link) {
            var halaman = link.getAttribute('href') || '';
            if (
                !sudahMasuk() &&
                /^(katalog|detail|buat_laporan|edit_laporan|laporan_saya|profil|admin_cs|serah_terima|riwayat_serah_terima)\.xhtml/.test(halaman)
            ) {
                link.onclick = function (event) {
                    event.preventDefault();
                    pergiKeAkses(halaman);
                };
            }
        })(tautan[t]);
    }
}

// Ubah teks menjadi aman sebelum dimasukkan ke innerHTML.
// innerHTML mengartikan teks sebagai HTML, bukan sekadar tulisan.
// Kalau user mengetik <script>, browser bisa menjalankannya. Itu XSS.
// bersihkan() mengganti karakter berbahaya:
//   &  -> &amp;     <  -> &lt;     >  -> &gt;     "  -> &quot;
// Hasilnya tetap terlihat sama di layar, tapi tidak bisa jadi perintah.
//Semua teks dinamis wajib lewat sini sebelum dirakit jadi HTML.
function bersihkan(nilai) {
    return String(nilai).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// namaKategori: mengubah kode kategori menjadi label yang mudah dibaca.
// Kategori selain dua kode khusus diubah menjadi Title Case.
function namaKategori(kategori) {
    if (kategori == 'pakaian_jaket') return 'Pakaian / Jaket';
    if (kategori == 'dompet_kartu') return 'Dompet / Kartu';
    if (kategori == 'lainnya') return 'Lainnya';
    return kategori.charAt(0).toUpperCase() + kategori.slice(1);
}

// namaStatus: label status laporan sesuai jenis alurnya.
function namaStatus(status) {
    if (status == 'masih_dicari') return 'Masih dicari';
    if (status == 'belum_dikembalikan') return 'Belum dikembalikan';
    if (status == 'sudah_ditemukan') return 'Sudah ditemukan';
    return 'Sudah dikembalikan';
}

// Satu kelas warna untuk semua status, dipakai kartu, detail, katalog, dan dashboard.
// kelasStatus: memetakan banyak variasi status ke tiga kelas warna
// (selesai/diterima/menunggu) agar tampilan konsisten di semua halaman.
function kelasStatus(status) {
    if (status == 'sudah_dikembalikan' || status == 'dikembalikan' || status == 'selesai') return 'selesai';
    if (status == 'sudah_ditemukan' || status == 'diterima') return 'diterima';
    return 'menunggu';
}

// semuaLaporan: sumber data laporan untuk seluruh UI.
// Data berasal dari MySQL melalui laporan.php; cache hanya mempercepat
// render pertama. Sebelum server selesai dimuat, kembalikan array kosong.
function semuaLaporan() {
    return cacheLaporan || [];
}

// buatKartu: merakit HTML satu kartu barang.
// Semua teks dinamis di-escape dengan bersihkan(); id dan jenis dipakai
// untuk tautan detail serta kelas badge. Gambar memakai object-fit:cover.
function buatKartu(b) {
    return (
        '<div class="kartu-barang">' +
        '<a class="gambar-barang" href="detail.xhtml?id=' +
        b.id +
        '"><img src="' +
        bersihkan(b.gambar) +
        '" alt="" /></a>' +
        '<div class="isi-kartu">' +
        '<div class="lencana-baris"><span class="lencana ' +
        b.jenis +
        '">' +
        (b.jenis == 'hilang' ? 'Hilang' : 'Ditemukan') +
        '</span>' +
        '<span class="lencana ' +
        kelasStatus(b.status) +
        '">' +
        namaStatus(b.status) +
        '</span></div>' +
        '<h3><a href="detail.xhtml?id=' +
        b.id +
        '">' +
        bersihkan(b.nama) +
        '</a></h3>' +
        '<p>' +
        namaKategori(b.kategori) +
        '</p>' +
        '<p>Lokasi: ' +
        bersihkan(namaKampus(b.lokasi)) +
        '</p><p>' +
        bersihkan(b.tanggal) +
        '</p></div></div>'
    );
}

// tampilkanBarang: merender array laporan menjadi kartu ke dalam elemen
// dengan id tertentu; keluar aman bila elemen tidak ada di halaman.
function tampilkanBarang(id, daftar) {
    var bagian = ambil(id);
    if (!bagian) return;
    var hasil = '';
    for (var i = 0; i < daftar.length; i++) {
        hasil += buatKartu(daftar[i]);
    }
    bagian.innerHTML = hasil;
}

// Beranda: pengunjung melihat petunjuk, pengguna masuk melihat laporan terbaru.
// tampilkanBeranda: untuk pengguna yang sudah login, sembunyikan panduan
// pengunjung, tampilkan bagian terbaru (maksimal 6 laporan), dan atur
// keadaan kosong bila belum ada laporan.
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

// Halaman pilihan masuk / daftar.
// Halaman akses_akun: teruskan tujuan asal ke tombol Masuk/Daftar.
// Pengguna yang sudah login langsung dilempar ke tujuan tersebut.
if (ambil('akses-masuk')) {
    var lokasiTujuan = encodeURIComponent(tujuanSebelumnya());
    ambil('akses-masuk').href = 'login.xhtml?tujuan=' + lokasiTujuan;
    ambil('akses-daftar').href = 'pendaftaran.xhtml?tujuan=' + lokasiTujuan;
    if (sudahMasuk()) window.location.href = tujuanSebelumnya();
}

// Pindah antara form login dan daftar dengan tujuan tetap sama.
// Halaman login/daftar: pertahankan parameter tujuan saat berpindah
// antara kedua formulir agar alur kembali tetap konsisten.
if (halamanAkun()) {
    var tujuanLogin = encodeURIComponent(tujuanSebelumnya());
    if (ambil('link-daftar')) ambil('link-daftar').href = 'pendaftaran.xhtml?tujuan=' + tujuanLogin;
    if (ambil('link-login')) ambil('link-login').href = 'login.xhtml?tujuan=' + tujuanLogin;
}

// cekEmail: validasi sederhana format email (ada @ dan domain bertitik).
function cekEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// cekTeams: memastikan akun memakai email mahasiswa UAJY dengan pola
// NIM 9 digit diikuti @students.uajy.ac.id.
function cekTeams(teams) {
    return /^\d{9}@students\.uajy\.ac\.id$/.test(teams);
}

// Pendaftaran akun pengguna baru; akun disimpan di tabel users (MySQL).
// Penanganan form pendaftaran akun baru.
// Blok ini hanya berjalan pada halaman yang memiliki #form-daftar.
if (ambil('form-daftar')) {
    if (ambil('input-tujuan-daftar')) {
        ambil('input-tujuan-daftar').value = tujuanSebelumnya();
    }
    // Baca parameter URL, misalnya pesan error yang dikirim proses_daftar.php
    // setelah redirect, lalu tampilkan sebagai toast.
    var paramDaftar = new URLSearchParams(window.location.search);
    if (paramDaftar.has('error')) {
        pesan(paramDaftar.get('error'));
    }

    // Saat form dikirim: hentikan submit bawaan agar halaman tidak reload,
    // lalu validasi di sisi klien sebelum mengirim ke server.
    ambil('form-daftar').onsubmit = function (event) {
        event.preventDefault();
        // Ambil nilai form, rapikan spasi, dan normalisasi email/Teams ke
        // huruf kecil agar penyimpanan konsisten.
        var nama = ambil('nama').value.trim();
        var email = ambil('email').value.trim().toLowerCase();
        var teams = ambil('teams').value.trim().toLowerCase();
        var password = ambil('password').value;
        var konfirmasi = ambil('konfirmasi') ? ambil('konfirmasi').value : '';
        var tujuan = tujuanSebelumnya();

        // Validasi dasar: nama, format email, Teams, dan panjang password
        // minimal 8 karakter harus terpenuhi.
        if (!nama || !cekEmail(email) || !teams || password.length < 8) {
            pesan('Lengkapi data dengan benar. Password minimal 8 karakter.');
            return;
        }
        // Validasi khusus email mahasiswa UAJY (NIM 9 digit @students.uajy.ac.id).
        if (!cekTeams(teams)) {
            pesan('Format email belum sesuai. Pastikan menggunakan email mahasiswa UAJY.');
            return;
        }
        // Password dan konfirmasinya harus sama persis.
        if (password !== konfirmasi) {
            pesan('Konfirmasi password tidak sama.');
            return;
        }

        // Kirim data ke proses_daftar.php. Semua akun baru disimpan di
        // tabel users (MySQL); tidak ada akun yang dibuat di browser.
        var dataKirim = new FormData();
        dataKirim.append('nama', nama);
        dataKirim.append('email', email);
        dataKirim.append('teams', teams);
        dataKirim.append('password', password);
        dataKirim.append('konfirmasi', konfirmasi);
        dataKirim.append('tujuan', tujuan);

        // Kirim POST dengan header AJAX. Respons diubah menjadi JSON, lalu
        // status HTTP dan status logika diperiksa terpisah.
        fetch('proses_daftar.php', {
            method: 'POST',
            body: dataKirim,
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        })
            .then(function (res) {
                return res.json().then(function (data) {
                    return { ok: res.ok, data: data };
                });
            })
            // Jika server menolak, tampilkan pesan dari server; jika berhasil,
            // simpan profil sesi untuk render cepat lalu lanjutkan redirect.
            .then(function (hasil) {
                var data = hasil.data;
                if (!hasil.ok || data.status !== 'success') {
                    pesan(data.message || 'Pendaftaran gagal.');
                    return;
                }
                var user = data.user;
                simpanSesi('atlofAkun', {
                    nama: user.nama,
                    email: user.email,
                    teams: user.teams || '',
                    telepon: user.telepon || '',
                    role: user.role || 'user',
                });
                sessionStorage.setItem('atlofMasuk', 'ya');
                sessionStorage.setItem('atlofSesiServer', 'ya');
                window.location.href = data.redirect || tujuan;
            })
            // Kegagalan jaringan berarti akun tidak tersimpan di database.
            .catch(function () {
                pesan('Gagal menghubungi server. Periksa koneksi lalu coba lagi.');
            });
    };
}

// Login pengguna dan Admin CS; kredensial diverifikasi dari tabel users.
// Penanganan form login untuk pengguna maupun Admin CS.
if (ambil('form-login')) {
    if (ambil('input-tujuan')) {
        ambil('input-tujuan').value = tujuanSebelumnya();
    }
    // Baca parameter error/pesan dari URL (hasil redirect server) dan
    // tampilkan sebagai notifikasi agar pengguna tahu penyebab kegagalan.
    var paramUrl = new URLSearchParams(window.location.search);
    if (paramUrl.has('error')) {
        pesan(paramUrl.get('error'));
    }
    if (paramUrl.has('pesan')) {
        pesan(paramUrl.get('pesan'));
    }

    // Saat login dikirim: cegah reload halaman dan mulai validasi.
    ambil('form-login').onsubmit = function (event) {
        event.preventDefault();
        // Ambil email (huruf kecil) dan password apa adanya, lalu simpan tujuan
        // agar setelah login pengguna kembali ke halaman yang tadi diminta.
        var email = ambil('email').value.trim().toLowerCase();
        var password = ambil('password').value;
        var tujuan = tujuanSebelumnya();

        // Email harus valid dan password tidak boleh kosong.
        if (!cekEmail(email) || !password) {
            pesan('Masukkan email dan password yang benar.');
            return;
        }

        // Kirim email/password ke proses_login.php. Kredensial diverifikasi
        // terhadap tabel users di MySQL; password dikirim lewat body POST.
        var dataKirim = new FormData();
        dataKirim.append('email', email);
        dataKirim.append('password', password);
        dataKirim.append('tujuan', tujuan);

        // Kirim permintaan login dan normalisasi respons menjadi JSON.
        fetch('proses_login.php', {
            method: 'POST',
            body: dataKirim,
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        })
            .then(function (res) {
                return res.json().then(function (data) {
                    return { ok: res.ok, data: data };
                });
            })
            // Jika login gagal, tampilkan pesan server dan hentikan proses.
            .then(function (hasil) {
                var data = hasil.data;
                if (!hasil.ok || data.status !== 'success') {
                    pesan(data.message || 'Email atau password salah.');
                    return;
                }
                var user = data.user;
                // Cabang admin: simpan profil lengkap (termasuk kampus dan foto)
                // lalu arahkan ke dashboard admin.
                if (user.role === 'admin_cs') {
                    simpanSesi('atlofAkun', {
                        nama: user.nama,
                        email: user.email,
                        teams: user.teams || '',
                        telepon: user.telepon || '',
                        role: 'admin_cs',
                        kampus_cs: user.kampus_cs,
                        foto: user.foto || '',
                    });
                    sessionStorage.setItem('atlofMasuk', 'ya');
                    sessionStorage.setItem('atlofSesiServer', 'ya');
                    window.location.href = data.redirect || 'admin_cs.xhtml';
                    // Cabang pengguna: simpan profil, lalu kembali ke tujuan awal.
                    // Tujuan admin_cs.xhtml ditolak untuk pengguna biasa.
                } else {
                    simpanSesi('atlofAkun', {
                        nama: user.nama,
                        email: user.email,
                        teams: user.teams || '',
                        telepon: user.telepon || '',
                        role: 'user',
                        foto: user.foto || '',
                    });
                    sessionStorage.setItem('atlofMasuk', 'ya');
                    sessionStorage.setItem('atlofSesiServer', 'ya');
                    window.location.href = data.redirect || (tujuan == 'admin_cs.xhtml' ? 'index.xhtml' : tujuan);
                }
            })
            // Bila server tidak dapat dihubungi, login tidak dapat dilakukan
            // karena kredensial hanya tersedia di database.
            .catch(function () {
                pesan('Gagal menghubungi server. Periksa koneksi lalu coba lagi.');
            });
    };
}

// Tombol mata (show/hide password) untuk semua input password.
// Setiap tombol mengetahui input targetnya lewat atribut data-target.
// Tombol mata untuk menampilkan/menyembunyikan semua input password.
// Loop dengan IIFE agar variabel tombol terikat ke handler masing-masing.
var tombolMataList = document.querySelectorAll('.tombol-mata');
for (var i = 0; i < tombolMataList.length; i++) {
    (function (tombol) {
        tombol.onclick = function (event) {
            event.preventDefault();
            var targetId = this.getAttribute('data-target');
            var inputTarget = ambil(targetId);
            if (!inputTarget) return;

            var ikonBuka = this.querySelector('.ikon-mata-buka');
            var ikonTutup = this.querySelector('.ikon-mata-tutup');

            // Jika masih password: ubah ke text (terlihat), tampilkan ikon mata
            // terbuka, sembunyikan ikon tertutup, dan perbarui label aksesibilitas.
            // Kondisi sebaliknya mengembalikan input menjadi password.
            if (inputTarget.type === 'password') {
                inputTarget.type = 'text';
                if (ikonBuka) ikonBuka.style.display = 'block';
                if (ikonTutup) ikonTutup.style.display = 'none';
                this.setAttribute('aria-label', 'Sembunyikan password');
            } else {
                inputTarget.type = 'password';
                if (ikonBuka) ikonBuka.style.display = 'none';
                if (ikonTutup) ikonTutup.style.display = 'block';
                this.setAttribute('aria-label', 'Tampilkan password');
            }
        };
    })(tombolMataList[i]);
}

// Katalog: pencarian, kategori, jenis, lokasi dan status.
// filterBarang: menerapkan pencarian teks dan semua filter katalog
// secara AND, bukan OR.
// Artinya: sebuah barang harus lolos SEMUA syarat yang sedang diisi.
// Contoh: kata "jaket" + jenis "hilang" + status "masih dicari".
// Barang yang namanya jaket tapi statusnya selesai tetap tidak muncul.
// Pencarian teks mencakup tiga kolom: nama, lokasi, dan deskripsi.
function filterBarang() {
    if (!ambil('semua-barang')) return;
    var kata = ambil('cari').value.toLowerCase();
    var jenis = ambil('filter-jenis').value;
    var kategori = ambil('filter-kategori').value;
    var lokasi = ambil('filter-lokasi').value;
    var status = ambil('filter-status').value;
    var hasil = [];
    // Mulai dari seluruh laporan; setiap filter yang tidak cocok akan
    // melewati item (continue) sehingga hasil hanya berisi yang sesuai.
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
    // Render hasil, perbarui jumlah temuan, dan tampilkan keadaan kosong
    // bila tidak ada laporan yang cocok.
    tampilkanBarang('semua-barang', hasil);
    teks('jumlah-barang', hasil.length + ' laporan ditemukan');
    ambil('tidak-ada').style.display = hasil.length ? 'none' : 'block';
}

// Inisialisasi kontrol katalog: tombol Terapkan, submit form pencarian,
// dan tombol Reset yang mengosongkan semua filter lalu merender ulang.
if (ambil('semua-barang')) {
    ambil('tombol-filter').onclick = filterBarang;
    ambil('form-cari').onsubmit = function (event) {
        event.preventDefault();
        filterBarang();
    };
    ambil('tombol-reset').onclick = function () {
        ambil('cari').value = '';
        ambil('filter-jenis').value = '';
        ambil('filter-kategori').value = '';
        ambil('filter-lokasi').value = '';
        ambil('filter-status').value = '';
        filterBarang();
    };
}

// cariBarang: mencari satu laporan berdasarkan id (perbandingan longgar
// karena id dari URL berupa string).
function cariBarang(id) {
    var daftar = semuaLaporan();
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].id == id) return daftar[i];
    }
    return null;
}

// Detail barang.
// tampilkanDetail: mengisi halaman detail berdasarkan parameter ?id=.
// Jika id tidak ditemukan, tampilkan pesan pengganti.
function tampilkanDetail() {
    if (!ambil('detail-nama') || !sudahMasuk()) return;
    // Ambil id dari query string dan konversi ke Number.
    var detailId = Number(new URLSearchParams(window.location.search).get('id'));
    var detail = cariBarang(detailId);
    if (detail) {
        // Isi elemen detail: foto, nama, badge jenis/status, pelapor, kategori,
        // lokasi (ditambah detail lokasi bila ada), tanggal, lokasi penyimpanan,
        // dan deskripsi.
        ambil('detail-foto').src = detail.gambar;
        teks('detail-nama', detail.nama);
        var jenisDetail = ambil('detail-jenis');
        jenisDetail.className = 'lencana ' + detail.jenis;
        teks('detail-jenis', detail.jenis == 'hilang' ? 'Hilang' : 'Ditemukan');
        var statusDetail = ambil('detail-status');
        statusDetail.className = 'lencana ' + kelasStatus(detail.status);
        teks('detail-status', namaStatus(detail.status));
        teks('detail-pelapor', 'Dilaporkan oleh ' + detail.pelapor);
        teks('detail-kategori', namaKategori(detail.kategori));
        teks('detail-lokasi', detail.detail_lokasi ? namaKampus(detail.lokasi) + ' - ' + detail.detail_lokasi : namaKampus(detail.lokasi));
        teks('detail-tanggal', detail.tanggal);
        teks('detail-simpan', namaKampus(detail.penyimpanan));
        teks('detail-deskripsi', detail.deskripsi);
        // Cek apakah barang dititipkan di CS kampus.
        // Penandaannya sederhana: kolom penyimpanan diawali "CS Kampus ".
        //
        // Kalau dititipkan, yang dikontak adalah CS, bukan penemunya.
        // Nomor CS diambil dari database (telepon_cs), bukan dari teks bebas.
        // Kalau nomor CS kosong:
        //   - admin kampus terkait melihat tombol "atur WhatsApp";
        //   - user biasa disarankan menghubungi penemu.
        //
        // Kalau tidak dititipkan, kontaknya pelapor lewat Microsoft Teams.
        var titipCS = detail.penyimpanan && detail.penyimpanan.indexOf('CS Kampus ') == 0;
        var telepon = detail.telepon || '';
        var teams = detail.teams || '';
        var kontakPenemu = false;
        var timTeams = ambil('detail-teams');
        var aturWa = ambil('detail-atur-wa');
        if (aturWa) aturWa.style.display = 'none';
        // Barang titipan CS: nomor layanan berasal dari kolom telepon pada
        // tabel users (dikirim laporan.php sebagai telepon_cs).
        if (titipCS) {
            var lokasiCS = detail.penyimpanan.replace('CS ', '');
            // Nomor CS dibaca dari database; string kosong bila belum diatur.
            var teleponCs = detail.telepon_cs || '';
            if (timTeams) timTeams.style.display = 'none';
            if (ambil('detail-teams-error')) ambil('detail-teams-error').style.display = 'none';
            if (teleponCs) {
                telepon = teleponCs;
                teks(
                    'detail-info-kontak',
                    'Barang ditangani oleh ' +
                        namaKampus(detail.penyimpanan) +
                        '. Hubungi CS kampus untuk proses pengambilan dan verifikasi kepemilikan.',
                );
                // Jika nomor CS belum ada tetapi pelapor punya nomor, tampilkan opsi
                // menghubungi penemu. Admin kampus terkait mendapat tombol atur WhatsApp.
            } else if (telepon) {
                if (adalahAdmin() && dataAkun().kampus_cs == lokasiCS) {
                    teks(
                        'detail-info-kontak',
                        'Barang ditangani oleh ' +
                            namaKampus(detail.penyimpanan) +
                            '. Nomor WhatsApp layanan belum tersedia. Atur nomor layanan agar pemilik dapat menghubungi CS.',
                    );
                    if (aturWa) aturWa.style.display = 'inline-flex';
                    telepon = '';
                } else {
                    kontakPenemu = true;
                    teks(
                        'detail-info-kontak',
                        'Nomor WhatsApp layanan CS belum tersedia. Hubungi penemu untuk menanyakan informasi barang dan lakukan verifikasi kepemilikan sebelum pengambilan.',
                    );
                }
            } else {
                teks('detail-info-kontak', 'Barang ditangani oleh ' + namaKampus(detail.penyimpanan) + '. Nomor WhatsApp layanan belum tersedia.');
                if (aturWa && adalahAdmin() && dataAkun().kampus_cs == lokasiCS) {
                    aturWa.style.display = 'inline-flex';
                }
            }
            // Barang tidak dititipkan di CS: arahkan pengguna menghubungi pelapor
            // melalui Microsoft Teams. Tautan dinonaktifkan bila akun Teams kosong.
        } else {
            teks('detail-info-kontak', 'Hubungi pelapor untuk menanyakan informasi dan verifikasi barang.');
            var timTeamsError = ambil('detail-teams-error');
            if (timTeams) {
                timTeams.textContent = 'Hubungi via Microsoft Teams';
                if (teams) {
                    timTeams.href = 'https://teams.microsoft.com/l/chat/0/0?users=' + encodeURIComponent(teams);
                    timTeams.className = 'tombol tombol-kuning';
                    timTeams.removeAttribute('aria-disabled');
                    timTeams.removeAttribute('tabindex');
                    if (timTeamsError) timTeamsError.style.display = 'none';
                } else {
                    timTeams.removeAttribute('href');
                    timTeams.className = 'tombol tombol-kuning tombol-nonaktif';
                    timTeams.setAttribute('aria-disabled', 'true');
                    timTeams.setAttribute('tabindex', '-1');
                    if (timTeamsError) timTeamsError.style.display = 'block';
                }
                timTeams.style.display = 'inline-flex';
            }
        }
        // Bangun tautan WhatsApp dari nomor telepon: buang karakter non-digit
        // dan ubah awalan 0 menjadi kode negara 62.
        if (telepon) {
            var nomorWhatsapp = telepon.replace(/[^0-9]/g, '');
            if (nomorWhatsapp.charAt(0) == '0') nomorWhatsapp = '62' + nomorWhatsapp.slice(1);
            var tautanWa = ambil('detail-whatsapp-link');
            tautanWa.textContent = kontakPenemu ? 'Hubungi penemu via WhatsApp' : 'Hubungi via WhatsApp';
            tautanWa.href = 'https://wa.me/' + nomorWhatsapp;
            ambil('detail-whatsapp').style.display = 'flex';
        } else {
            ambil('detail-whatsapp').style.display = 'none';
        }
        // Jika laporan tidak ditemukan, tampilkan judul pengganti.
    } else {
        teks('detail-nama', 'Laporan tidak ditemukan');
    }
}

// Pengguna memilih status lewat dropdown, lalu menekan Simpan status.
// pilihanStatus: membuat elemen <select> berisi status yang valid
// sesuai jenis laporan (hilang vs ditemukan). Status saat ini diberi
// atribut selected agar dropdown menampilkan nilai yang benar.
function pilihanStatus(b, awalan) {
    var pilihan =
        b.jenis == 'hilang'
            ? [
                  ['masih_dicari', 'Masih dicari'],
                  ['sudah_ditemukan', 'Sudah ditemukan'],
              ]
            : [
                  ['belum_dikembalikan', 'Belum dikembalikan'],
                  ['sudah_dikembalikan', 'Sudah dikembalikan'],
              ];
    var isi = '<select id="' + awalan + b.id + '" title="Pilih status laporan">';
    for (var i = 0; i < pilihan.length; i++) {
        isi +=
            '<option value="' + pilihan[i][0] + '"' + (b.status == pilihan[i][0] ? ' selected="selected"' : '') + '>' + pilihan[i][1] + '</option>';
    }
    return isi + '</select>';
}

// perbaruiLaporanSaya: merender kartu laporan milik pengguna, lengkap
// dengan kontrol ubah status dan tombol edit/hapus.
function perbaruiLaporanSaya() {
    if (!ambil('barang-saya')) return;
    // Ambil laporan milik pengguna dan siapkan penghitung per jenis.
    var daftar = laporanMilikSaya();
    var isi = '';
    var hilang = 0;
    var ditemukan = 0;
    for (var i = 0; i < daftar.length; i++) {
        var b = daftar[i];
        if (b.jenis == 'hilang') hilang++;
        else ditemukan++;
        // Barang temuan yang dititipkan di CS tidak boleh diubah statusnya
        // oleh pelapor karena kewenangannya ada pada Admin CS.
        var dititipCS = b.jenis == 'ditemukan' && b.penyimpanan.indexOf('CS Kampus ') == 0;
        // Setiap laporan dibungkus .kartu-kelola agar kartu dan panel aksi
        // menjadi satu kesatuan.
        isi += '<div class="kartu-kelola" id="kelola-' + b.id + '">' + buatKartu(b);
        if (dititipCS) {
            isi += '<p class="catatan-status">Status pengembalian dikelola oleh CS tempat barang dititipkan.</p>';
        } else {
            isi +=
                '<div class="pengaturan-status"><label for="status-' +
                b.id +
                '">Ubah status laporan</label>' +
                pilihanStatus(b, 'status-') +
                '<button type="button" class="tombol tombol-kuning tombol-kecil" onclick="simpanStatus(' +
                b.id +
                ')">Simpan status</button></div>';
        }
        isi +=
            '<div class="aksi-kelola">' +
            '<a href="edit_laporan.xhtml?id=' +
            b.id +
            '" class="tombol tombol-outline tombol-kecil">Edit</a>' +
            '<button type="button" class="tombol tombol-bahaya tombol-kecil" onclick="hapusLaporan(' +
            b.id +
            ')">Hapus</button>' +
            '</div></div>';
    }
    ambil('barang-saya').innerHTML = isi;
    teks('total-saya', daftar.length);
    teks('jumlah-hilang', hilang);
    teks('jumlah-ditemukan', ditemukan);
    ambil('kosong-saya').style.display = daftar.length ? 'none' : 'block';
}

// simpanStatus: menyimpan perubahan status laporan milik pengguna.
// Status selalu ditulis ke MySQL melalui laporan.php?aksi=status, lalu
// cache laporan disegarkan dari server agar UI menampilkan data terbaru.
function simpanStatus(id) {
    var baru = ambil('status-' + id).value;
    var laporan = cariBarang(id);
    // Pengaman: laporan harus ada dan benar-benar milik pengguna aktif.
    if (!laporan || laporan.pelaporEmail != dataAkun().email) return;
    if (laporan.status == baru) {
        pesan('Status laporan belum berubah.');
        return;
    }
    if (!confirm("Ubah status laporan menjadi '" + namaStatus(baru) + "'?")) return;

    var dataKirim = new FormData();
    dataKirim.append('id', id);
    dataKirim.append('status', baru);
    kirimData('laporan.php?aksi=status', dataKirim)
        .then(function (hasil) {
            if (!hasil.ok || hasil.data.status !== 'success') {
                pesan(hasil.data.message || 'Gagal memperbarui status laporan.');
                return null;
            }
            // Muat ulang daftar dari database agar status dan cache sinkron.
            return muatLaporanServer().then(function () {
                perbaruiLaporanSaya();
                pesan('Status laporan berhasil diperbarui.');
            });
        })
        .catch(function () {
            pesan('Gagal menghubungi server.');
        });
}

// hapusLaporan: menghapus laporan di MySQL setelah konfirmasi pengguna.
function hapusLaporan(id) {
    if (!confirm('Yakin ingin menghapus laporan ini?')) return;

    var dataKirim = new FormData();
    dataKirim.append('id', id);
    kirimData('laporan.php?aksi=delete', dataKirim)
        .then(function (hasil) {
            if (!hasil.ok || hasil.data.status !== 'success') {
                pesan(hasil.data.message || 'Gagal menghapus laporan.');
                return null;
            }
            // Segarkan cache dari server agar kartu yang dihapus hilang.
            return muatLaporanServer().then(function () {
                perbaruiLaporanSaya();
                pesan('Laporan berhasil dihapus.');
            });
        })
        .catch(function () {
            pesan('Gagal menghubungi server.');
        });
}

// tanggalBenar: memeriksa apakah tanggal DD-MM-YYYY benar-benar ada.
// Kenapa tidak cukup cek angkanya?
// new Date(2026, 1, 31) tidak error. JavaScript diam-diam menggesernya
// menjadi 3 Maret 2026. Itu sebabnya hasil Date dibandingkan lagi dengan
// tahun, bulan, dan hari yang diminta. Kalau berbeda, tanggal ditolak.
// Contoh ditolak: 31-02-2026, 00-01-2026, 32-12-2026.
function tanggalBenar(input) {
    var bagian = input.split('-');
    if (bagian.length != 3) return false;
    var hari = Number(bagian[0]);
    var bulan = Number(bagian[1]);
    var tahun = Number(bagian[2]);
    var tanggal = new Date(tahun, bulan - 1, hari);
    return tanggal.getFullYear() == tahun && tanggal.getMonth() == bulan - 1 && tanggal.getDate() == hari;
}

// Kalender sederhana dibuat dengan JavaScript agar cocok untuk XHTML 1.0 Strict.
// pasangKalender: membuat kalender pop-up murni JavaScript.
// Pendekatan ini dipilih agar markup tetap valid untuk XHTML 1.0 Strict
// (tanpa input type=date) dan tampil konsisten di semua browser.
function pasangKalender() {
    if (!ambil('tanggal') || !ambil('kotak-kalender')) return;

    // Kalender mulai dari bulan/tahun berjalan; nama bulan dipakai untuk
    // judul dan tombol tanggal memakai angka dua digit.
    var bulanSaatIni = new Date().getMonth();
    var tahunSaatIni = new Date().getFullYear();
    var namaBulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    var kalender = ambil('kotak-kalender');
    var input = ambil('tanggal');

    // duaAngka: menambahkan nol di depan angka < 10 (mis. 5 -> 05).
    function duaAngka(angka) {
        return angka < 10 ? '0' + angka : String(angka);
    }

    // gambarKalender: menyusun ulang grid 7 kolom setiap kali bulan berubah.
    function gambarKalender() {
        teks('nama-bulan', namaBulan[bulanSaatIni] + ' ' + tahunSaatIni);
        var urutanHari = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        var isi = '';
        for (var i = 0; i < urutanHari.length; i++) {
            isi += '<span class="nama-hari">' + urutanHari[i] + '</span>';
        }

        // Hitung hari pertama bulan (0=Minggu), jumlah hari bulan ini, dan
        // tanggal hari ini untuk penanda visual.
        var hariPertama = new Date(tahunSaatIni, bulanSaatIni, 1).getDay();
        var kolomAwal = hariPertama;
        var jumlahHari = new Date(tahunSaatIni, bulanSaatIni + 1, 0).getDate();
        var sekarangTgl = new Date();
        var hariIni = sekarangTgl.getDate();
        var bulanIni = sekarangTgl.getMonth();
        var tahunIni = sekarangTgl.getFullYear();

        for (var kosong = 0; kosong < kolomAwal; kosong++) {
            isi += '<span class="tanggal-kosong"></span>';
        }
        // Sel kosong sebelum tanggal 1 menjaga posisi hari sesuai nama hari,
        // lalu setiap tanggal dibuat sebagai <button> agar bisa dipilih.
        for (var hari = 1; hari <= jumlahHari; hari++) {
            var adalahHariIni = hari === hariIni && bulanSaatIni === bulanIni && tahunSaatIni === tahunIni;
            isi += '<button type="button" class="pilih-hari' + (adalahHariIni ? ' hari-ini' : '') + '" value="' + hari + '">' + hari + '</button>';
        }
        ambil('hari-kalender').innerHTML = isi;

        var tombolHari = kalender.querySelectorAll('.pilih-hari');
        // Pasang handler klik pada setiap tombol tanggal: isi input dengan
        // format DD-MM-YYYY dan tutup kalender.
        for (var j = 0; j < tombolHari.length; j++) {
            tombolHari[j].onclick = function () {
                var hariDipilih = Number(this.value);
                input.value = duaAngka(hariDipilih) + '-' + duaAngka(bulanSaatIni + 1) + '-' + tahunSaatIni;
                kalender.style.display = 'none';
            };
        }
    }

    // bukaKalender: bila input sudah berisi tanggal valid, buka kalender
    // pada bulan tanggal tersebut; jika belum, gunakan bulan berjalan.
    function bukaKalender() {
        // Bila tanggal sudah dipilih, buka pada bulan tanggal tersebut.
        if (tanggalBenar(input.value)) {
            var bagian = input.value.split('-');
            bulanSaatIni = Number(bagian[1]) - 1;
            tahunSaatIni = Number(bagian[2]);
        }
        gambarKalender();
        kalender.style.display = 'block';
    }

    // Input tanggal membuka kalender saat diklik; Enter/Spasi juga membuka
    // agar bisa dioperasikan lewat keyboard.
    input.onclick = bukaKalender;
    input.onkeydown = function (event) {
        if (event.key == 'Enter' || event.key == ' ') {
            event.preventDefault();
            bukaKalender();
        }
    };
    // Tombol bulan sebelumnya: kurangi indeks bulan, pindah tahun bila
    // melewati Januari (0), lalu gambar ulang.
    ambil('bulan-sebelum').onclick = function () {
        bulanSaatIni--;
        if (bulanSaatIni < 0) {
            bulanSaatIni = 11;
            tahunSaatIni--;
        }
        gambarKalender();
    };
    // Tombol bulan berikutnya: tambah indeks bulan, pindah tahun bila
    // melewati Desember (11), lalu gambar ulang.
    ambil('bulan-berikut').onclick = function () {
        bulanSaatIni++;
        if (bulanSaatIni > 11) {
            bulanSaatIni = 0;
            tahunSaatIni++;
        }
        gambarKalender();
    };
    // Klik di luar area tanggal menutup kalender agar pop-up tidak
    // tertinggal terbuka saat pengguna berinteraksi dengan form lain.
    document.addEventListener('click', function (event) {
        var areaTanggal = document.querySelector('.tanggal-pilih');
        if (areaTanggal && !areaTanggal.contains(event.target)) {
            kalender.style.display = 'none';
        }
    });
}

// Pasang kalender saat halaman dimuat (fungsi keluar aman bila elemen
// kalender tidak ada di halaman ini).
pasangKalender();

// aturFormLaporan: logika bersama untuk form buat dan edit laporan.
// Menangani tampilan field kondisional, pengisian data edit, validasi,
// dan pengiriman ke laporan.php (tabel laporan di MySQL).
function aturFormLaporan(idForm) {
    var form = ambil(idForm);
    // Ambil elemen form; jika form tidak ada di halaman, hentikan agar
    // tidak terjadi error saat halaman lain memuat skrip yang sama.
    if (!form) return;
    // Dua radio jenis laporan: index 0 = hilang, index 1 = ditemukan.
    var tombolJenis = form.querySelectorAll('input[name="jenis"]');
    // Saat mode edit, id laporan diambil dari query string ?id=.
    var editId = new URLSearchParams(window.location.search).get('id');
    var dataEdit = null;

    // aturPilihan: menyesuaikan tampilan form berdasarkan jenis yang dipilih.
    // Barang temuan menampilkan pilihan lokasi penyimpanan; label lokasi juga
    // berubah antara "lokasi hilang" dan "lokasi ditemukan".
    function aturPilihan() {
        var ditemukan = tombolJenis[1].checked;
        ambil('wadah-penyimpanan').style.display = ditemukan ? 'block' : 'none';
        var labelLokasi = ambil('label-lokasi');
        if (labelLokasi) {
            labelLokasi.innerHTML = (ditemukan ? 'Lokasi ditemukan' : 'Lokasi hilang') + ' <em>*</em>';
        }
        aturLokasiLainnya();
    }

    // aturLokasiLainnya: menampilkan input detail lokasi hanya ketika
    // pengguna memilih opsi "Lainnya" pada dropdown lokasi.
    function aturLokasiLainnya() {
        ambil('wadah-detail-lokasi').style.display = ambil('lokasi').value == 'Lainnya' ? 'block' : 'none';
    }

    // Pasang handler pada radio dan dropdown lokasi. oninput dipakai juga
    // agar perubahan programatik/ketikan tetap memicu pengecekan.
    tombolJenis[0].onchange = aturPilihan;
    tombolJenis[1].onchange = aturPilihan;
    ambil('lokasi').onchange = aturLokasiLainnya;
    ambil('lokasi').oninput = aturLokasiLainnya;

    // Mode edit: pastikan laporan ada dan benar milik pengguna. Jika bukan,
    // kembalikan ke halaman Laporan Saya (mencegah edit laporan orang lain).
    if (idForm == 'form-edit') {
        dataEdit = cariBarang(editId);
        if (dataEdit && dataEdit.pelaporEmail != dataAkun().email) {
            window.location.href = 'laporan_saya.xhtml';
            return;
        }
        // Isi form dengan data laporan lama. Penyimpanan "-" (khusus barang
        // hilang) diubah menjadi string kosong agar dropdown tampil normal.
        if (dataEdit) {
            ambil('nama-barang').value = dataEdit.nama;
            ambil('kategori').value = dataEdit.kategori;
            ambil('tanggal').value = dataEdit.tanggal;
            ambil('lokasi').value = dataEdit.lokasi;
            ambil('detail-lokasi').value = dataEdit.detail_lokasi || '';
            ambil('deskripsi').value = dataEdit.deskripsi;
            ambil('telepon').value = dataEdit.telepon || '';
            ambil('penyimpanan').value = dataEdit.penyimpanan == '-' ? '' : dataEdit.penyimpanan;
            if (dataEdit.jenis == 'ditemukan') tombolJenis[1].checked = true;
        }
    }
    aturPilihan();

    // Admin CS: isi otomatis nomor WhatsApp dari profil dan ubah teks
    // bantuan agar menjelaskan bahwa nomor tampil di halaman detail.
    if (adalahAdmin()) {
        var akunCs = dataAkun();
        if (idForm == 'form-laporan') ambil('telepon').value = akunCs.telepon || '';
        teks('bantuan-telepon', 'Masukkan nomor WhatsApp layanan CS. Nomor akan ditampilkan di halaman detail laporan.');
    }

    // Handler submit: validasi seluruh isian, lalu simpan ke database
    // melalui aksi create/update pada laporan.php.
    form.onsubmit = function (event) {
        event.preventDefault();
        // Baca semua nilai form sekali di awal agar validasi dan pembentukan
        // objek memakai data yang sama.
        var nama = ambil('nama-barang').value.trim();
        var jenis = tombolJenis[1].checked ? 'ditemukan' : 'hilang';
        var kategori = ambil('kategori').value;
        var tanggal = ambil('tanggal').value.trim();
        var lokasi = ambil('lokasi').value;
        var deskripsi = ambil('deskripsi').value.trim();
        // Barang hilang tidak memiliki lokasi penyimpanan, jadi nilainya "-".
        var penyimpanan = jenis == 'ditemukan' ? ambil('penyimpanan').value : '-';
        var foto = ambil('foto').files[0];
        // Validasi wajib: nama, kategori, tanggal valid, lokasi, deskripsi,
        // dan lokasi penyimpanan untuk barang temuan.
        // Perhatikan bagian terakhir: syarat penyimpanan hanya dipaksa
        // kalau jenisnya "ditemukan". Barang hilang tidak punya tempat
        // titipan, jadi kolom penyimpanan sengaja diisi "-" nanti.
        if (!nama || !kategori || !tanggalBenar(tanggal) || !lokasi || !deskripsi || (jenis == 'ditemukan' && !penyimpanan)) {
            pesan('Lengkapi formulir dan pilih tanggal kejadian dari kalender.');
            return;
        }
        // Jika lokasi "Lainnya" dipilih, detail lokasi wajib diisi.
        if (lokasi == 'Lainnya' && !ambil('detail-lokasi').value.trim()) {
            pesan('Tuliskan keterangan lokasi lainnya.');
            return;
        }
        // Foto opsional, tetapi bila ada harus JPG/PNG/WEBP agar aman dan
        // konsisten saat ditampilkan.
        if (foto && !/^image\/(jpeg|png|webp)$/.test(foto.type)) {
            pesan('Gunakan foto JPG, PNG, atau WEBP.');
            return;
        }
        // Batas ukuran 1 MB mencegah unggahan besar memperlambat server.
        if (foto && foto.size > 1000000) {
            pesan('Ukuran foto maksimal 1 MB.');
            return;
        }

        // Kirim seluruh form sebagai FormData (termasuk foto) ke MySQL.
        // FormData(form) otomatis mengambil semua field bernama; id edit
        // ditambahkan manual karena tidak ada sebagai input di form.
        var dataKirim = new FormData(form);
        if (dataEdit) dataKirim.append('id', dataEdit.id);
        // Aksi create/update ditentukan oleh ada tidaknya dataEdit.
        kirimData('laporan.php?aksi=' + (dataEdit ? 'update' : 'create'), dataKirim)
            // Jika gagal, tampilkan pesan server; jika sukses, kembali ke halaman
            // Laporan Saya agar daftar ter-render ulang dari data server.
            .then(function (hasil) {
                if (!hasil.ok || hasil.data.status !== 'success') {
                    pesan(hasil.data.message || 'Gagal menyimpan laporan.');
                    return;
                }
                window.location.href = 'laporan_saya.xhtml';
            })
            .catch(function () {
                pesan('Gagal menghubungi server.');
            });
    };
}

// Profil: user melihat identitas; admin juga melihat kampus dan nomor layanan.
// perbaruiProfil: mengisi halaman profil dengan data akun aktif.
// Pengguna biasa melihat identitas dasar; Admin CS melihat kampus,
// nomor layanan, dan form pengaturan nomor.
function perbaruiProfil() {
    var akun = dataAkun();
    teks('nama-profil', akun.nama);
    teks('email-profil', akun.email);
    teks('info-nama', akun.nama);
    teks('info-email', akun.email);
    teks('info-teams', akun.teams || '-');
    ambil('info-teams').className = akun.teams ? '' : 'nilai-kosong';
    // Avatar menampilkan foto bila tersedia; jika tidak, huruf pertama
    // nama dijadikan inisial.
    var avatarEl = ambil('avatar-profil');
    if (avatarEl) {
        if (akun.foto) {
            avatarEl.innerHTML = '<img src="' + bersihkan(akun.foto) + '" alt="Foto profil" />';
        } else {
            avatarEl.textContent = akun.nama.charAt(0).toUpperCase();
        }
    }
    // Tombol hapus foto hanya muncul bila pengguna memiliki foto.
    var tombolHapusFoto = ambil('tombol-hapus-foto');
    if (tombolHapusFoto) {
        tombolHapusFoto.style.display = akun.foto ? 'inline-flex' : 'none';
    }
    // Bagian khusus admin: tampilkan badge peran, identitas kampus,
    // nomor WA, dan form pengaturan nomor layanan.
    if (adalahAdmin()) {
        ambil('label-peran-profil').style.display = 'inline-block';
        ambil('identitas-admin').style.display = 'grid';
        ambil('identitas-wa').style.display = 'grid';
        ambil('form-nomor-cs').style.display = 'block';
        teks('info-kampus-cs', namaKampus(akun.kampus_cs));
        teks('info-telepon', akun.telepon || 'Belum diisi');
        ambil('info-telepon').className = akun.telepon ? '' : 'nilai-kosong';
    }
}

// tampilkanForm: menyembunyikan data profil dan menampilkan salah satu
// form (edit profil atau ganti password).
function tampilkanForm(id) {
    ambil('data-profil').style.display = 'none';
    ambil('profil-tombol').style.display = 'none';
    ambil('form-profil').style.display = id == 'form-profil' ? 'block' : 'none';
    ambil('form-password').style.display = id == 'form-password' ? 'block' : 'none';
}

// tutupFormProfil: mengembalikan tampilan ke mode baca (data + tombol).
function tutupFormProfil() {
    ambil('data-profil').style.display = 'grid';
    ambil('profil-tombol').style.display = 'flex';
    ambil('form-profil').style.display = 'none';
    ambil('form-password').style.display = 'none';
}

// Blok halaman profil: semua handler hanya dipasang bila #form-profil
// ada, sehingga skrip aman dipakai di halaman lain.
if (ambil('form-profil')) {
    if (ambil('tombol-ubah-foto') && ambil('input-foto-profil')) {
        // Tombol "Ubah foto" memicu input file tersembunyi agar tampilan tetap
        // rapi tanpa memperlihatkan kontrol file bawaan.
        ambil('tombol-ubah-foto').onclick = function () {
            ambil('input-foto-profil').click();
        };
        // Saat file dipilih: validasi tipe dan ukuran, kosongkan input agar
        // file yang sama bisa dipilih lagi, lalu unggah ke server.
        ambil('input-foto-profil').onchange = function () {
            var file = this.files && this.files[0];
            this.value = '';
            if (!file) return;
            // Hanya JPG/PNG/WEBP yang diterima; ukuran maksimal 2 MB.
            if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
                pesan('Gunakan foto JPG, PNG, atau WEBP.');
                return;
            }
            if (file.size > 2 * 1024 * 1024) {
                pesan('Ukuran foto maksimal 2 MB.');
                return;
            }
            // Unggah file ke ubah_foto_profil.php. Server menyimpan file dan
            // menulis path-nya ke kolom users.foto di database.
            var dataFoto = new FormData();
            dataFoto.append('foto', file);
            kirimData('ubah_foto_profil.php', dataFoto)
                .then(function (hasil) {
                    if (!hasil.ok || hasil.data.status !== 'success') {
                        pesan((hasil.data && hasil.data.message) || 'Gagal memperbarui foto profil.');
                        return;
                    }
                    // Foto terbaru dari server disalin ke sesi untuk render cepat.
                    var akun = dataAkun();
                    akun.foto = hasil.data.foto || '';
                    simpanSesi('atlofAkun', akun);
                    perbaruiProfil();
                    pesan('Foto profil berhasil diperbarui.');
                })
                .catch(function () {
                    pesan('Gagal menghubungi server.');
                });
        };
    }
    // Hapus foto: konfirmasi dulu, lalu kirim aksi hapus ke server agar
    // kolom users.foto di database ikut dikosongkan.
    if (ambil('tombol-hapus-foto')) {
        ambil('tombol-hapus-foto').onclick = function () {
            if (!confirm('Hapus foto profil ini?')) return;
            // Hapus foto di database (kolom users.foto direset oleh server).
            var dataHapus = new FormData();
            dataHapus.append('action', 'hapus');
            kirimData('ubah_foto_profil.php', dataHapus)
                .then(function (hasil) {
                    if (!hasil.ok || hasil.data.status !== 'success') {
                        pesan((hasil.data && hasil.data.message) || 'Gagal menghapus foto profil.');
                        return;
                    }
                    var akun = dataAkun();
                    akun.foto = '';
                    simpanSesi('atlofAkun', akun);
                    perbaruiProfil();
                    pesan('Foto profil berhasil dihapus.');
                })
                .catch(function () {
                    pesan('Gagal menghubungi server.');
                });
        };
    }
    // Tombol edit profil: isi form dengan data saat ini, termasuk nomor CS
    // untuk admin, lalu tampilkan form edit.
    ambil('tombol-edit-profil').onclick = function () {
        var akun = dataAkun();
        ambil('nama').value = akun.nama;
        ambil('email').value = akun.email;
        ambil('teams').value = akun.teams || '';
        if (adalahAdmin()) {
            ambil('form-nomor-cs').style.display = 'block';
            ambil('nomor-cs').value = akun.telepon || '';
        }
        tampilkanForm('form-profil');
    };
    // Tombol ganti password membuka form password.
    ambil('tombol-ganti-password').onclick = function () {
        tampilkanForm('form-password');
    };
    ambil('tombol-logout').onclick = keluar;
    // Semua tombol Batal memakai handler yang sama untuk menutup form.
    var batal = document.querySelectorAll('.batal-profil');
    for (var i = 0; i < batal.length; i++) batal[i].onclick = tutupFormProfil;
    // Submit edit profil: validasi nama/Teams/nomor, lalu simpan ke tabel
    // users dan salin hasil terbaru ke sesi untuk render.
    ambil('form-profil').onsubmit = function (event) {
        event.preventDefault();
        // Nama wajib; Teams wajib untuk pengguna biasa, sedangkan admin
        // memakai nomor WhatsApp layanan.
        var nama = ambil('nama').value.trim();
        var teams = ambil('teams').value.trim().toLowerCase();
        var telepon = adalahAdmin() ? ambil('nomor-cs').value.trim() : '';
        // Pengguna biasa wajib mengisi nama dan Teams.
        if (!nama || (!adalahAdmin() && !teams)) {
            pesan('Lengkapi nama dan kontak Teams.');
            return;
        }
        // Format Teams harus email mahasiswa UAJY.
        if (teams && !cekTeams(teams)) {
            pesan('Format email belum sesuai. Pastikan menggunakan email mahasiswa UAJY.');
            return;
        }
        // Nomor WhatsApp admin divalidasi: opsional, tetapi bila diisi harus
        // 8-20 karakter angka/spasi/tanda hubung dengan awalan + opsional.
        if (adalahAdmin() && telepon && !/^\+?[\d\s-]{8,20}$/.test(telepon)) {
            pesan('Masukkan nomor WhatsApp layanan yang valid.');
            return;
        }

        // Simpan nama, Teams, dan nomor layanan ke tabel users. Respons
        // berisi data terbaru yang kemudian disalin ke sesi untuk render.
        var dataKirim = new FormData();
        dataKirim.append('nama', nama);
        dataKirim.append('teams', teams);
        dataKirim.append('telepon', telepon);
        kirimData('simpan_profil.php', dataKirim)
            .then(function (hasil) {
                if (!hasil.ok || hasil.data.status !== 'success') {
                    pesan(hasil.data.message || 'Gagal memperbarui profil.');
                    return;
                }
                var akun = dataAkun();
                akun.nama = hasil.data.user.nama;
                akun.teams = hasil.data.user.teams || '';
                akun.telepon = hasil.data.user.telepon || '';
                simpanSesi('atlofAkun', akun);
                perbaruiProfil();
                tutupFormProfil();
                pesan('Profil berhasil diperbarui.');
            })
            .catch(function () {
                pesan('Gagal menghubungi server.');
            });
    };
    // Submit ganti password: validasi panjang dan konfirmasi, lalu minta
    // server memverifikasi password lama dan menyimpan hash password baru.
    ambil('form-password').onsubmit = function (event) {
        event.preventDefault();
        // Ambil ketiga nilai password dari form.
        var passwordLama = ambil('password-lama').value;
        var passwordBaru = ambil('password-baru').value;
        var konfirmasi = ambil('konfirmasi-password').value;

        // Password baru minimal 8 karakter dan harus sama dengan konfirmasi.
        if (passwordBaru.length < 8) {
            pesan('Password baru minimal 8 karakter.');
            return;
        }
        if (passwordBaru != konfirmasi) {
            pesan('Konfirmasi password baru tidak sama.');
            return;
        }

        // Kirim password lama/baru/konfirmasi. Server memverifikasi password
        // lama terhadap hash di tabel users dan menyimpan hash password baru.
        var dataKirim = new FormData();
        dataKirim.append('password_lama', passwordLama);
        dataKirim.append('password_baru', passwordBaru);
        dataKirim.append('konfirmasi', konfirmasi);

        fetch('ubah_password.php', {
            method: 'POST',
            body: dataKirim,
            headers: { 'X-Requested-With': 'XMLHttpRequest' },
        })
            .then(function (res) {
                return res.json().then(function (data) {
                    return { ok: res.ok, data: data };
                });
            })
            .then(function (hasil) {
                if (!hasil.ok || hasil.data.status !== 'success') {
                    pesan(hasil.data.message || 'Gagal mengubah password.');
                    return;
                }
                // Password sudah tersimpan di database; bersihkan form.
                ambil('form-password').reset();
                tutupFormProfil();
                pesan('Password berhasil diubah.');
            })
            .catch(function () {
                // Tanpa server, password tidak dapat diverifikasi/diubah.
                pesan('Gagal menghubungi server.');
            });
    };
}

// ========================================================
// DASHBOARD ADMIN CS
// Hanya menampilkan barang temuan yang dititipkan di kampus admin
// yang sedang login; admin kampus lain tidak melihat data ini.
// ========================================================
// Dashboard Admin CS hanya menampilkan barang yang dititipkan di kampusnya.
// statusCS: menentukan status yang benar-benar dipakai dashboard CS.
// Urutan prioritasnya:
//   1. status_cs dari server (paling akurat, hasil hitungan serah terima).
//   2. Kalau kosong, lihat status laporan.
//   3. Kalau laporan sudah dikembalikan, anggap "dikembalikan".
//   4. Selain itu, anggap "menunggu".
// Fallback ini dibutuhkan untuk laporan lama yang belum punya catatan
// serah terima, supaya kartunya tidak hilang dari dashboard.
function statusCS(b) {
    if (b.status_cs) return b.status_cs;
    if (b.status == 'sudah_dikembalikan') return 'dikembalikan';
    return 'menunggu';
}

// namaStatusCS: label status dari sudut pandang Admin CS.
function namaStatusCS(status) {
    if (status == 'diterima') return 'Diterima CS';
    if (status == 'dikembalikan') return 'Sudah dikembalikan';
    return 'Menunggu diterima';
}

// daftarBarangCS: menyaring laporan yang jenisnya "ditemukan" dan
// lokasi penyimpanannya tepat "CS <kampus admin>".
function daftarBarangCS() {
    var daftar = semuaLaporan();
    var hasil = [];
    if (!adalahAdmin()) return hasil;
    // Lokasi penyimpanan dibentuk dari kampus akun agar pencocokan
    // konsisten dengan nilai yang disimpan pada laporan.
    var lokasi = 'CS ' + dataAkun().kampus_cs;
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].jenis == 'ditemukan' && daftar[i].penyimpanan == lokasi) hasil.push(daftar[i]);
    }
    return hasil;
}

// State pagination dashboard: halaman aktif dan jumlah item per halaman.
var halamanAdmin = 1;
// jumlahPerHalamanAdmin: empat kartu per halaman dashboard agar daftar
// tidak terlalu panjang dan tetap cepat dirender.
var jumlahPerHalamanAdmin = 4;

// tampilkanDashboardCS: menghitung ringkasan, menerapkan pencarian
// (nama/id) dan filter status, mengurutkan, lalu merender satu halaman.
function tampilkanDashboardCS() {
    if (!ambil('daftar-admin') || !adalahAdmin()) return;
    var daftar = daftarBarangCS();
    // Ambil kata kunci (huruf kecil) dan filter status dari kontrol.
    var cari = ambil('cari-admin').value.toLowerCase().trim();
    var filter = ambil('filter-status-admin').value;
    var hasil = [];
    var menunggu = 0;
    var diterima = 0;
    var selesai = 0;

    // Loop menghitung jumlah per status sekaligus menyaring data.
    // Pencarian mencocokkan nama barang atau id laporan.
    for (var i = 0; i < daftar.length; i++) {
        var b = daftar[i];
        var kondisi = statusCS(b);
        if (kondisi == 'menunggu') menunggu++;
        if (kondisi == 'diterima') diterima++;
        if (kondisi == 'dikembalikan') selesai++;
        var cocokNama = b.nama.toLowerCase().indexOf(cari) != -1;
        var cocokId = String(b.id).indexOf(cari) != -1;
        var cocokStatus = filter == 'semua' || kondisi == filter;
        if ((cocokNama || cocokId) && cocokStatus) hasil.push(b);
    }

    // Tampilkan laporan paling baru di atas.
    // Laporan terbaru (id terbesar) ditampilkan lebih dulu.
    hasil.sort(function (a, b) {
        return Number(b.id) - Number(a.id);
    });

    // Perbarui subjudul kampus, empat angka ringkasan, nomor WA admin,
    // dan jumlah hasil yang sedang ditampilkan.
    teks('subjudul-admin', 'Kelola barang titipan di ' + namaKampus(dataAkun().kampus_cs) + '.');
    teks('admin-total', daftar.length);
    teks('admin-menunggu', menunggu);
    teks('admin-diterima', diterima);
    teks('admin-selesai', selesai);
    teks('nomor-wa-admin', dataAkun().telepon || 'Belum diatur');
    teks('jumlah-hasil-admin', hasil.length + ' dari ' + daftar.length + ' barang');

    // Hitung total halaman; jika halaman aktif melebihi total (mis. setelah
    // filter), turunkan ke halaman terakhir yang valid.
    var totalHalaman = Math.max(1, Math.ceil(hasil.length / jumlahPerHalamanAdmin));
    if (halamanAdmin > totalHalaman) halamanAdmin = totalHalaman;
    var awal = (halamanAdmin - 1) * jumlahPerHalamanAdmin;
    var akhir = Math.min(awal + jumlahPerHalamanAdmin, hasil.length);
    var isi = '';

    // Render hanya item pada rentang halaman aktif.
    for (var j = awal; j < akhir; j++) {
        var barangCS = hasil[j];
        var status = statusCS(barangCS);
        var namaTombol = status == 'dikembalikan' ? 'Lihat serah terima' : 'Kelola serah terima';
        // Setiap baris berisi foto, nama (tautan ke detail), lokasi, badge
        // status, dan tombol menuju halaman serah terima.
        isi +=
            '<div class="baris-admin">' +
            '<div class="info-admin"><img src="' +
            bersihkan(barangCS.gambar) +
            '" alt="Foto kategori barang" />' +
            '<div><h3><a href="detail.xhtml?id=' +
            Number(barangCS.id) +
            '">' +
            bersihkan(barangCS.nama) +
            '</a></h3>' +
            '<p>' +
            bersihkan(namaKampus(barangCS.lokasi)) +
            '</p>' +
            '<span class="lencana ' +
            kelasStatus(status) +
            '">' +
            namaStatusCS(status) +
            '</span></div></div>' +
            '<div class="kontrol-admin"><a class="tombol tombol-outline tombol-kecil" href="serah_terima.xhtml?id=' +
            Number(barangCS.id) +
            '">' +
            namaTombol +
            '</a></div></div>';
    }

    // Masukkan HTML ke wadah, atur keadaan kosong, tampilkan/sembunyikan
    // pagination, dan aktif/nonaktifkan tombol prev/next.
    ambil('daftar-admin').innerHTML = isi;
    ambil('kosong-admin').style.display = hasil.length ? 'none' : 'block';
    ambil('halaman-dashboard').style.display = hasil.length ? 'flex' : 'none';
    teks('info-halaman-admin', 'Halaman ' + halamanAdmin + ' dari ' + totalHalaman);
    ambil('admin-sebelumnya').disabled = halamanAdmin == 1;
    ambil('admin-berikutnya').disabled = halamanAdmin == totalHalaman;
}

// siapkanDashboardCS: memasang event pencarian, filter, dan pagination,
// lalu render pertama. Hanya berjalan di halaman dashboard admin.
function siapkanDashboardCS() {
    if (!ambil('daftar-admin') || !adalahAdmin()) return;
    ambil('cari-admin').oninput = function () {
        halamanAdmin = 1;
        tampilkanDashboardCS();
    };
    ambil('filter-status-admin').onchange = function () {
        halamanAdmin = 1;
        tampilkanDashboardCS();
    };
    ambil('admin-sebelumnya').onclick = function () {
        if (halamanAdmin > 1) halamanAdmin--;
        tampilkanDashboardCS();
    };
    ambil('admin-berikutnya').onclick = function () {
        halamanAdmin++;
        tampilkanDashboardCS();
    };
    tampilkanDashboardCS();
}

// ========================================================
// SERAH TERIMA BARANG (ADMIN CS)
// Catatan penerimaan/pengembalian disimpan terpisah dari laporan dan
// dihubungkan lewat id_laporan.
// ========================================================

// Catatan terpisah dari laporan barang, memakai id_laporan sebagai
// penghubung. Data asli berada di tabel serah_terima (MySQL); cacheSerah
// hanyalah salinan sementara untuk mempercepat render.
function semuaCatatan() {
    return cacheSerah || [];
}

// catatanKampusSaya: menyaring catatan milik kampus admin aktif agar
// admin tidak melihat transaksi kampus lain.
function catatanKampusSaya() {
    var daftar = semuaCatatan();
    var hasil = [];
    var kampus = dataAkun().kampus_cs;
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].kampus_cs == kampus) hasil.push(daftar[i]);
    }
    return hasil;
}

// cariCatatan: mencari satu catatan berdasarkan id di kampus sendiri.
function cariCatatan(id) {
    var daftar = catatanKampusSaya();
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].id == id) return daftar[i];
    }
    return null;
}

// adaCatatan: mengecek keberadaan catatan dengan jenis tertentu untuk
// satu laporan; kecualiId dipakai saat mengedit agar catatan itu sendiri
// tidak dianggap duplikat.
function adaCatatan(daftar, idLaporan, jenis, kecualiId) {
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].id_laporan == idLaporan && daftar[i].jenis == jenis && daftar[i].id != kecualiId) {
            return true;
        }
    }
    return false;
}

// namaJenisSerah: label transaksi penerimaan/pengembalian.
function namaJenisSerah(jenis) {
    return jenis == 'pengembalian' ? 'Pengembalian barang' : 'Penerimaan barang';
}

// Satu baris informasi dalam kartu riwayat: label kecil di atas nilai.
// metaSerah: membuat satu baris meta (label + nilai) untuk kartu
// riwayat. Nilai di-escape dan null diubah menjadi string kosong.
function metaSerah(label, nilai, lebarPenuh) {
    return (
        '<div class="serah-meta-item' +
        (lebarPenuh ? ' lebar-penuh' : '') +
        '">' +
        '<span class="serah-meta-label">' +
        label +
        '</span>' +
        '<span class="serah-meta-nilai">' +
        bersihkan(nilai == null ? '' : nilai) +
        '</span>' +
        '</div>'
    );
}

// Status laporan setelah CRUD serah terima dihitung ulang oleh server
// (serah_terima.php), lalu cache dimuat kembali lewat muatLaporanServer().

// State halaman serah: id laporan aktif, id catatan yang sedang diedit,
// halaman riwayat, dan jumlah catatan per halaman.
var idSerahSekarang = 0;
// idCatatanEditSerah menyimpan id catatan yang sedang diedit (0 = mode
// tambah baru).
var idCatatanEditSerah = 0;
// halamanRiwayatCS menyimpan halaman pagination riwayat yang aktif.
var halamanRiwayatCS = 1;
// jumlahRiwayatPerHalaman: delapan catatan per halaman riwayat.
var jumlahRiwayatPerHalaman = 8;

// Ambil barang hanya dari daftar titipan kampus CS yang sedang login.
// barangSerahSaya: memastikan laporan yang dibuka benar-benar barang
// titipan kampus admin aktif (bukan hanya menebak dari id URL).
function barangSerahSaya(idLaporan) {
    var daftar = daftarBarangCS();
    for (var i = 0; i < daftar.length; i++) {
        if (Number(daftar[i].id) === Number(idLaporan)) return daftar[i];
    }
    return null;
}

// riwayatUntukBarang: mengambil semua catatan untuk satu laporan,
// diurutkan dari yang terbaru.
function riwayatUntukBarang(idLaporan) {
    var semua = catatanKampusSaya();
    var hasil = [];
    for (var i = 0; i < semua.length; i++) {
        if (Number(semua[i].id_laporan) === Number(idLaporan)) hasil.push(semua[i]);
    }
    hasil.sort(function (a, b) {
        return Number(b.id) - Number(a.id);
    });
    return hasil;
}

// jenisBerikutnyaSerah: ini seperti "mesin status" untuk Admin CS.
// Alurnya wajib berurutan dan tidak boleh dilompati:
//   belum ada catatan apa pun -> catat penerimaan dulu;
//   sudah diterima CS          -> baru boleh catat pengembalian;
//   dua-duanya sudah ada      -> selesai, form disembunyikan.
// Kenapa urutan penting? Supaya barang tidak bisa "dikembalikan" padahal
// tidak pernah dicatat diterima. Fungsi ini juga dipakai saat validasi
// hapus: pengembalian harus dihapus lebih dulu sebelum penerimaan.
function jenisBerikutnyaSerah(daftar) {
    var adaPenerimaan = false;
    var adaPengembalian = false;
    for (var i = 0; i < daftar.length; i++) {
        if (daftar[i].jenis === 'penerimaan') adaPenerimaan = true;
        if (daftar[i].jenis === 'pengembalian') adaPengembalian = true;
    }
    if (!adaPenerimaan) return 'penerimaan';
    if (!adaPengembalian) return 'pengembalian';
    return 'selesai';
}

// tampilkanHalamanSerah: merender detail barang, status, form, dan
// daftar riwayat penerimaan/pengembalian.
function tampilkanHalamanSerah() {
    if (!ambil('serah-konten') || !adalahAdmin()) return;

    // Jika laporan tidak ditemukan/bukan milik kampus ini, sembunyikan
    // konten dan tampilkan keadaan kosong.
    var barangCS = barangSerahSaya(idSerahSekarang);
    if (!barangCS) {
        ambil('serah-konten').style.display = 'none';
        ambil('serah-tidak-ada').style.display = 'block';
        return;
    }

    // Tampilkan kembali konten dan isi identitas barang serta lokasi.
    ambil('serah-tidak-ada').style.display = 'none';
    ambil('serah-konten').style.display = 'block';
    teks('serah-nama-barang', barangCS.nama);
    teks('serah-id-laporan', '#' + barangCS.id);
    teks('serah-kampus', namaKampus(dataAkun().kampus_cs));
    teks('serah-penyimpanan', namaKampus(barangCS.penyimpanan));

    // Tentukan status tampilan dari langkah berikutnya, lalu terapkan
    // kelas warna pada teks status dan badge.
    var daftar = riwayatUntukBarang(idSerahSekarang);
    var berikutnya = jenisBerikutnyaSerah(daftar);
    var statusTampil =
        berikutnya === 'penerimaan' ? 'Menunggu pencatatan penerimaan' : berikutnya === 'pengembalian' ? 'Diterima CS' : 'Sudah dikembalikan';
    var kelasStatus = berikutnya === 'penerimaan' ? 'menunggu' : berikutnya === 'pengembalian' ? 'diterima' : 'selesai';
    teks('serah-status', statusTampil);
    ambil('serah-status').className = 'serah-status ' + kelasStatus;
    ambil('serah-status-badge').className = 'serah-status-badge ' + kelasStatus;
    ambil('serah-status-badge').textContent =
        berikutnya === 'penerimaan' ? 'Menunggu penerimaan' : berikutnya === 'pengembalian' ? 'Sudah diterima CS' : 'Sudah dikembalikan';
    ambil('kotak-form-serah').style.display = berikutnya === 'selesai' ? 'none' : 'block';

    // Saat penerimaan dan pengembalian sudah lengkap, form disembunyikan.
    // Panel riwayat lalu memakai lebar penuh agar dua kartu tetap lega.
    // Saat penerimaan dan pengembalian sudah lengkap, form disembunyikan
    // dan layout memakai satu kolom agar dua kartu riwayat lebih lega.
    var layoutSerah = document.querySelector('.layout-serah-baru');
    if (layoutSerah) {
        layoutSerah.className = berikutnya === 'selesai' ? 'layout-serah-baru tanpa-form' : 'layout-serah-baru';
    }

    // Siapkan form untuk langkah berikutnya: reset isian, atur judul,
    // label pihak, tombol simpan, dan tampilkan konfirmasi verifikasi hanya
    // untuk pengembalian.
    if (berikutnya !== 'selesai') {
        ambil('form-serah-baru').reset();
        ambil('id-catatan-edit-baru').value = '';
        teks('judul-form-serah-baru', berikutnya === 'penerimaan' ? 'Catat penerimaan barang' : 'Catat pengembalian barang');
        teks(
            'keterangan-form-serah',
            berikutnya === 'penerimaan'
                ? 'Isi data setelah barang benar-benar diterima CS.'
                : 'Catat setelah barang diserahkan kepada pemilik yang sudah diverifikasi.',
        );
        ambil('jenis-serah-tampil').value = namaJenisSerah(berikutnya);
        teks('label-pihak-serah', berikutnya === 'penerimaan' ? 'Nama penyerah' : 'Nama penerima');
        teks('tombol-simpan-serah', 'Simpan ' + (berikutnya === 'penerimaan' ? 'penerimaan' : 'pengembalian'));
        ambil('konfirmasi-kembali').style.display = berikutnya === 'pengembalian' ? 'block' : 'none';
        ambil('batal-edit-serah').style.display = 'none';
        idCatatanEditSerah = 0;
    }

    // Render setiap catatan sebagai kartu: judul jenis, waktu, meta pihak,
    // petugas, keterangan, serta tombol Edit/Hapus.
    var isi = '';
    for (var i = 0; i < daftar.length; i++) {
        var c = daftar[i];
        isi +=
            '<div class="serah-item ' +
            c.jenis +
            '">' +
            '<div class="serah-item-atas">' +
            '<div class="serah-judul">' +
            '<h3>' +
            bersihkan(namaJenisSerah(c.jenis)) +
            '</h3>' +
            '<span class="serah-waktu">Waktu: ' +
            bersihkan(c.waktu) +
            '</span>' +
            '</div>' +
            '</div>' +
            '<div class="serah-meta">' +
            metaSerah(c.jenis === 'penerimaan' ? 'Penyerah' : 'Penerima', c.nama_pihak) +
            metaSerah('Petugas', c.petugas) +
            (c.catatan ? metaSerah('Keterangan', c.catatan, true) : '') +
            '</div>' +
            '<div class="aksi">' +
            '<button type="button" class="tombol tombol-outline tombol-kecil" onclick="mulaiEditSerah(' +
            Number(c.id) +
            ')">Edit</button>' +
            '<button type="button" class="tombol tombol-bahaya tombol-kecil" onclick="hapusCatatanSerah(' +
            Number(c.id) +
            ')">Hapus</button>' +
            '</div></div>';
    }
    ambil('riwayat-barang-serah').innerHTML = isi;
    ambil('kosong-riwayat-barang').style.display = daftar.length ? 'none' : 'block';
}

// mulaiEditSerah: mengisi form dengan catatan yang dipilih.
// Jenis transaksi dan barang tidak boleh diubah, hanya nama pihak dan
// keterangan.
function mulaiEditSerah(idCatatan) {
    if (!adalahAdmin()) return;
    var catatan = cariCatatan(Number(idCatatan));
    if (!catatan || Number(catatan.id_laporan) !== idSerahSekarang) return;

    // Validasi: hanya admin, catatan harus ada, dan harus milik laporan
    // yang sedang dibuka.
    idCatatanEditSerah = Number(catatan.id);
    // Tampilkan form, isi nilai lama, ubah judul/tombol menjadi mode edit,
    // sembunyikan konfirmasi pengembalian, dan tampilkan tombol Batal.
    ambil('kotak-form-serah').style.display = 'block';
    ambil('id-catatan-edit-baru').value = String(catatan.id);
    ambil('jenis-serah-tampil').value = namaJenisSerah(catatan.jenis);
    ambil('nama-pihak-serah').value = catatan.nama_pihak;
    ambil('keterangan-serah-baru').value = catatan.catatan || '';
    teks('judul-form-serah-baru', 'Edit catatan ' + (catatan.jenis === 'penerimaan' ? 'penerimaan' : 'pengembalian'));
    teks('label-pihak-serah', catatan.jenis === 'penerimaan' ? 'Nama penyerah' : 'Nama penerima');
    teks('keterangan-form-serah', 'Perbaiki nama pihak atau keterangan. Jenis transaksi dan barang tidak bisa diubah.');
    teks('tombol-simpan-serah', 'Simpan perubahan');
    ambil('konfirmasi-kembali').style.display = 'none';
    ambil('batal-edit-serah').style.display = 'inline-block';
    ambil('kotak-form-serah').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// batalEditSerah: membatalkan mode edit dan mengembalikan form ke
// langkah normal.
function batalEditSerah() {
    idCatatanEditSerah = 0;
    tampilkanHalamanSerah();
}

// hapusCatatanSerah: menghapus catatan setelah konfirmasi, dengan
// aturan penerimaan tidak boleh dihapus bila pengembalian masih ada.
function hapusCatatanSerah(idCatatan) {
    if (!adalahAdmin()) return;
    // Pengaman admin dan kepemilikan catatan terhadap laporan aktif.
    var c = cariCatatan(Number(idCatatan));
    if (!c || Number(c.id_laporan) !== idSerahSekarang) return;
    var daftar = semuaCatatan();
    // Integritas data: penerimaan adalah prasyarat pengembalian, jadi
    // pengembalian harus dihapus lebih dulu.
    if (c.jenis === 'penerimaan' && adaCatatan(daftar, idSerahSekarang, 'pengembalian', null)) {
        pesan('Hapus catatan pengembalian terlebih dahulu sebelum menghapus penerimaan.');
        return;
    }
    if (!confirm('Hapus catatan ' + namaJenisSerah(c.jenis).toLowerCase() + ' ini?')) return;

    // Hapus catatan di tabel serah_terima, lalu muat ulang laporan dan
    // serah terima agar status yang dihitung server ikut terbarui.
    var dataKirim = new FormData();
    dataKirim.append('id', idCatatan);
    kirimData('serah_terima.php?aksi=delete', dataKirim)
        .then(function (hasil) {
            if (!hasil.ok || hasil.data.status !== 'success') {
                pesan(hasil.data.message || 'Gagal menghapus catatan.');
                return null;
            }
            return muatLaporanServer()
                .then(muatSerahServer)
                .then(function () {
                    idCatatanEditSerah = 0;
                    tampilkanHalamanSerah();
                    pesan('Catatan berhasil dihapus.');
                });
        })
        .catch(function () {
            pesan('Gagal menghubungi server.');
        });
}

// Halaman Kelola Serah Terima dibuka dengan serah_terima.xhtml?id=ID_LAPORAN.
// siapkanHalamanSerah: inisialisasi halaman dari parameter ?id=,
// memasang handler Batal, dan handler submit form serah terima.
function siapkanHalamanSerah() {
    if (!ambil('serah-konten') || !adalahAdmin()) return;

    // id hanya diterima bila berupa angka; selain itu dianggap 0 sehingga
    // halaman menampilkan keadaan kosong, bukan error.
    var parameterSerah = new URLSearchParams(window.location.search);
    var idDariAlamat = parameterSerah.get('id');
    idSerahSekarang = /^\d+$/.test(idDariAlamat || '') ? Number(idDariAlamat) : 0;

    // Render awal dan pasang tombol batal edit.
    tampilkanHalamanSerah();
    ambil('batal-edit-serah').onclick = batalEditSerah;
    // Submit form serah: validasi nama, lalu kirim aksi create/update ke
    // tabel serah_terima melalui serah_terima.php.
    ambil('form-serah-baru').onsubmit = function (event) {
        event.preventDefault();
        var barangCS = barangSerahSaya(idSerahSekarang);
        if (!barangCS) return;

        // Nama pihak (penyerah/penerima) wajib diisi.
        var nama = ambil('nama-pihak-serah').value.trim();
        var keterangan = ambil('keterangan-serah-baru').value.trim();
        if (!nama) {
            pesan('Nama penyerah atau penerima harus diisi.');
            return;
        }

        // Siapkan FormData berisi nama pihak dan keterangan. Data akan
        // ditulis ke tabel serah_terima oleh server.
        var dataKirim = new FormData();
        dataKirim.append('nama_pihak', nama);
        dataKirim.append('catatan', keterangan);
        var aksi = 'create';

        // Mode edit: pastikan catatan masih milik laporan ini, minta
        // konfirmasi, lalu kirim aksi update dengan id catatan.
        if (idCatatanEditSerah) {
            var lamaCatatan = cariCatatan(idCatatanEditSerah);
            if (!lamaCatatan || Number(lamaCatatan.id_laporan) !== idSerahSekarang) return;
            if (!confirm('Simpan perubahan catatan ini?')) return;
            aksi = 'update';
            dataKirim.append('id', idCatatanEditSerah);
        } else {
            // Mode baru: tentukan jenis berikutnya. Jika sudah selesai, tolak.
            // Pengembalian mewajibkan centang verifikasi kepemilikan.
            var jenis = jenisBerikutnyaSerah(riwayatUntukBarang(idSerahSekarang));
            if (jenis === 'selesai') {
                pesan('Penerimaan dan pengembalian barang sudah dicatat.');
                return;
            }
            // Konfirmasi verifikasi adalah syarat mencatat pengembalian agar
            // barang tidak diserahkan kepada pihak yang salah.
            if (jenis === 'pengembalian' && !ambil('cek-verifikasi-serah').checked) {
                pesan('Centang konfirmasi verifikasi kepemilikan sebelum mencatat pengembalian.');
                return;
            }
            if (!confirm('Simpan catatan ' + namaJenisSerah(jenis).toLowerCase() + ' ini?')) return;
            dataKirim.append('laporan_id', idSerahSekarang);
            if (ambil('cek-verifikasi-serah').checked) {
                dataKirim.append('cek_verifikasi', '1');
            }
        }

        // Kirim ke server, lalu muat ulang laporan+serah terima agar status
        // yang dihitung backend langsung terlihat.
        kirimData('serah_terima.php?aksi=' + aksi, dataKirim)
            .then(function (hasil) {
                if (!hasil.ok || hasil.data.status !== 'success') {
                    pesan(hasil.data.message || 'Gagal menyimpan catatan.');
                    return null;
                }
                return muatLaporanServer()
                    .then(muatSerahServer)
                    .then(function () {
                        idCatatanEditSerah = 0;
                        tampilkanHalamanSerah();
                        pesan('Catatan berhasil disimpan.');
                    });
            })
            .catch(function () {
                pesan('Gagal menghubungi server.');
            });
    };
}

// Halaman Riwayat Serah Terima: tampilkan semua transaksi kampus yang sedang login.
// tampilkanRiwayatCS: menampilkan seluruh transaksi kampus aktif
// dengan pencarian (nama barang/id/nama pihak) dan filter jenis.
function tampilkanRiwayatCS() {
    if (!ambil('daftar-riwayat-cs') || !adalahAdmin()) return;
    var seluruh = catatanKampusSaya();
    var cari = ambil('cari-riwayat-cs').value.toLowerCase().trim();
    var filter = ambil('jenis-riwayat-cs').value;
    var hasil = [];

    // Setiap catatan dipasangkan dengan barangnya; catatan yang barangnya
    // tidak lagi terlihat (mis. sudah dihapus) dilewati.
    for (var i = 0; i < seluruh.length; i++) {
        var c = seluruh[i];
        var b = barangSerahSaya(c.id_laporan);
        if (!b) continue;
        var kata = (b.nama + ' ' + b.id + ' ' + c.nama_pihak).toLowerCase();
        if ((filter === 'semua' || filter === c.jenis) && kata.indexOf(cari) !== -1) {
            hasil.push(c);
        }
    }

    // Urutkan dari transaksi terbaru.
    hasil.sort(function (a, b) {
        return Number(b.id) - Number(a.id);
    });
    teks('jumlah-riwayat-cs', hasil.length + ' dari ' + seluruh.length + ' catatan');
    teks('keterangan-riwayat-cs', 'Riwayat penerimaan dan pengembalian di ' + namaKampus(dataAkun().kampus_cs) + '.');

    // Hitung pagination dan batasi render pada halaman aktif.
    var jumlahHalaman = Math.max(1, Math.ceil(hasil.length / jumlahRiwayatPerHalaman));
    if (halamanRiwayatCS > jumlahHalaman) halamanRiwayatCS = jumlahHalaman;
    var awal = (halamanRiwayatCS - 1) * jumlahRiwayatPerHalaman;
    var akhir = Math.min(awal + jumlahRiwayatPerHalaman, hasil.length);
    var html = '';

    // Render kartu riwayat: nama barang + id, waktu, badge jenis, meta
    // pihak/petugas/keterangan, dan tautan ke pengelolaan barang.
    for (var j = awal; j < akhir; j++) {
        var catatan = hasil[j];
        var barangCS = barangSerahSaya(catatan.id_laporan);
        html +=
            '<div class="serah-item ' +
            catatan.jenis +
            '">' +
            '<div class="serah-item-atas">' +
            '<div class="serah-judul">' +
            '<h3>' +
            bersihkan(barangCS.nama) +
            ' <span class="serah-id">#' +
            Number(barangCS.id) +
            '</span></h3>' +
            '<span class="serah-waktu">Waktu: ' +
            bersihkan(catatan.waktu) +
            '</span>' +
            '</div>' +
            '<span class="serah-jenis ' +
            catatan.jenis +
            '">' +
            bersihkan(namaJenisSerah(catatan.jenis)) +
            '</span>' +
            '</div>' +
            '<div class="serah-meta">' +
            metaSerah(catatan.jenis === 'penerimaan' ? 'Penyerah' : 'Penerima', catatan.nama_pihak) +
            metaSerah('Petugas', catatan.petugas) +
            (catatan.catatan ? metaSerah('Keterangan', catatan.catatan, true) : '') +
            '</div>' +
            '<div class="aksi"><a class="tombol tombol-outline tombol-kecil" href="serah_terima.xhtml?id=' +
            Number(barangCS.id) +
            '">Lihat / kelola barang</a></div></div>';
    }
    // Pasang HTML, atur keadaan kosong, dan perbarui kontrol pagination.
    ambil('daftar-riwayat-cs').innerHTML = html;
    ambil('riwayat-cs-kosong').style.display = hasil.length ? 'none' : 'block';
    ambil('halaman-riwayat-cs').style.display = hasil.length > jumlahRiwayatPerHalaman ? 'flex' : 'none';
    teks('info-halaman-riwayat', 'Halaman ' + halamanRiwayatCS + ' dari ' + jumlahHalaman);
    ambil('riwayat-sebelumnya').disabled = halamanRiwayatCS === 1;
    ambil('riwayat-berikutnya').disabled = halamanRiwayatCS === jumlahHalaman;
}

// siapkanRiwayatCS: pasang pencarian, filter, dan tombol halaman,
// lalu render pertama.
function siapkanRiwayatCS() {
    if (!ambil('daftar-riwayat-cs') || !adalahAdmin()) return;
    ambil('cari-riwayat-cs').oninput = function () {
        halamanRiwayatCS = 1;
        tampilkanRiwayatCS();
    };
    ambil('jenis-riwayat-cs').onchange = function () {
        halamanRiwayatCS = 1;
        tampilkanRiwayatCS();
    };
    ambil('riwayat-sebelumnya').onclick = function () {
        if (halamanRiwayatCS > 1) halamanRiwayatCS--;
        tampilkanRiwayatCS();
    };
    ambil('riwayat-berikutnya').onclick = function () {
        halamanRiwayatCS++;
        tampilkanRiwayatCS();
    };
    tampilkanRiwayatCS();
}

// ========================================================
// Mulai aplikasi: sinkronkan sesi, muat data MySQL, lalu render halaman.
// ========================================================
// renderHalaman: merender seluruh komponen sesuai elemen yang ada
// di halaman aktif. Setiap fungsi render sudah menjaga keberadaan elemen.
function renderHalaman() {
    // Jika pengguna sudah login tetapi masih membuka halaman akses,
    // langsung arahkan ke tujuan semula.
    if (ambil('akses-masuk') && sudahMasuk()) {
        window.location.href = tujuanSebelumnya();
        return;
    }

    // Render beranda dan komponen halaman yang terdeteksi.
    tampilkanBeranda();

    if (ambil('semua-barang')) filterBarang();
    if (ambil('detail-nama')) tampilkanDetail();
    if (ambil('barang-saya')) perbaruiLaporanSaya();
    if (ambil('form-laporan')) aturFormLaporan('form-laporan');
    if (ambil('form-edit')) aturFormLaporan('form-edit');
    if (ambil('form-profil')) perbaruiProfil();

    // Siapkan dashboard, halaman serah, dan riwayat (masing-masing keluar
    // sendiri bila elemen/haknya tidak ada).
    siapkanDashboardCS();
    siapkanHalamanSerah();
    siapkanRiwayatCS();
}

// mulai: titik masuk aplikasi. Dipanggil di baris paling bawah file ini.
//
// Fase 1 (langsung):
//   cek akses -> pasang header -> render dari cache sessionStorage.
//   Tujuannya supaya halaman langsung terisi dan footer tidak melompat.
//
// Fase 2 (setelah fetch):
//   muat sesi PHP -> muat laporan -> muat serah terima.
//   Setelah itu data dibandingkan dengan dataAwal memakai JSON.stringify.
//
// Kenapa pakai JSON.stringify?
// Karena array/objek tidak bisa dibandingkan dengan === di JavaScript.
// Kalau isinya sama, render ulang dilewati. Ini menjaga form yang sedang
// diketik pengguna tidak hilang karena render ulang yang tidak perlu.
function mulai() {
    // Render pertama langsung dari cache sesi agar tata letak (termasuk posisi
    // footer) stabil pada first paint dan tidak bergeser saat data server
    // selesai diunduh.
    // Fase 1: cek akses, pasang header/tautan, dan render dari cache.
    // Jika akses ditolak, render dihentikan karena halaman akan redirect.
    if (cekAksesHalaman()) {
        pasangHeaderAkun();
        pasangTautanAkses();
        renderHalaman();
    }

    // Simpan sidik data awal untuk mendeteksi apakah data server berbeda.
    // Jika sama, render ulang tidak perlu dilakukan.
    var dataAwal = JSON.stringify([cacheLaporan, cacheSerah]);
    var bolehLanjut = true;
    // Fase 2: muat sesi PHP, cek ulang akses (bisa berubah setelah sesi
    // diketahui), lalu muat laporan dan serah terima secara berurutan.
    muatSesiServer()
        .then(function () {
            bolehLanjut = cekAksesHalaman();
            if (bolehLanjut) {
                pasangHeaderAkun();
                pasangTautanAkses();
            }
            // Bila akses ditolak setelah sinkronisasi sesi, rantai berhenti dan
            // tidak ada permintaan data tambahan.
            return bolehLanjut ? muatLaporanServer() : null;
        })
        .then(function () {
            return bolehLanjut ? muatSerahServer() : null;
        })
        .then(function () {
            // Render ulang hanya bila data server benar-benar berbeda. Ini menjaga
            // isian form yang sedang diketik dan posisi footer tidak berubah.
            if (bolehLanjut && JSON.stringify([cacheLaporan, cacheSerah]) !== dataAwal) {
                renderHalaman();
            }
        });
}

// Jalankan aplikasi setelah seluruh fungsi didefinisikan.
mulai();
