# Pengoperasian Teman TB

Gunakan Node.js 24. Jalankan `npm ci`, `npm ci --prefix client`, `npm test`, dan `npm run build`. Buat cadangan privat database sebelum rilis. Server lokal menggunakan `data/teman-tb.sqlite`. Jalankan `npm start` untuk aplikasi hasil build di http://localhost:3001.

## Akun petugas

1. Periksa ID puskesmas melalui `GET /api/clinics`. Di terminal pribadi jalankan `npm run staff -- "Nama Petugas" nama@example.org 1` dengan identitas dan ID yang benar. Perintah ini menghasilkan kata sandi acak dan konfigurasi, tanpa mengubah database.
2. Sampaikan kata sandi hanya kepada pemilik akun. Masukkan JSON ke variabel lingkungan server `STAFF_ACCOUNTS`. Di PowerShell lokal gunakan `$env:STAFF_ACCOUNTS = Read-Host 'Tempel JSON daftar petugas'` sebelum menjalankan server. Jangan simpan rahasia dalam Git atau variabel VITE.
3. Gabungkan semua objek petugas dalam **satu array**. Saat konfigurasi ini tersedia, setiap akun petugas yang tidak tercantum kehilangan akses. Gunakan `[]` untuk menonaktifkan semua petugas. Untuk mengganti kata sandi, ganti entri untuk email yang sama. Mulai ulang server atau deploy ulang. Pastikan akun masuk ke puskesmas yang benar.
4. Untuk pasien lama, buka Kontrol Penuh, verifikasi identitas, lalu pilih **Buat kode aktivasi**. Sampaikan kode secara pribadi. Pasien memilih **Aktivasi akun lama** dan membuat kata sandi dalam 15 menit. Kode baru membatalkan kode sebelumnya.
5. Setelah pengobatan benar-benar selesai, pilih **Selesaikan Pengobatan**. Tindakan ini menghapus foto di database aktif secara permanen serta menghentikan pengingat. Riwayat minum obat tetap ada. Kelola masa simpan cadangan secara terpisah.

## Pengingat, kamera dan Vercel

- Gunakan HTTPS atau localhost. Buka Pengingat, simpan jam WIB, tekan **Aktifkan notifikasi harian**, lalu izinkan notifikasi. Setiap perangkat perlu diaktifkan. Izin kamera hanya diperlukan bila memilih selfie. Timemark memakai jam perangkat dalam WIB.
- Server Node yang terus berjalan mengecek jadwal tiap 30 detik. Di Vercel, hubungkan **Private Blob** melalui `BLOB_READ_WRITE_TOKEN`, isi `STAFF_ACCOUNTS`, `VAPID_SUBJECT` (alamat kontak seperti mailto:admin@example.org), serta `CRON_SECRET` dengan nilai acak privat. Kunci Web Push dibuat otomatis dan disimpan di database. Jangan mengganti database tanpa memindahkan kunci.
- Jadwal di `vercel.json` memanggil `GET /api/cron/reminders` setiap menit. Gunakan paket yang mendukung frekuensi ini. Jika memakai penjadwal eksternal, hilangkan entri crons dan panggil endpoint tiap menit dengan header `Authorization: Bearer <CRON_SECRET>`. Gunakan satu penjadwal.
- Uji pada akun percobaan yang belum mengonfirmasi hari ini. Atur waktu dua menit ke depan, aktifkan pengingat, tutup aplikasi dan periksa notifikasi. Ketuk notifikasi, konfirmasi, lalu pastikan tidak ada duplikat. Perangkat dan jaringan dapat menunda penerimaan.
- Foto terkompresi disimpan dalam SQLite. Di Vercel, satu berkas database dipindahkan per permintaan. Pantau ukuran, biaya dan waktu respons sebelum menambah jumlah pasien. Jika penulisan berbenturan, muat ulang dan coba lagi. Uji pemulihan cadangan di lingkungan terpisah.
