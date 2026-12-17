# Hotel Arunika

Aplikasi booking dan pengelolaan hotel berbasis Next.js App Router, JavaScript,
Server Components, Server Actions, dan MySQL.

## Menjalankan aplikasi

1. Jalankan MySQL melalui Laragon.
2. Import `database/web_hotel.sql` di phpMyAdmin ke database `web_hotel`.
   Skrip membuat schema dan empat kamar awal.
3. Jika memakai database lama, jalankan migrasi yang dijelaskan pada bagian
   **Migrasi role, booking, dan registrasi** sebelum aplikasi dijalankan.
4. Jalankan `npm install`.
5. Salin `.env.example` menjadi `.env.local`, lalu isi koneksi database dan
   `SESSION_SECRET`. File `.env.local` tidak masuk Git; `SESSION_SECRET` harus
   memiliki minimal 32 karakter. Untuk development lokal, `DB_HOST` biasanya
   `127.0.0.1`, `DB_PORT` `3306`, dan `DB_NAME` `web_hotel`.
6. Untuk database development baru, buat akun demo sesuai bagian **Akun demo**.
   Jalankan `npm run dev`, lalu buka http://localhost:3000.

## Akun demo

Akun demo hanya untuk development. Username demo: `admin`, `manager`, dan
`resepsionis`. Tidak ada password demo tetap yang dicantumkan di README atau
source code. Untuk membuat atau mereset akun demo lokal, jalankan di PowerShell:

```powershell
$env:NODE_ENV = "development"
$env:ALLOW_DEMO_USER_SEED = "true"
npm run seed:dev-users
```

Script membuat password acak unik dan menampilkannya sekali di terminal. Simpan
kredensial tersebut di tempat aman. Script ini mereset tiga akun demo setiap
kali dijalankan, hanya boleh digunakan pada development, dan tidak boleh
dijalankan terhadap database production. Password disimpan menggunakan bcrypt.
Hash MD5 lama ditingkatkan menjadi bcrypt ketika akun berhasil login.

Jika hanya password admin yang terlupa, gunakan reset admin khusus agar akun
demo lain tidak berubah:

```powershell
$env:NODE_ENV = "development"
$env:ALLOW_DEV_ADMIN_RESET = "true"
npm run reset:dev-admin
```

Script ini hanya berjalan untuk database lokal `web_hotel`. Password sementara
dibuat acak dan ditampilkan satu kali; reset mengaktifkan kembali akun `admin`
serta menaikkan versi sesi tanpa menghapus pengguna atau booking.

## Hak akses

- **Admin:** dashboard dan pendapatan; kelola kamar, booking, laporan, pengguna,
  serta log aktivitas.
- **Manager:** dashboard dan pendapatan; edit kamar/tarif, kelola booking,
  mencatat pembayaran/refund dan override check-out, moderasi review, ekspor
  laporan, lihat daftar pengguna, dan log aktivitas.
- **Resepsionis:** ringkasan operasional; lihat kamar dan ubah statusnya;
  kelola booking, mencatat pembayaran, membuat review, dan proses check-in/
  check-out setelah tagihan lunas. Pembatalan hanya sebelum check-in dan tanpa
  diskon.

Izin diperiksa secara terpusat di halaman dan setiap Server Action. API ekspor
laporan juga memeriksa izin di server. Pengguna nonaktif tidak dapat memakai
sesi yang sudah terbentuk. Sistem mempertahankan setidaknya satu admin aktif.

## Migrasi role dan booking

Untuk database lama, jalankan `database/role_access.sql` satu kali setelah
database `web_hotel` dipilih. Migrasi ini menambah status aktif dan versi sesi
pengguna, timestamp check-in, diskon nominal, dan tabel log tanpa menghapus
pengguna atau booking. Perubahan role/status dan reset password membatalkan
sesi lama. Booking lama berstatus aktif dianggap menunggu check-in. Sesudahnya,
jalankan seed development hanya jika perlu membuat ulang akun demo.

Lalu jalankan `database/public_registration.sql` pada database `web_hotel`.
Migrasi ini aman dijalankan ulang, menambah email unik, status persetujuan, dan
tabel rate limit tanpa menghapus pengguna. Pengguna lama yang aktif tetap
berstatus `aktif`; pengguna yang sebelumnya dinonaktifkan tetap nonaktif.
Untuk database baru, perubahan tersebut sudah termasuk di `database/web_hotel.sql`.

