// main.js
// UI controller for BOOK OS. Wires the three views (capture / archive /
// detail) to the storage, search and export modules. Keeps the required
// action set minimal: paste → save.

import {
  STATUS,
  RECORD_TYPES,
  buildRecord,
  hashText,
  nowIso,
  estimateTitle,
  estimateProject,
  estimateRecordType,
  countChars,
} from './schema.js';
import {
  openDB,
  saveNew,
  putRecord,
  getRecord,
  getAll,
  hardDelete,
  estimateUsage,
} from './storage.js';
import { searchRecords, snippet } from './search.js';
import {
  recordToMarkdown,
  exportRecordMarkdown,
  exportRecordJSON,
  exportAllJSON,
  exportAllMarkdownZip,
  backupAll,
  parseBackup,
} from './importExport.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

let currentQuery = '';
let currentDetailId = null;

// ---- boot -----------------------------------------------------------------
init().catch((e) => {
  showToast('初期化に失敗しました: ' + e.message, true);
  console.error(e);
});

async function init() {
  // Fill datalist for record types.
  $('#type-list').innerHTML = RECORD_TYPES.map((t) => `<option value="${t}">`).join('');

  await openDB(); // surfaces DB errors early
  wireNav();
  wireCapture();
  wireArchive();

  await refreshRecent();
  route('capture');
}

// ---- navigation -----------------------------------------------------------
function wireNav() {
  $$('[data-nav]').forEach((el) => {
    const go = () => route(el.dataset.nav);
    el.addEventListener('click', go);
    if (el.tabIndex >= 0) {
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); }
      });
    }
  });
}

function route(view) {
  $$('.view').forEach((v) => v.classList.remove('is-active'));
  $(`#view-${view}`).classList.add('is-active');
  $$('.nav-btn').forEach((b) =>
    b.classList.toggle('is-active', b.dataset.nav === view)
  );
  if (view === 'archive') refreshArchive();
  if (view === 'capture') { refreshRecent(); $('#capture-text').focus(); }
  window.scrollTo(0, 0);
}

// ---- capture --------------------------------------------------------------
function wireCapture() {
  $('#btn-save').addEventListener('click', onSave);
  // Ctrl/Cmd+Enter saves.
  $('#capture-text').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onSave(); }
  });
}

async function onSave() {
  const text = $('#capture-text').value;
  const status = $('#save-status');
  if (!text.trim()) {
    status.textContent = '原文が空です。';
    status.className = 'save-status err';
    return;
  }
  const btn = $('#btn-save');
  btn.disabled = true;
  status.textContent = '保存中…';
  status.className = 'save-status';

  try {
    const fields = {
      title: $('#f-title').value,
      project: $('#f-project').value,
      record_type: $('#f-type').value,
      record_date: $('#f-date').value || null,
    };
    const record = buildRecord(text, fields);
    record.source_hash = await hashText(text);
    const saved = await saveNew(record);

    // Clear the form only after a confirmed success.
    $('#capture-text').value = '';
    $('#f-title').value = '';
    $('#f-project').value = '';
    $('#f-type').value = '';
    $('#f-date').value = '';

    status.innerHTML = `保存しました： <strong>${escapeHtml(saved.id)}</strong>`;
    status.className = 'save-status ok';
    await refreshRecent();
  } catch (e) {
    // Never swallow a save failure.
    status.textContent = '保存に失敗しました: ' + e.message;
    status.className = 'save-status err';
    showToast('保存失敗: ' + e.message, true);
    console.error(e);
  } finally {
    btn.disabled = false;
  }
}

async function refreshRecent() {
  try {
    const all = (await getAll())
      .filter((r) => r.status !== STATUS.TRASH)
      .sort(byNewest)
      .slice(0, 5);
    const ul = $('#recent-list');
    ul.innerHTML = '';
    if (all.length === 0) {
      ul.innerHTML = '<li class="empty">まだ記録がありません。</li>';
      return;
    }
    all.forEach((r) => ul.appendChild(recordListItem(r, '')));
  } catch (e) {
    showToast('一覧の読み込みに失敗: ' + e.message, true);
  }
}

// ---- archive & search -----------------------------------------------------
function wireArchive() {
  $('#search-input').addEventListener('input', (e) => {
    currentQuery = e.target.value;
    refreshArchive();
  });
  $('#show-trash').addEventListener('change', refreshArchive);
  $('#btn-export-all-json').addEventListener('click', async () => {
    const recs = await visibleRecords();
    if (!guardEmpty(recs)) return;
    exportAllJSON(recs);
  });
  $('#btn-export-all-md').addEventListener('click', async () => {
    const recs = await visibleRecords();
    if (!guardEmpty(recs)) return;
    exportAllMarkdownZip(recs);
  });
  $('#btn-backup').addEventListener('click', async () => {
    const recs = await getAll(); // backup includes trash — everything
    if (!guardEmpty(recs)) return;
    backupAll(recs);
    showToast(`バックアップを書き出しました（${recs.length}件）。`);
  });
  $('#btn-restore').addEventListener('click', () => $('#restore-file').click());
  $('#restore-file').addEventListener('change', onRestore);
}

