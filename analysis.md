# Analisis Teknis & Rencana Implementasi Fitur Baru

Dokumen ini merangkum analisis teknis sebelum mengubah kode di [index.html](index.html), [style.css](style.css), dan [app.js](app.js).

---

## 1. Resize Teks *Locked Proportion* via Sudut (Desktop Kursor & Mobile Touch)

### Kondisi Saat Ini
- Pada [app.js](app.js), interaksi kanvas hanya mendukung seret pindah posisi (`dragTarget = hitIdx`) lewat `findHitLayer(pos)`.
- `render()` hanya menggambar garis putus-putus aktif tanpa *handle* sudut.
- `layer.x` dan `layer.y` adalah koordinat teks dalam, sedangkan kotak latar luar (`boxX, boxY, boxW, boxH`) memiliki `padding = fontSize * 0.3`.

### Tantangan Teknis Utama
1. **Skala Resolusi Kanvas vs Layar (Kritis di Mobile & Foto 4K):**
   - Jika kanvas berukuran `4000 × 3000` piksel tetapi tampil di layar ponsel selebar `350 CSS px`, rasio konversi (`displayScale = canvasWidth / rect.width`) mencapai `~11.4x`.
   - Jika ukuran visual *handle* dan *hit-test* ditulis dalam piksel kanvas tetap (mis. `10px`), di layar ponsel ukurannya menjadi `< 1 CSS px` (tidak terlihat dan mustahil disentuh jari).
   - **Solusi:** Hitung `displayScale = canvasWidth / Math.max(1, rect.width)` setiap kali menggambar dan melakukan *hit-test*:
     - Ukuran visual *handle* sudut = `8 * displayScale` (konstan `8 CSS px` di layar).
     - Area sentuh/klik (*hit radius*): `18 * displayScale` untuk `pointerType === 'touch'` (diameter `36 CSS px`, sesuai standar aksesibilitas WCAG 2.5.8 `>= 24 CSS px`), dan `10 * displayScale` untuk `mouse`/`pen`.
2. **Mengunci Rasio & Jangkar Sudut Berlawanan (*Opposite-Corner Anchoring*):**
   - Ketika satu sudut (`tl`, `tr`, `bl`, `br`) ditarik, sudut diagonal berlawanan harus tetap diam:
     - Tarik `br` → jangkar di `tl`; tarik `bl` → jangkar di `tr`; tarik `tr` → jangkar di `bl`; tarik `tl` → jangkar di `br`.
   - **Cara menghitung skala agar mulus tanpa *jitter*:**
     - Simpan titik jangkar `(anchorX, anchorY)` dan vektor awal `v0 = (startX - anchorX, startY - anchorY)` saat `pointerdown`.
     - Pada `pointermove`, hitung proyeksi vektor kursor saat ini `v1 = (pos.x - anchorX, pos.y - anchorY)` terhadap `v0`:
       `scale = (v1.x * v0.x + v1.y * v0.y) / (v0.x * v0.x + v0.y * v0.y)`.
     - Hitung ukuran font baru: `newSize = Math.round(Math.min(400, Math.max(10, origSize * scale)))`.
     - Terapkan `layer.size = newSize`, set `hasUserEditedTextSize = true`, lalu perbarui nilai input `<input id="textSize">` secara langsung (`textSizeInput.value = newSize`).
   - **Penempatan Ulang Akurat:**
     - Jangan mengalikan lebar kotak secara teoretis karena pembulatan `newSize` ke bilangan bulat mengubah lebar teks sebenarnya di `ctx.measureText()`.
     - Ukur ulang teks memakai `measureLayer(layer)` dengan `newSize`, dapatkan `newBoxW` dan `newBoxH`, lalu hitung ulang `layer.x` dan `layer.y` relatif terhadap titik jangkar.