## Pembayaran dan review

Untuk database lama, jalankan `database/payments_reviews.sql` setelah migrasi
role/registrasi. Migrasi ini aman dijalankan ulang: menambahkan
`booking.status_pembayaran` dengan nilai awal `belum_bayar` untuk booking lama,
serta membuat tabel ledger `pembayaran` dan `review` tanpa menghapus booking
atau pengguna. Untuk database baru, tabel dan kolom tersebut sudah tersedia di
`database/web_hotel.sql`.

Status pembayaran dikelola server dari total tagihan dan ledger pembayaran
bersih (pembayaran dikurangi refund). Entri pembayaran tidak dapat diedit atau
dihapus lewat aplikasi; koreksi dibuat sebagai refund. Check-out memerlukan
status lunas. Admin dan Manager dapat melakukan override dengan alasan yang
dicatat di log aktivitas. Laporan pendapatan menggunakan transaksi yang benar-
benar diterima, dikurangi refund, dan dapat difilter berdasarkan periode serta
metode pembayaran.

Review hanya dapat dibuat untuk booking yang sudah selesai, satu review per
booking. Rating publik hanya menghitung review berstatus tampil. Admin dan
Manager dapat menyembunyikan, menampilkan, atau menghapus review; Resepsionis
dapat melihat daftar dan membuat review.

Untuk menambahkan beberapa booking, pembayaran, dan review contoh ke database
development lokal tanpa mengubah akun demo:

```powershell
$env:NODE_ENV = "development"
$env:ALLOW_DEV_LEDGER_SEED = "true"
npm run seed:dev-ledger
```

Seed hanya berjalan untuk database lokal `web_hotel`, idempotent untuk data
contohnya, dan tidak mengubah akun demo.

## Registrasi publik

Registrasi publik aktif secara default di development dan nonaktif secara
default di production. Atur `ALLOW_PUBLIC_REGISTRATION=true` untuk
mengaktifkannya atau `ALLOW_PUBLIC_REGISTRATION=false` untuk menutup pendaftaran.
Akun publik selalu mendapat role `resepsionis`; role dan status dari form tidak
dipakai oleh server. `REQUIRE_ADMIN_APPROVAL` bernilai `false` secara default:
akun baru langsung aktif dan dapat login. Setel ke `true` untuk mewajibkan
persetujuan Admin seperti sebelumnya. Untuk production, aktifkan persetujuan
atau tutup pendaftaran publik sesuai kebijakan operasional. Rate limit membatasi
lima percobaan per IP dalam 15 menit; IP disimpan hanya sebagai hash untuk
keperluan pembatasan tersebut. Restart `npm run dev` setelah mengubah nilai di
`.env.local` agar konfigurasi baru dimuat.

## Aset lokal untuk ujian offline

Semua gambar aplikasi disimpan di `public/` dan tidak memerlukan CDN atau akses internet:

- Ilustrasi kamar bawaan: `public/images/rooms/standard.svg`, `deluxe.svg`, dan `suite.svg`.
- Latar login: `public/images/backgrounds/login-bg.svg`.
- Latar halaman dalam: `public/images/backgrounds/app-bg.svg`.

Untuk memakai ilustrasi kamar sendiri, buka menu **Kamar** sebagai admin atau
manager, lalu tambah atau edit kamar dan unggah file JPG, PNG, atau WEBP maksimal
2 MB. File akan diperiksa di server, disimpan dengan nama acak di
`public/images/rooms/`, dan jalurnya dicatat di kolom `foto`. Jika foto tidak
diunggah, aplikasi memakai ilustrasi bawaan berdasarkan tipe kamar.

Untuk mengganti latar menggunakan SVG sendiri, ganti isi file latar yang sesuai
dengan tetap mempertahankan nama berkasnya. Untuk gambar JPG/PNG, simpan gambar
di `public/images/backgrounds/`, lalu ubah URL `background-image` untuk
`.login-page` atau `body` di `app/globals.css`. Pertahankan
`background-size: cover` agar gambar menyesuaikan ukuran layar.

## Persiapan database

Untuk database lama yang belum memiliki kolom foto kamar, jalankan
`database/tambah_foto.sql` satu kali. Migrasi tersebut hanya menambahkan kolom
nullable dan tidak menghapus atau mengubah data kamar.
