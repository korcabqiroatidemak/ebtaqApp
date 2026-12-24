/* E-EBTAQ Penguji - Modul Pesan Internal & Broadcast (IG DM / Messenger Style) */
'use strict';

const MSG_READ_KEY = 'eebtaq_msg_seen_ids_v1';
let msgPollTimer = null;
let activeDmPartner = null; // null = daftar inbox (mobile), string = 'SEMUA' | 'ADMIN' | 'Fashohah' | dst.

function getMsgApiUrl() {
  return (typeof state !== 'undefined' && state.apiUrl) ? state.apiUrl : DEFAULT_API_URL;
}

function getSeenMessageIds() {
  try {
    const raw = localStorage.getItem(MSG_READ_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch (e) {
    return new Set();
  }
}

function saveSeenMessageIds(setObj) {
  try {
    const arr = Array.from(setObj).slice(-300);
    localStorage.setItem(MSG_READ_KEY, JSON.stringify(arr));
  } catch (e) {}
}

function getAllRecipientsForMsg() {
  const me = state.session ? String(state.session.user || '').toUpperCase() : '';
  const base = ['ADMIN', 'Fashohah', 'Tartil', 'Gharib', 'Tajwid', 'DDH', 'SSP', 'Sholat', 'Wudhu'];
  return base.filter(x => x.toUpperCase() !== me);
}

function getContactListForDm() {
  return ['SEMUA'].concat(getAllRecipientsForMsg());
}

function getContactLabel(contact) {
  return String(contact).toUpperCase() === 'SEMUA' ? 'Semua (Broadcast)' : String(contact);
}

function getContactInitials(contact) {
  const up = String(contact || '').toUpperCase();
  if (up === 'SEMUA') return '📢';
  if (up === 'ADMIN') return 'AD';
  return String(contact).slice(0, 2).toUpperCase();
}

function getContactAvatarClass(contact) {
  const up = String(contact || '').toUpperCase();
  if (up === 'SEMUA') return 'dm-avatar is-broadcast';
  if (up === 'ADMIN') return 'dm-avatar is-admin';
  return 'dm-avatar';
}

function isMessageForMe(m) {
  if (!state.session) return false;
  const me = String(state.session.user || '').toUpperCase();
  const to = String(m.to || '').toUpperCase();
  const from = String(m.from || '').toUpperCase();
  return to === 'SEMUA' || to === me || from === me;
}

function isMessageInThread(m, partner) {
  if (!state.session || !partner) return false;
  const me = String(state.session.user || '').toUpperCase();
  const p = String(partner).toUpperCase();
  const from = String(m.from || '').toUpperCase();
  const to = String(m.to || '').toUpperCase();
  if (p === 'SEMUA') return to === 'SEMUA';
  return (from === p && to === me) || (from === me && to === p);
}

function isUnreadForMe(m, seenSet) {
  if (!state.session) return false;
  const me = String(state.session.user || '').toUpperCase();
  const from = String(m.from || '').toUpperCase();
  const to = String(m.to || '').toUpperCase();
  if (from === me) return false;
  if (to !== 'SEMUA' && to !== me) return false;
  return !seenSet.has(m.id);
}

function getThreadUnreadCount(partner, seenSet) {
  return (state.messages || []).filter(m => isMessageInThread(m, partner) && isUnreadForMe(m, seenSet)).length;
}

function formatShortTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const diffMs = Date.now() - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Baru';
    if (diffMin < 60) return diffMin + 'm';
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return diffHr + 'j';
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 7) return diffDay + 'h';
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
  } catch (e) {
    return '';
  }
}

function formatClockTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return '';
  }
}

