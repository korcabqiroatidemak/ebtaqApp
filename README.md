# E-EBTAQ Penguji (GitHub Pages)

Struktur file terpisah untuk memudahkan perawatan & deployment di GitHub Pages.

## Struktur Folder
- `index.html` — kerangka halaman utama
- `css/style.css` — seluruh gaya & tampilan responsif
- `js/config.js` — `SPREADSHEET_ID`, URL API, rubrik nilai 8 mata uji, dan data sampel
- `js/scanner.js` — kamera QR (`html5-qrcode`)
- `js/admin.js` — rekap & matriks monitoring khusus Admin
- `js/app.js` — logika utama, login, penilaian, antrean offline, dan sinkronisasi API
- `apps-script/api-penguji.gs` — backend API JSON (tempel ke Google Apps Script)

## Cara Menghubungkan ke Spreadsheet Salinan
Sumber data uji coba saat ini:
`https://docs.google.com/spreadsheets/d/1uxXlre2hVrflXr5rzHYif4yKZSGyN33RYDFs9QsbX4s/edit?gid=644681055#gid=644681055`

1. Buka Google Apps Script, tambahkan file `api-penguji.gs` lalu tempel isinya.
2. Pada `doGet(e)` yang sudah ada, tambahkan di baris paling atas:
   ```js
   if (e && e.parameter && e.parameter.api === 'penguji_init') {
     return doGetPengujiApi(e);
   }
   ```
   *(Jika proyek Apps Script dibuat terpisah khusus API, cukup ganti nama `doGetPengujiApi` menjadi `doGet`.)*
3. Klik **Deploy > New deployment > Web app** (*Execute as: Me*, *Who has access: Anyone*), lalu salin URL `/exec`.
4. Tempel URL `/exec` ke `DEFAULT_API_URL` di `js/config.js` atau langsung lewat menu **Akun & Koneksi API** di dalam aplikasi.

Saat siap pindah ke spreadsheet asli, cukup ubah `PENGUJI_SPREADSHEET_ID` di `apps-script/api-penguji.gs` (dan `SPREADSHEET_ID` di `js/config.js` sebagai catatan).