function guardEmpty(recs) {
  if (!recs || recs.length === 0) { showToast('対象の記録がありません。'); return false; }
  return true;
}

async function visibleRecords() {
  const showTrash = $('#show-trash').checked;
  let all = await getAll();
  all = showTrash
    ? all.filter((r) => r.status === STATUS.TRASH)
    : all.filter((r) => r.status !== STATUS.TRASH);
  return searchRecords(all, currentQuery).sort(byNewest);
}

async function refreshArchive() {
  try {
    const recs = await visibleRecords();
    const ul = $('#archive-list');
    ul.innerHTML = '';
    $('#archive-count').textContent =
      recs.length + '件' + (currentQuery ? `（「${currentQuery}」）` : '');
    if (recs.length === 0) {
      ul.innerHTML = '<li class="empty">該当する記録がありません。</li>';
      return;
    }
    recs.forEach((r) => ul.appendChild(recordListItem(r, currentQuery)));
  } catch (e) {
    showToast('一覧の読み込みに失敗: ' + e.message, true);
  }
}

async function onRestore(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const text = await file.text();
    const records = parseBackup(text);
    const existing = await getAll();
    const existingIds = new Set(existing.map((r) => r.id));
    const dupes = records.filter((r) => existingIds.has(r.id)).length;
    const ok = confirm(
      `復元: ${records.length}件を読み込みます。` +
        (dupes ? `\nうち${dupes}件は既存IDと重複し、上書きされます。` : '') +
        '\n続けますか？'
    );
    if (!ok) return;
    let n = 0;
    for (const r of records) { await putRecord(r); n++; }
    showToast(`復元しました（${n}件）。`);
    await refreshRecent();
    refreshArchive();
  } catch (err) {
    showToast('復元に失敗: ' + err.message, true);
    console.error(err);
  }
}

// ---- detail ---------------------------------------------------------------
async function openDetail(id) {
  currentDetailId = id;
  const r = await getRecord(id);
  if (!r) { showToast('記録が見つかりません。'); return; }
  route('detail');
  renderDetail(r);
}

function renderDetail(r) {
  const body = $('#detail-body');
  const trashed = r.status === STATUS.TRASH;
  body.innerHTML = `
    <div class="detail-head">
      <h2 class="detail-title">${escapeHtml(r.title)}${r.title_auto ? autoTag() : ''}</h2>
      <div class="detail-meta">
        <span><b>ID</b> ${escapeHtml(r.id)}</span>
        <span><b>プロジェクト</b> ${escapeHtml(r.project)}${r.project_auto ? autoTag() : ''}</span>
        <span><b>記録種別</b> ${escapeHtml(r.record_type)}${r.record_type_auto ? autoTag() : ''}</span>
        <span><b>状態</b> ${statusLabel(r.status)}</span>
        <span><b>公開範囲</b> ${escapeHtml(r.privacy)}</span>
        <span><b>AI整理</b> ${escapeHtml(r.ai_status)}</span>
        <span><b>文字数</b> ${r.char_count}</span>
        <span><b>作成</b> ${escapeHtml(r.created_at)}</span>
        <span><b>更新</b> ${escapeHtml(r.updated_at)}</span>
        <span class="hash"><b>原文ハッシュ</b> ${escapeHtml(r.source_hash || '(なし)')}</span>
      </div>
    </div>

    <div class="detail-actions">
      <button class="btn" id="d-md">Markdown書き出し</button>
      <button class="btn" id="d-json">JSON書き出し</button>
      ${
        trashed
          ? `<button class="btn" id="d-restore">Trashから戻す</button>
             <button class="btn btn-danger" id="d-purge">完全に削除</button>`
          : `<button class="btn" id="d-review">${
              r.status === STATUS.REVIEWED ? 'INBOXへ戻す' : '確認済みにする'
            }</button>
             <button class="btn btn-danger" id="d-trash">Trashへ移動</button>`
      }
    </div>

    <h3 class="section-h">Original Record（原文）</h3>
    <textarea id="d-original" class="detail-original" spellcheck="false">${escapeHtml(r.original)}</textarea>
    <div class="detail-edit-row">
      <button class="btn" id="d-save-original">原文の変更を保存</button>
      <span class="hint">保存前に確認します。変更前の原文は履歴として残ります。</span>
    </div>
    ${
      r.revisions && r.revisions.length
        ? `<details class="revisions"><summary>変更履歴（${r.revisions.length}）</summary>${r.revisions
            .map(
              (rev) =>
                `<div class="rev"><div class="rev-at">${escapeHtml(rev.at)}</div><pre>${escapeHtml(
                  rev.previous
                )}</pre></div>`
            )
            .join('')}</details>`
        : ''
    }

    <h3 class="section-h">AI Observation</h3>
    <div class="section-note">${r.ai_observation ? escapeHtml(r.ai_observation) : '未処理。（Prototype 002以降でClaude Codeが生成）'}</div>

    <h3 class="section-h">Human Review</h3>
    <div class="section-note">${r.human_review ? escapeHtml(r.human_review) : '未確認。'}</div>
  `;

  $('#d-md').onclick = () => exportRecordMarkdown(r);
  $('#d-json').onclick = () => exportRecordJSON(r);
  $('#d-save-original').onclick = () => saveEditedOriginal(r.id);

  if (trashed) {
    $('#d-restore').onclick = () => changeStatus(r.id, STATUS.INBOX);
    $('#d-purge').onclick = () => purge(r.id);
  } else {
    $('#d-review').onclick = () =>
      changeStatus(r.id, r.status === STATUS.REVIEWED ? STATUS.INBOX : STATUS.REVIEWED);
    $('#d-trash').onclick = () => toTrash(r.id);
  }
}