function updateUnreadBadges(unreadCount) {
  ['home-pesan-badge', 'sidebar-pesan-badge', 'admin-card-pesan-badge'].forEach(id => {
    const el = $(id);
    if (!el) return;
    if (unreadCount > 0) {
      el.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}

function recalcUnreadBadges() {
  const seen = getSeenMessageIds();
  const unread = (state.messages || []).filter(m => isUnreadForMe(m, seen)).length;
  updateUnreadBadges(unread);
}

function markThreadSeen(partner) {
  if (!partner) return;
  const seen = getSeenMessageIds();
  let changed = false;
  (state.messages || []).forEach(m => {
    if (isMessageInThread(m, partner) && !seen.has(m.id)) {
      seen.add(m.id);
      changed = true;
    }
  });
  if (changed) saveSeenMessageIds(seen);
  recalcUnreadBadges();
}

function showMessagePopup(msg) {
  const popup = $('msg-popup');
  if (!popup) return;
  const isBcast = String(msg.to || '').toUpperCase() === 'SEMUA';
  $('msg-popup-title').textContent = (isBcast ? '📢 Broadcast dari ' : '✉️ Pesan dari ') + msg.from;
  $('msg-popup-body').textContent = msg.text;
  popup.classList.remove('hidden');

  if (navigator.vibrate) {
    try { navigator.vibrate([120, 60, 120]); } catch (e) {}
  }

  const btnOpen = $('btn-msg-popup-open');
  if (btnOpen) {
    btnOpen.onclick = () => {
      popup.classList.add('hidden');
      activeDmPartner = isBcast ? 'SEMUA' : msg.from;
      showView('pesan');
    };
  }
  const btnClose = $('btn-msg-popup-close');
  if (btnClose) {
    btnClose.onclick = () => {
      popup.classList.add('hidden');
    };
  }
}

function openDmThread(partner) {
  activeDmPartner = partner;
  markThreadSeen(partner);
  renderPesanView();
  setTimeout(() => {
    const inp = $('pesan-text');
    if (inp && window.innerWidth >= 768) inp.focus();
  }, 50);
}

function bindDmStaticEvents() {
  const bSend = $('btn-send-pesan');
  if (bSend) bSend.onclick = sendInternalMessage;

  const bRef = $('btn-refresh-pesan');
  if (bRef) bRef.onclick = () => fetchMessages(false);

  const bRefThread = $('btn-dm-refresh-thread');
  if (bRefThread) bRefThread.onclick = () => fetchMessages(false);

  const bBack = $('btn-dm-back');
  if (bBack) {
    bBack.onclick = () => {
      activeDmPartner = null;
      renderPesanView();
    };
  }

  const inp = $('pesan-text');
  if (inp) {
    inp.onkeydown = e => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendInternalMessage();
      }
    };
  }
}

function renderDmContactList() {
  const listEl = $('dm-contact-list');
  if (!listEl || !state.session) return;

  const seen = getSeenMessageIds();
  const me = String(state.session.user || '').toUpperCase();
  const contacts = getContactListForDm();

  // Urutkan kontak: pesan terbaru di atas, Broadcast selalu mudah diakses
  const enriched = contacts.map(c => {
    const threadMsgs = (state.messages || [])
      .filter(m => isMessageInThread(m, c))
      .sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
    const lastMsg = threadMsgs[0] || null;
    const unread = getThreadUnreadCount(c, seen);
    return { contact: c, lastMsg, unread };
  });

  enriched.sort((a, b) => {
    const ta = a.lastMsg ? String(a.lastMsg.time || '') : '';
    const tb = b.lastMsg ? String(b.lastMsg.time || '') : '';
    if (ta && tb) return tb.localeCompare(ta);
    if (ta) return -1;
    if (tb) return 1;
    if (a.contact === 'SEMUA') return -1;
    if (b.contact === 'SEMUA') return 1;
    return 0;
  });

  listEl.innerHTML = enriched.map(item => {
    const c = item.contact;
    const isActive = activeDmPartner && String(activeDmPartner).toUpperCase() === c.toUpperCase();
    const isBcast = c.toUpperCase() === 'SEMUA';
    let preview = isBcast ? 'Pengumuman ke semua ruang' : 'Ketuk untuk mulai chat';
    let timeText = '';
    if (item.lastMsg) {
      const prefix = String(item.lastMsg.from || '').toUpperCase() === me ? 'Anda: ' : (isBcast ? item.lastMsg.from + ': ' : '');
      const cleanTxt = String(item.lastMsg.text || '').replace(/\s+/g, ' ').trim();
      preview = prefix + (cleanTxt.length > 34 ? cleanTxt.slice(0, 34) + '…' : cleanTxt);
      timeText = formatShortTime(item.lastMsg.time);
    }
    return `<button type="button" class="dm-contact ${isActive ? 'active' : ''} ${item.unread > 0 ? 'has-unread' : ''}" data-contact="${esc(c)}">
      <div class="${getContactAvatarClass(c)}">
        <span>${esc(getContactInitials(c))}</span>
      </div>
      <div class="dm-contact-body">
        <div class="dm-contact-name">${esc(getContactLabel(c))}</div>
        <div class="dm-contact-preview">${esc(preview)}${timeText ? ' · ' + esc(timeText) : ''}</div>
      </div>
      ${item.unread > 0 ? `<span class="dm-unread-dot">${item.unread > 99 ? '99+' : item.unread}</span>` : ''}
    </button>`;
  }).join('');

  listEl.querySelectorAll('.dm-contact').forEach(btn => {
    btn.onclick = () => openDmThread(btn.dataset.contact);
  });
}

function renderDmThread() {
  const wrap = $('dm-messages');
  const titleEl = $('dm-chat-title');
  const subEl = $('dm-chat-sub');
  const avatarEl = $('dm-chat-avatar');
  const composerEl = $('dm-composer');
  const emptyEl = $('dm-empty-placeholder');
  const shell = $('dm-shell');

  if (!wrap || !state.session) return;

  if (!activeDmPartner) {
    if (shell) shell.classList.remove('thread-open');
    if (emptyEl) emptyEl.classList.remove('hidden');
    if (composerEl) composerEl.classList.add('hidden');
    wrap.classList.add('hidden');
    if (titleEl) titleEl.textContent = 'Pesan';
    if (subEl) subEl.textContent = 'Pilih kontak';
    if (avatarEl) {
      avatarEl.className = 'dm-avatar sm';
      avatarEl.innerHTML = '<span>💬</span>';
    }
    return;
  }

  if (shell) shell.classList.add('thread-open');
  if (emptyEl) emptyEl.classList.add('hidden');
  if (composerEl) composerEl.classList.remove('hidden');
  wrap.classList.remove('hidden');

  const isBcast = String(activeDmPartner).toUpperCase() === 'SEMUA';
  if (titleEl) titleEl.textContent = getContactLabel(activeDmPartner);
  if (subEl) subEl.textContent = isBcast ? 'Semua penguji & admin' : 'Koordinasi EBTAQ';
  if (avatarEl) {
    avatarEl.className = getContactAvatarClass(activeDmPartner) + ' sm';
    avatarEl.innerHTML = `<span>${esc(getContactInitials(activeDmPartner))}</span>`;
  }

  const me = String(state.session.user || '').toUpperCase();
  const isAdmin = String(state.session.level || '').toUpperCase() === 'ADMIN';
  const msgs = (state.messages || [])
    .filter(m => isMessageInThread(m, activeDmPartner))
    .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));

  if (!msgs.length) {
    wrap.innerHTML = `<div class="dm-thread-empty">
      <div class="${getContactAvatarClass(activeDmPartner)} lg"><span>${esc(getContactInitials(activeDmPartner))}</span></div>
      <div style="font-weight:700; margin-top:10px;">${esc(getContactLabel(activeDmPartner))}</div>
      <div style="font-size:12px; color:var(--muted); margin-top:4px;">Belum ada pesan. Mulai percakapan di bawah.</div>
    </div>`;
    return;
  }

  wrap.innerHTML = msgs.map(m => {
    const isMine = String(m.from || '').toUpperCase() === me;
    const canDelete = isMine || isAdmin;
    const timeStr = formatClockTime(m.time);
    const senderInitial = getContactInitials(m.from);
    const senderLabel = isBcast && !isMine ? `<div class="dm-sender-name">${esc(m.from)}</div>` : '';
    const delBtn = canDelete
      ? `<button type="button" class="dm-del-btn" data-id="${esc(m.id)}" title="Hapus pesan" aria-label="Hapus pesan">✕</button>`
      : '';

    if (isMine) {
      return `<div class="dm-row mine">
        <div class="dm-row-meta">
          ${delBtn}
          <span class="dm-time">${esc(timeStr)}</span>
        </div>
        <div class="dm-bubble mine">
          <span class="dm-text">${esc(m.text)}</span>
        </div>
      </div>`;
    }
    return `<div class="dm-row theirs">
      <div class="${getContactAvatarClass(m.from)} xs"><span>${esc(senderInitial)}</span></div>
      <div class="dm-theirs-stack">
        ${senderLabel}
        <div class="dm-bubble theirs">
          <span class="dm-text">${esc(m.text)}</span>
        </div>
      </div>
      <div class="dm-row-meta">
        <span class="dm-time">${esc(timeStr)}</span>
        ${delBtn}
      </div>
    </div>`;
  }).join('');

  wrap.querySelectorAll('.dm-del-btn').forEach(btn => {
    btn.onclick = () => deleteInternalMessage(btn.dataset.id);
  });

  // Auto-scroll ke pesan terbaru
  requestAnimationFrame(() => {
    wrap.scrollTop = wrap.scrollHeight;
  });

  markThreadSeen(activeDmPartner);
}

