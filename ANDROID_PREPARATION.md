# Jadwal Kamera: tahap web untuk Android

- Manifest: `/manifest.webmanifest`, start URL dan scope di root, tampilan standalone.
- Ikon: PNG standar 192 × 192 dan 512 × 512, versi maskable 512 × 512, ikon Apple 180 × 180, dan favicon 32 × 32. Semua dirender dari sumber vektor yang sama.
- Web tetap membutuhkan koneksi dan login. Tidak ada service worker yang menyimpan jadwal, data kas, halaman login, atau respons API.

Setelah perubahan ditayangkan di origin HTTPS yang akan dipakai di Android, uji instalasi di Chrome Android. Untuk langkah terpisah membuat paket Android, gunakan URL manifest tersebut di Bubblewrap/TWA. Tentukan nama paket, siapkan penandatanganan, lalu terbitkan `/.well-known/assetlinks.json` di origin HTTPS tadi dengan SHA-256 **app signing key** dari Play Console dan nama paket yang dipilih. Untuk pengujian lokal bertanda tangan berbeda, gunakan fingerprint sertifikat dari paket yang benar-benar dipasang. Jangan menerbitkan placeholder atau membagikan private key.

Tahap ini tidak membuat APK/AAB, key, akun Play Console, atau konfigurasi Digital Asset Links produksi.

Referensi: [TWA quick start](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start).
