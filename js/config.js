/* E-EBTAQ Penguji - Konfigurasi, Rubrik & Data Awal */
'use strict';

// Salinan spreadsheet uji coba (ganti saat pindah ke spreadsheet produksi)
const SPREADSHEET_ID = '180oIFF3WRaijxLn_LZiu12f0m5mTxZ8DY3w4t1Jd5FY';
const SPREADSHEET_URL = 'https://docs.google.com/spreadsheets/d/180oIFF3WRaijxLn_LZiu12f0m5mTxZ8DY3w4t1Jd5FY/edit?gid=644681055#gid=644681055';
const DEFAULT_API_URL = 'https://script.google.com/macros/s/AKfycbygJdga-YClLAKKBWDM6mmTaVpXWBtNpQpOXiE53MLTaFuDbfyfwAb1IJCDIsftiU9kpw/exec';

  const STORAGE_KEY = 'eebtaq_penguji_v2';

  // Akun dari sheet USER MANAGER (Ebtaq 25.xlsx)
  const DEFAULT_USERS = []; // Diisi murni dari sheet USER MANAGER saat sinkronisasi

  // Sampel nyata dari sheet BIO (Ebtaq 25.xlsx) untuk preview & pengujian awal
  const SAMPLE_PARTICIPANTS = []; // Diisi murni dari sheet BIO saat sinkronisasi

  // Rubrik 8 mata uji sesuai header & rentang skor di Ebtaq 25.xlsx (maks. 9.0)
  const RUBRICS = {
    Fashohah: [
      { key: 'مخارج الحروف', label: 'مخارج الحروف (Makharijul Huruf)', rtl: true, opts: [0, 1, 2, 3, 4] },
      { key: 'مراعات الحركة', label: 'مراعات الحركة (Harakat)', rtl: true, opts: [0, 0.5, 1, 1.5, 2] },
      { key: 'مراعات الصفة', label: 'مراعات الصفة (Sifatul Huruf)', rtl: true, opts: [0, 0.5, 1, 1.5, 2] },
      { key: 'مزان', label: 'مزان (Mizan)', rtl: true, opts: [0, 0.5, 1] }
    ],
    Gharib: [
      { key: '1 Ayat Ghorib', label: '1 Ayat Ghorib', opts: [0, 0.5, 1, 1.5, 2] },
      { key: '2 Ayat Ghorib', label: '2 Ayat Ghorib', opts: [0, 0.5, 1, 1.5, 2] },
      { key: '3 Ayat Ghorib', label: '3 Ayat Ghorib', opts: [0, 0.5, 1, 1.5, 2] },
      { key: '4 Soal Evaluasi', label: '4 Soal Evaluasi', opts: [0, 0.5, 1] },
      { key: '5 Soal Evaluasi', label: '5 Soal Evaluasi', opts: [0, 0.5, 1] },
      { key: '6 Soal Evaluasi', label: '6 Soal Evaluasi', opts: [0, 0.5, 1] }
    ],
    Tartil: [
      { key: 'مراعات التجويد', label: 'مراعات التجويد (Tajwid)', rtl: true, opts: [0, 1, 2, 2.5, 3] },
      { key: 'مراعات الكلمة', label: 'مراعات الكلمة (Kalimah)', rtl: true, opts: [0, 1, 1.5, 2, 2.5, 3] },
      { key: 'Kelancaran', label: 'Kelancaran', opts: [0, 0.5, 1, 1.5, 2] },
      { key: "Waqof-Ibtida'", label: "Waqof-Ibtida'", opts: [0, 0.5] },
      { key: 'تنفس', label: 'تنفس (Tanaffus)', rtl: true, opts: [0, 0.5] }
    ],
    Tajwid: [1,2,3,4,5,6,7,8,9].map(n => ({ key: 'Soal ' + n, label: 'Soal ' + n, opts: [0, 0.5, 1] })),
    DDH: [1,2,3,4,5,6,7,8,9].map(n => ({ key: 'Soal ' + n, label: 'Soal ' + n, opts: [0, 0.5, 1] })),
    SSP: [
      { key: '1 Fatihah', label: '1 Fatihah', opts: [0, 0.5, 1, 1.5] },
      { key: 'Surat Pilihan 1', label: 'Surat Pilihan 1', opts: [0, 0.5, 1, 1.5] },
      { key: 'Surat Pilihan 2', label: 'Surat Pilihan 2', opts: [0, 0.5, 1, 1.5] },
      { key: 'Melanjutkan', label: 'Melanjutkan', opts: [0, 0.5, 1, 1.5] },
      { key: 'Awal-Akhir', label: 'Awal-Akhir', opts: [0, 0.5, 1, 1.5] },
      { key: 'Tebak Nama', label: 'Tebak Nama', opts: [0, 0.5, 1, 1.5] }
    ],
    Sholat: [
      { key: 'NIAT', label: 'NIAT', opts: [0, 0.5, 1] },
      { key: 'TAKBIR', label: 'TAKBIR', opts: [0, 0.5, 1] },
      { key: 'IFTITAH', label: 'IFTITAH', opts: [0, 0.5, 1] },
      { key: "RUKU'", label: "RUKU'", opts: [0, 0.5, 1] },
      { key: "I'TIDAL", label: "I'TIDAL", opts: [0, 0.5] },
      { key: 'QUNUT', label: 'QUNUT', opts: [0, 0.5, 1] },
      { key: 'SUJUD', label: 'SUJUD', opts: [0, 0.5, 1] },
      { key: 'DD 2 SJD', label: 'DD 2 SJD', opts: [0, 0.5, 1] },
      { key: 'TAHIYAT', label: 'TAHIYAT', opts: [0, 0.5, 1] },
      { key: 'SALAM', label: 'SALAM', opts: [0, 0.5] }
    ],
    Wudhu: [
      { key: 'التسمية', label: 'التسمية', rtl: true, opts: [0, 0.25, 0.5] },
      { key: 'غسل الكفّين', label: 'غسل الكفّين', rtl: true, opts: [0, 0.25, 0.5] },
      { key: 'المضمضة', label: 'المضمضة', rtl: true, opts: [0, 0.25, 0.5] },
      { key: 'الاستنشاق', label: 'الاستنشاق', rtl: true, opts: [0, 0.25, 0.5] },
      { key: 'نية الوضوء', label: 'نية الوضوء', rtl: true, opts: [0, 0.5, 1] },
      { key: 'غسل الوجه', label: 'غسل الوجه', rtl: true, opts: [0, 0.5, 1] },
      { key: 'غسل اليدين', label: 'غسل اليدين', rtl: true, opts: [0, 0.5, 1] },
      { key: 'مسح الرأس', label: 'مسح الرأس', rtl: true, opts: [0, 0.5, 1] },
      { key: 'مسح الاذنين', label: 'مسح الاذنين', rtl: true, opts: [0, 0.25, 0.5] },
      { key: 'غسل الرجلين', label: 'غسل الرجلين', rtl: true, opts: [0, 0.5, 1] },
      { key: 'التخليل', label: 'التخليل', rtl: true, opts: [0, 0.25] },
      { key: 'التيمن', label: 'التيمن', rtl: true, opts: [0, 0.25] },
      { key: 'التثليث', label: 'التثليث', rtl: true, opts: [0, 0.25, 0.5] },
      { key: 'الموالاة', label: 'الموالاة', rtl: true, opts: [0, 0.25] },
      { key: 'الترتيب', label: 'الترتيب', rtl: true, opts: [0, 0.5, 1] },
      { key: 'الدعاء بعد الوضوء', label: 'الدعاء بعد الوضوء', rtl: true, opts: [0, 0.25, 0.5] }
    ]
  };

  const SUBJECT_NAMES = Object.keys(RUBRICS);
  // Lengkapi nilai max & step tiap indikator agar default selalu sempurna
  SUBJECT_NAMES.forEach(s => {
    RUBRICS[s].forEach(item => {
      item.max = Math.max(...item.opts);
      const sorted = Array.from(new Set(item.opts)).sort((a, b) => a - b);
      let step = 0.5;
      for (let i = 1; i < sorted.length; i++) {
        const diff = Number((sorted[i] - sorted[i - 1]).toFixed(2));
        if (diff > 0 && diff < step) step = diff;
      }
      item.step = step;
    });
  });