function renderPesanView() {
  bindDmStaticEvents();
  if (!state.session) return;

  // Pastikan partner masih valid (tidak ke diri sendiri)
  const me = String(state.session.user || '').toUpperCase();
  if (activeDmPartner && activeDmPartner.toUpperCase() === me) {
    activeDmPartner = null;
  }

  renderDmContactList();
  renderDmThread();
  recalcUnreadBadges();
}

async function fetchMessages(silent) {
  if (!state.session) return;
  try {
    const res = await fetch(getMsgApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'listMessages',
        user: state.session.user
      })
    });
    const data = await res.json();
    if (data && (data.ok || data.success) && Array.isArray(data.messages)) {
      const prevSeen = getSeenMessageIds();
      const prevIds = new Set((state.messages || []).map(m => m.id));
      state.messages = data.messages;

      const unreadList = state.messages.filter(m => isUnreadForMe(m, prevSeen));
      if (state.currentView === 'pesan') {
        renderPesanView();
      } else {
        updateUnreadBadges(unreadList.length);
        const newestNew = unreadList.find(m => !prevIds.has(m.id));
        if (newestNew && prevIds.size > 0) {
          showMessagePopup(newestNew);
        } else if (newestNew && !silent && unreadList.length > 0) {
          showMessagePopup(unreadList[unreadList.length - 1]);
        }
      }
      if (!silent) toast('Pesan diperbarui (' + state.messages.length + ')');
    } else if (!silent) {
      toast('Gagal memuat pesan: ' + ((data && data.error) || 'Periksa api-penguji.gs'));
    }
  } catch (e) {
    if (!silent) toast('Gagal terhubung ke server pesan.');
  }
}

