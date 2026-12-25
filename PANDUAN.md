# Pengoperasian Teman TB

Gunakan Node.js 24. Jalankan `npm ci`, `npm ci --prefix client`, `npm test`, dan `npm run build`. Buat cadangan privat database sebelum rilis. Server lokal menggunakan `data/teman-tb.sqlite`. Jalankan `npm start` untuk aplikasi hasil build di http://localhost:3001.

## Akun Petugas (Panel Perawat Tunggal)

1. Aplikasi secara otomatis menyiapkan **1 akun petugas tunggal** (`temantb2026@gmail.com` / `Temantb123@`) untuk Puskesmas Karang Setra (`clinic_id = 1`) dan menonaktifkan pendaftaran petugas baru (`/api/auth/register-staff` mengembalikan `404`).
2. Untuk mengganti kredensial tanpa mengubah kode, atur variabel lingkungan privat `STAFF_EMAIL`, `STAFF_PASSWORD`, dan `STAFF_NAME` (opsional), atau gunakan `STAFF_ACCOUNTS` berisi JSON array dari perintah `npm run staff -- "Nama Petugas" nama@example.org 1`.
3. Untuk pasien lama yang belum memiliki kata sandi, buka **Kontrol Penuh**, verifikasi identitas, lalu pilih **Buat kode aktivasi**. Sampaikan kode secara pribadi. Pasien memilih **Aktivasi akun lama** dan membuat kata sandi dalam 15 menit.
4. Setelah pengobatan benar-benar selesai, pilih **Selesaikan Pengobatan**. Tindakan ini menghapus foto bukti pasien di database aktif secara permanen dan menghentikan pengingat. Riwayat minum obat tetap tersimpan.

## Pengingat, Kamera Selfie Wajib & Vercel

- Konfirmasi minum obat **wajib** mengambil foto selfie menggunakan kamera perangkat. Stempel tanggal & jam WIB (`Teman TB • Bukti Minum Obat`) otomatis tercetak pada foto, dan foto bukti dapat dilihat langsung di dalam aplikasi melalui modal **Lihat Foto**.
- Gunakan HTTPS atau localhost. Buka tab **Pengingat**, simpan jam WIB, tekan **Aktifkan Notifikasi Harian**, lalu izinkan notifikasi di perangkat. Gunakan tombol **Uji Notifikasi Sekarang** untuk memastikan notifikasi tampil.
- Notifikasi berjalan otomatis lewat:
  1. **Penjadwal sisi klien + Service Worker** saat aplikasi aktif/background tab.
  2. **Web Push background** (saat aplikasi tertutup): server Node lokal memeriksa jadwal tiap 30 detik. Di Vercel, hubungi endpoint `GET /api/cron/reminders` tiap menit memakai layanan penjadwal eksternal (mis. `cron-job.org`) dengan header `Authorization: Bearer <CRON_SECRET>`.
- Di Vercel, hubungkan **Supabase Postgres** (`POSTGRES_URL` / `DATABASE_URL`) sebagai database cloud utama agar akun pasien, riwayat minum obat, dan foto selfie tersimpan permanen tanpa limit operasi Vercel Blob. Kode otomatis memprioritaskan Postgres dibanding `BLOB_READ_WRITE_TOKEN` bila keduanya ada. Variabel opsional tambahan: `VAPID_SUBJECT` (default `mailto:temantb2026@gmail.com`) dan `CRON_SECRET`.
- Foto terkompresi disimpan dalam database SQLite (lokal `data/teman-tb.sqlite`, cloud di tabel `teman_tb_sqlite_store` pada Supabase Postgres). Pantau ukuran database dan uji pemulihan cadangan secara berkala.