async function saveEditedOriginal(id) {
  const r = await getRecord(id);
  if (!r) return;
  const next = $('#d-original').value;
  if (next === r.original) { showToast('変更はありません。'); return; }
  if (!confirm('原文を上書きします。変更前の原文は履歴に残ります。よろしいですか？')) return;
  try {
    r.revisions = r.revisions || [];
    r.revisions.unshift({ at: nowIso(new Date()), previous: r.original });
    r.original = next;
    r.char_count = countChars(next);
    r.updated_at = nowIso(new Date());
    r.source_hash = await hashText(next);
    await putRecord(r);
    showToast('原文を更新しました。');
    renderDetail(r);
  } catch (e) {
    showToast('更新に失敗: ' + e.message, true);
  }
}

async function changeStatus(id, status) {
  const r = await getRecord(id);
  if (!r) return;
  r.status = status;
  r.updated_at = nowIso(new Date());
  await putRecord(r);
  showToast('状態を更新しました：' + statusLabel(status));
  renderDetail(r);
}

async function toTrash(id) {
  if (!confirm('この記録をTrashへ移動します。よろしいですか？')) return;
  await changeStatus(id, STATUS.TRASH);
}

async function purge(id) {
  if (!confirm('完全に削除します。この操作は取り消せません。よろしいですか？')) return;
  try {
    await hardDelete(id);
    showToast('完全に削除しました。');
    route('archive');
  } catch (e) {
    showToast('削除に失敗: ' + e.message, true);
  }
}

// ---- shared render helpers ------------------------------------------------
function recordListItem(r, query) {
  const li = document.createElement('li');
  li.className = 'record-item';
  li.tabIndex = 0;
  li.innerHTML = `
    <div class="ri-main">
      <div class="ri-title">${escapeHtml(r.title)}${r.title_auto ? autoTag() : ''}</div>
      <div class="ri-snippet">${escapeHtml(snippet(r, query))}</div>
    </div>
    <div class="ri-meta">
      <span class="ri-date">${escapeHtml(dateOnly(r.created_at))}</span>
      <span class="ri-project">${escapeHtml(r.project)}</span>
      <span class="ri-type">${escapeHtml(r.record_type)}</span>
      <span class="ri-chars">${r.char_count}字</span>
      <span class="ri-status">${statusLabel(r.status)}</span>
    </div>`;
  const open = () => openDetail(r.id);
  li.addEventListener('click', open);
  li.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') open();
  });
  return li;
}

function statusLabel(s) {
  return (
    {
      [STATUS.INBOX]: 'INBOX',
      [STATUS.OBSERVED]: 'OBSERVED',
      [STATUS.REVIEWED]: 'REVIEWED',
      [STATUS.SELECTED]: 'SELECTED',
      [STATUS.PUBLISHED]: 'PUBLISHED',
      [STATUS.TRASH]: 'TRASH',
    }[s] || s
  );
}

function autoTag() {
  return ' <span class="auto-tag" title="自動生成（後で編集可）">auto</span>';
}

function byNewest(a, b) {
  return (b.saved_at || b.created_at).localeCompare(a.saved_at || a.created_at);
}

function dateOnly(iso) {
  return (iso || '').slice(0, 10);
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let toastTimer = null;
function showToast(msg, isError) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast is-show' + (isError ? ' is-error' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 4000);
}