async function sendInternalMessage() {
  if (!state.session) return;
  const to = activeDmPartner || 'SEMUA';
  const input = $('pesan-text');
  const text = input ? input.value.trim() : '';
  if (!text) {
    toast('Tulis isi pesan terlebih dahulu.');
    return;
  }
  const btn = $('btn-send-pesan');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch(getMsgApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'sendMessage',
        from: state.session.user,
        to: to,
        text: text
      })
    });
    const data = await res.json();
    if (data && (data.ok || data.success)) {
      if (input) input.value = '';
      if (data.message) {
        state.messages = (state.messages || []).concat([data.message]);
        const seen = getSeenMessageIds();
        seen.add(data.message.id);
        saveSeenMessageIds(seen);
      }
      renderPesanView();
      toast(to === 'SEMUA' ? 'Broadcast terkirim!' : 'Pesan terkirim ke ' + to);
    } else {
      toast('Gagal kirim: ' + ((data && data.error) || 'Respons tidak valid'));
    }
  } catch (e) {
    toast('Gagal mengirim pesan.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function deleteInternalMessage(msgId) {
  if (!msgId || !state.session) return;
  if (!confirm('Hapus pesan ini?')) return;
  try {
    const res = await fetch(getMsgApiUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'deleteMessage',
        id: msgId,
        requester: state.session.user
      })
    });
    const data = await res.json();
    if (data && (data.ok || data.success)) {
      state.messages = (state.messages || []).filter(m => m.id !== msgId);
      renderPesanView();
      toast('Pesan dihapus.');
    } else {
      toast('Gagal hapus: ' + ((data && data.error) || 'Periksa api-penguji.gs'));
    }
  } catch (e) {
    toast('Gagal menghubungi server untuk hapus pesan.');
  }
}

function startMessagePolling() {
  stopMessagePolling();
  fetchMessages(true);
  msgPollTimer = setInterval(() => {
    if (state.session && !document.hidden) {
      fetchMessages(true);
    }
  }, 25000);
}

function stopMessagePolling() {
  if (msgPollTimer) {
    clearInterval(msgPollTimer);
    msgPollTimer = null;
  }
}
