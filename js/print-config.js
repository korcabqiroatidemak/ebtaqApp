/* E-EBTAQ Penguji - Modul Pengaturan Cetak Terpusat (Kop Laporan 3 Baris) */
'use strict';

(function () {
  const STORAGE_KEY = 'ebtaq_print_config_v1';

  const DEFAULT_CONFIG = {
    periode: 'Gelombang 1–7',
    customDate: '',
    showSub: true,
    showPeriode: true,
    showTanggal: true,
    templates: {
      lembaga: {
        label: 'Data Lembaga',
        judul: 'DATA LEMBAGA - TPQ - TKQ',
        sub: 'Korcab Demak'
      },
      ekspedisi: {
        label: 'Ekspedisi Ijazah',
        judul: 'LAPORAN EKSPEDISI PENGAMBILAN IJAZAH',
        sub: 'DATA LEMBAGA - TPQ - TKQ'
      },
      peringkat: {
        label: 'Peringkat & Ulasan',
        judul: 'LAPORAN PERINGKAT & ULASAN E-EBTAQ',
        sub: 'Urutan Seri: Total → FSH → TRL → GRB → TJW → SSP → DDH → SLT → WDL'
      },
      skl: {
        label: 'SKL / Hasil Nilai',
        judul: 'SURAT KETERANGAN HASIL / NILAI EBTAQ',
        sub: 'Korcab Demak'
      }
    }
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return clone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      const cfg = clone(DEFAULT_CONFIG);
      if (typeof parsed.periode === 'string') cfg.periode = parsed.periode;
      if (typeof parsed.customDate === 'string') cfg.customDate = parsed.customDate;
      if (typeof parsed.showSub === 'boolean') cfg.showSub = parsed.showSub;
      if (typeof parsed.showPeriode === 'boolean') cfg.showPeriode = parsed.showPeriode;
      if (typeof parsed.showTanggal === 'boolean') cfg.showTanggal = parsed.showTanggal;
      if (parsed.templates && typeof parsed.templates === 'object') {
        Object.keys(cfg.templates).forEach(k => {
          const src = parsed.templates[k];
          if (src && typeof src === 'object') {
            if (typeof src.judul === 'string') cfg.templates[k].judul = src.judul;
            if (typeof src.sub === 'string') cfg.templates[k].sub = src.sub;
          }
        });
      }
      return cfg;
    } catch (_) {
      return clone(DEFAULT_CONFIG);
    }
  }

  function saveConfig(cfg) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    } catch (_) {}
  }

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateStr(cfg) {
    const manual = String(cfg.customDate || '').trim();
    if (manual) return manual;
    return 'Dicetak: ' + new Date().toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    });
  }

  function headerCss() {
    return `
  .ebq-kop { border-bottom: 2px solid #111; padding-bottom: 6px; margin-bottom: 10px; text-align: center; }
  .ebq-kop-title { font-size: 14.5px; font-weight: 800; margin: 0 0 2px; letter-spacing: 0.3px; text-transform: uppercase; color: #111; }
  .ebq-kop-sub { font-size: 10px; color: #333; margin: 0 0 4px; }
  .ebq-kop-meta { display: flex; justify-content: space-between; align-items: center; gap: 12px; font-size: 9.8px; color: #111; margin-top: 4px; }
  .ebq-kop-left { text-align: left; font-weight: 700; }
  .ebq-kop-right { text-align: right; margin-left: auto; }`;
  }

  /**
   * Render kop laporan 3 baris:
   * Baris 1 (tengah): Judul
   * Baris 2 (tengah): Subjudul (opsional)
   * Baris 3 (kiri-kanan): Periode (kiri) | Tanggal cetak (kanan)
   */
  function renderHeader(key, overrides) {
    const cfg = loadConfig();
    const tpl = cfg.templates[key] || cfg.templates.lembaga;
    const ov = overrides || {};

    const judul = (ov.judul != null && ov.judul !== '') ? ov.judul : tpl.judul;
    const sub = (ov.sub != null) ? ov.sub : tpl.sub;
    const periode = (ov.periode != null && ov.periode !== '') ? ov.periode : cfg.periode;
    const tanggal = (ov.tanggal != null && ov.tanggal !== '') ? ov.tanggal : formatDateStr(cfg);

    const showSub = cfg.showSub && String(sub || '').trim() !== '';
    const showPeriode = cfg.showPeriode && String(periode || '').trim() !== '';
    const showTanggal = cfg.showTanggal && String(tanggal || '').trim() !== '';

    const metaRow = (showPeriode || showTanggal)
      ? `<div class="ebq-kop-meta"><div class="ebq-kop-left">${showPeriode ? escHtml(periode) : ''}</div><div class="ebq-kop-right">${showTanggal ? escHtml(tanggal) : ''}</div></div>`
      : '';

    return `<div class="ebq-kop">
    <h1 class="ebq-kop-title">${escHtml(judul)}</h1>
    ${showSub ? `<div class="ebq-kop-sub">${escHtml(sub)}</div>` : ''}
    ${metaRow}
  </div>`;
  }

  function initPrintConfigUI() {
    const sel = document.getElementById('pc-tpl-select');
    const inpPeriode = document.getElementById('pc-periode');
    const inpDate = document.getElementById('pc-custom-date');
    const chkSub = document.getElementById('pc-show-sub');
    const chkPer = document.getElementById('pc-show-periode');
    const chkTgl = document.getElementById('pc-show-tanggal');
    const inpJudul = document.getElementById('pc-judul');
    const inpSub = document.getElementById('pc-sub');
    const preview = document.getElementById('pc-preview');
    const btnSave = document.getElementById('btn-pc-save');
    const btnReset = document.getElementById('btn-pc-reset');
    if (!sel || !inpJudul || !inpSub) return;

    let draft = loadConfig();

    const syncDraftFromCommon = () => {
      draft.periode = inpPeriode ? inpPeriode.value : draft.periode;
      draft.customDate = inpDate ? inpDate.value : draft.customDate;
      draft.showSub = chkSub ? !!chkSub.checked : draft.showSub;
      draft.showPeriode = chkPer ? !!chkPer.checked : draft.showPeriode;
      draft.showTanggal = chkTgl ? !!chkTgl.checked : draft.showTanggal;
    };

    const syncTemplateInputs = () => {
      const k = sel.value || 'lembaga';
      const tpl = draft.templates[k] || draft.templates.lembaga;
      inpJudul.value = tpl.judul || '';
      inpSub.value = tpl.sub || '';
    };

    const renderPreview = () => {
      if (!preview) return;
      const k = sel.value || 'lembaga';
      const tpl = draft.templates[k] || draft.templates.lembaga;
      const tanggal = String(draft.customDate || '').trim() || ('Dicetak: ' + new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      }));
      const showSub = draft.showSub && String(tpl.sub || '').trim() !== '';
      const showPer = draft.showPeriode && String(draft.periode || '').trim() !== '';
      const showTgl = draft.showTanggal && String(tanggal || '').trim() !== '';
      preview.innerHTML = `<div style="background:#fff; color:#111; padding:10px 12px; border-radius:8px; border:1px solid #cbd5e1; font-family:Arial,Helvetica,sans-serif;">
        <div style="border-bottom:2px solid #111; padding-bottom:6px; text-align:center;">
          <div style="font-size:13px; font-weight:800; text-transform:uppercase;">${escHtml(tpl.judul || '(Judul kosong)')}</div>
          ${showSub ? `<div style="font-size:10px; color:#333; margin-top:2px;">${escHtml(tpl.sub)}</div>` : ''}
          ${(showPer || showTgl) ? `<div style="display:flex; justify-content:space-between; font-size:9.5px; margin-top:4px; gap:8px;"><span style="font-weight:700;">${showPer ? escHtml(draft.periode) : ''}</span><span>${showTgl ? escHtml(tanggal) : ''}</span></div>` : ''}
        </div>
      </div>`;
    };

    const hydrateAll = () => {
      if (inpPeriode) inpPeriode.value = draft.periode || '';
      if (inpDate) inpDate.value = draft.customDate || '';
      if (chkSub) chkSub.checked = !!draft.showSub;
      if (chkPer) chkPer.checked = !!draft.showPeriode;
      if (chkTgl) chkTgl.checked = !!draft.showTanggal;
      syncTemplateInputs();
      renderPreview();
    };

    sel.addEventListener('change', () => {
      syncTemplateInputs();
      renderPreview();
    });
    [inpPeriode, inpDate].forEach(el => {
      el?.addEventListener('input', () => { syncDraftFromCommon(); renderPreview(); });
    });
    [chkSub, chkPer, chkTgl].forEach(el => {
      el?.addEventListener('change', () => { syncDraftFromCommon(); renderPreview(); });
    });
    inpJudul.addEventListener('input', () => {
      const k = sel.value || 'lembaga';
      draft.templates[k].judul = inpJudul.value;
      renderPreview();
    });
    inpSub.addEventListener('input', () => {
      const k = sel.value || 'lembaga';
      draft.templates[k].sub = inpSub.value;
      renderPreview();
    });
    btnSave?.addEventListener('click', () => {
      syncDraftFromCommon();
      saveConfig(draft);
      if (typeof toast === 'function') toast('Pengaturan cetak disimpan.');
    });
    btnReset?.addEventListener('click', () => {
      draft = clone(DEFAULT_CONFIG);
      saveConfig(draft);
      hydrateAll();
      if (typeof toast === 'function') toast('Pengaturan cetak dikembalikan ke default.');
    });

    hydrateAll();
  }

  window.EbtaqPrint = {
    loadConfig,
    saveConfig,
    renderHeader,
    headerCss,
    initUI: initPrintConfigUI
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPrintConfigUI);
  } else {
    initPrintConfigUI();
  }
})();
