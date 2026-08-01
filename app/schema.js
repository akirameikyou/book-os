// schema.js
// BOOK OS Prototype 001 — record schema, IDs, hashing, auto-estimation.
// A record is the single unit of storage. Original text and AI-generated
// content are kept in clearly separated fields (see OPERATING_RULES.md #2).

export const STATUS = {
  INBOX: 'inbox',       // saved, not yet organized
  OBSERVED: 'observed', // AI-organized (Prototype 002+)
  REVIEWED: 'reviewed', // human-checked
  SELECTED: 'selected', // planned for a book/article/report (future)
  PUBLISHED: 'published',
  TRASH: 'trash',
};

// Statuses a user can move a record through in the archive UI.
export const ACTIVE_STATUSES = [STATUS.INBOX, STATUS.REVIEWED];

export const RECORD_TYPES = [
  'ai-dialogue',
  'development-log',
  'daily-report',
  'handoff',
  'research-note',
  'thought-memo',
  'note',
];

// ---- ID -------------------------------------------------------------------
// record-YYYYMMDD-NNNN  (NNNN = per-day sequence, zero padded)
export function makeId(date, sequence) {
  const d = date || new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const seq = String(sequence).padStart(4, '0');
  return `record-${y}${m}${day}-${seq}`;
}

// ---- Time -----------------------------------------------------------------
// Local ISO-8601 with timezone offset, e.g. 2026-08-01T15:30:00+09:00
export function nowIso(date) {
  const d = date || new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset(); // minutes east of UTC
  const sign = off >= 0 ? '+' : '-';
  const oh = pad(Math.floor(Math.abs(off) / 60));
  const om = pad(Math.abs(off) % 60);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` +
    `${sign}${oh}:${om}`
  );
}

// ---- Hashing --------------------------------------------------------------
// Prefer SHA-256 via SubtleCrypto (secure contexts: https / localhost).
// Fall back to a deterministic FNV-1a hash when crypto.subtle is missing.
export async function hashText(text) {
  try {
    if (globalThis.crypto && crypto.subtle && text) {
      const buf = new TextEncoder().encode(text);
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return (
        'sha256:' +
        Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      );
    }
  } catch (_) {
    // fall through
  }
  return 'fnv1a:' + fnv1a(text || '');
}

function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// ---- Auto-estimation ------------------------------------------------------
// Never blocks saving. When a field is blank we guess; guesses are marked so
// they can be overwritten later without ceremony.

export function estimateTitle(text) {
  if (!text) return '(無題)';
  const firstLine = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!firstLine) return '(無題)';
  const clean = firstLine.replace(/^#+\s*/, '').replace(/^[-*>]\s*/, '');
  return clean.length > 40 ? clean.slice(0, 40) + '…' : clean;
}

export function estimateProject(text) {
  if (!text) return 'unsorted';
  const t = text.toLowerCase();
  const known = [
    ['history-os', ['history os', 'history-os', '万次郎', 'manjiro', '歴史os']],
    ['human-os', ['human os', 'human-os', 'human os']],
    ['book-os', ['book os', 'book-os']],
    ['ryuoh', ['龍王', 'ryuoh', '道着']],
    ['research-os', ['research os', 'research-os', 'council']],
    ['senza', ['千座', 'senza', '神和座']],
  ];
  for (const [name, keys] of known) {
    if (keys.some((k) => t.includes(k.toLowerCase()) || text.includes(k))) {
      return name;
    }
  }
  return 'unsorted';
}

export function estimateRecordType(text) {
  if (!text) return 'note';
  const t = text;
  if (/引継|引き継|handoff|hand-off/i.test(t)) return 'handoff';
  if (/日報|作業報告|daily report/i.test(t)) return 'daily-report';
  if (/(^|\n)\s*(user|assistant|human|chatgpt|claude)\s*[:：]/i.test(t))
    return 'ai-dialogue';
  if (/研究|考察|research/i.test(t)) return 'research-note';
  if (/commit|diff|実装|bug|関数|function|refactor/i.test(t))
    return 'development-log';
  return 'note';
}

export function countChars(text) {
  return text ? [...text].length : 0; // code-point count (CJK safe)
}

// ---- Record factory -------------------------------------------------------
// `fields` may contain user-supplied title / project / record_type /
// record_date. Anything blank is auto-filled. Returns a fully-formed record
// (source_hash is filled in asynchronously by the caller via hashText).
export function buildRecord(text, fields = {}) {
  const created = fields.record_date ? new Date(fields.record_date) : new Date();
  const iso = nowIso(created);
  const title = (fields.title || '').trim() || estimateTitle(text);
  const project = (fields.project || '').trim() || estimateProject(text);
  const record_type =
    (fields.record_type || '').trim() || estimateRecordType(text);

  return {
    id: fields.id || null, // assigned by storage layer (needs day sequence)
    title,
    title_auto: !((fields.title || '').trim()),
    project,
    project_auto: !((fields.project || '').trim()),
    record_type,
    record_type_auto: !((fields.record_type || '').trim()),
    created_at: iso,
    updated_at: iso,
    saved_at: nowIso(new Date()),
    status: STATUS.INBOX,
    privacy: 'private',
    ai_status: 'unprocessed',
    tags: [],
    summary: '',
    decisions: [],
    open_questions: [],
    source_hash: '',
    char_count: countChars(text),
    original: text,
    revisions: [], // { at, previous } snapshots of prior original text
    ai_observation: '',
    human_review: '',
    schema_version: 1,
  };
}