3. **Prioritas *Hit-Test* & Umpan Balik Kursor:**
   - Pada `pointerdown`, periksa *handle* sudut pada **layer aktif** lebih dulu sebelum menguji badan teks atau menggeser foto.
   - Pada desktop (hover), ubah `canvas.style.cursor`:
     - Sudut `tl` / `br` → `nwse-resize`
     - Sudut `tr` / `bl` → `nesw-resize`
     - Badan teks → `move`
     - Area foto → `grab` (`grabbing` saat menyeret)
   - Pastikan *handle* sudut hanya digambar saat `!isExport` agar tidak ikut tersimpan pada ekspor PNG.

---

## 2. Hyperlink "EXIF" dengan Popup Keterangan

### Kondisi & Celah UX Saat Ini
- Di [index.html](index.html#L147), kalimat `Waktu EXIF dibaca otomatis.` berada di dalam `#emptyState`.
- Masalahnya: `#emptyState` disembunyikan (`.hidden`) begitu pengguna mengunggah foto, dan seluruh area `#emptyState` terikat event klik `triggerFileDialog` ([app.js](app.js#L359)).

### Rencana Perbaikan
- Ubah kata `EXIF` pada `#emptyState` menjadi `<a href="#exif" class="inline-link" data-exif-help>EXIF</a>`, dan tambahkan pula tautan keterangan serupa di sidebar (pada bagian `Foto` atau label `Isi Teks`) agar tetap dapat diakses setelah foto dimuat.
- Pada handler klik tautan EXIF, panggil `e.preventDefault(); e.stopPropagation();` agar tidak memicu dialog pilih file dari `#emptyState`.
- Gunakan elemen native `<dialog id="exifModal">` (`showModal()` / `close()`):
  - Mendukung penutupan via tombol `Tutup`, klik di luar area dialog (*backdrop*), dan tombol `Escape`.
  - Isi ringkas: definisi EXIF (*Exchangeable Image File Format*), alasan waktu bisa otomatis terbaca (`DateTimeOriginal` / `CreateDate`), catatan mengapa foto hasil *screenshot* atau kiriman chat terkompresi memakai tanggal ubah berkas (`lastModified`), serta penegasan bahwa pembacaan berlangsung 100% lokal di peramban.

---

## 3. Penggantian Font Menggunakan Font Sistem (*Zero-Asset*)

### Analisis Kelayakan & Beban Performa
- **Apakah berat?** **Tidak (0 KB tambahan aset, 0 request jaringan, tetap 100% offline di PWA).** Seluruh pilihan hanya memanfaatkan font yang sudah tersedia di sistem operasi perangkat pengguna.
- **Konsekuensi Teknis (Keterbatasan Nyata):**
  - Hasil ekspor PNG bisa tampak sedikit berbeda antar sistem operasi (Windows menggunakan `Consolas` / `Segoe UI` / `Georgia`, macOS/iOS menggunakan `SF Mono` / `SF Pro` / `New York`, Android menggunakan `Roboto` / `Droid Sans Mono` / `Noto Serif`) karena tidak menyertakan berkas font `.woff2`/`.ttf` eksternal.

### Rencana Implementasi
- Tambahkan properti `fontFamily` (default `'mono'`) dan `fontWeight` (`'normal'` / `'bold'`) ke setiap objek di `textLayers`.
- Sediakan pemetaan font lintas OS yang aman pada satu konstanta terpusat `FONT_STACKS`:
  - `mono` — `ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`
  - `sans` — `system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`
  - `serif` — `Georgia, "Times New Roman", "Noto Serif", serif`
  - `courier` — `"Courier New", Courier, monospace`
- Gunakan satu fungsi pembantu `getLayerFont(layer)` untuk dipakai bersama di `measureLayer(layer)` dan `render(isExport)` agar kotak seleksi, *hit-test* drag/resize, dan hasil ekspor PNG memiliki metrik font yang identik.
- Tambahkan kontrol `<select id="textFont">` dan `<select id="textWeight">` (atau tombol toggle `Tebal`) di panel **Teks & Layer** pada [index.html](index.html), lalu sinkronkan di `updateLayerUI()` pada [app.js](app.js).
