# Banjarbaru GIS Toolkit — MVP 0.1.0

Obsidian plugin untuk membuat catatan grid GIS dan menambahkan riwayat perubahan.

## Fitur MVP
- Command: `Create GIS grid note`
- Command: `Append change log to current grid note`
- Pengaturan folder tujuan dan kecamatan default
- Pemeriksaan ID grid duplikat
- YAML properties agar catatan dapat dipakai oleh Obsidian Bases

## Build tanpa komputer (GitHub Actions)
1. Buat repository GitHub baru.
2. Upload seluruh isi folder proyek ini ke repository, termasuk folder `.github/workflows`.
3. Buka tab **Actions** di repository.
4. Jalankan workflow **Build Obsidian plugin** atau tunggu workflow berjalan setelah push.
5. Buka hasil run terbaru, cari bagian **Artifacts**, lalu unduh `banjarbaru-gis-toolkit`.
6. Ekstrak artifact. Folder hasilnya berisi `manifest.json` dan `main.js`.
7. Di vault Obsidian Android, buat folder:
   `.obsidian/plugins/banjarbaru-gis-toolkit/`
8. Salin kedua file tersebut ke folder itu.
9. Buka Settings → Community plugins → aktifkan Banjarbaru GIS Toolkit.

## Catatan
MVP ini belum mengedit GeoJSON/GeoPackage secara langsung dan belum tersambung ke QField. Jangan menghapus atau mengganti file peta sumber ketika melakukan pembaruan. Simpan backup vault sebelum memasang versi baru.
