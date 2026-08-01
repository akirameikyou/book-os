// importExport.js
// JSON + Markdown export (single & bulk), full backup, and restore.
// No external libraries: bulk Markdown is packed with a minimal store-only
// ZIP writer (below) so the result drops straight into records/inbox/.

const YAML_KEYS = [
  'id',
  'title',
  'project',
  'record_type',
  'created_at',
  'updated_at',
  'status',
  'privacy',
  'ai_status',
  'tags',
  'summary',
  'decisions',
  'open_questions',
  'source_hash',
];

// ---- Markdown -------------------------------------------------------------
// YAML front-matter (--- fenced) + three clearly separated sections.
// Original text is never mixed with AI-generated content.
export function recordToMarkdown(r) {
  const fm = ['---'];
  for (const k of YAML_KEYS) {
    fm.push(`${k}: ${yamlValue(r[k])}`);
  }
  fm.push('---', '');

  const body = [
    '## Original Record',
    '',
    r.original || '',
    '',
    '## AI Observation',
    '',
    r.ai_observation ? r.ai_observation : '未処理。',
    '',
    '## Human Review',
    '',
    r.human_review ? r.human_review : '未確認。',
    '',
  ];

  return fm.join('\n') + body.join('\n');
}

function yamlValue(v) {
  if (v === undefined || v === null) return '""';
  if (Array.isArray(v)) {
    if (v.length === 0) return '[]';
    return '[' + v.map((x) => quote(String(x))).join(', ') + ']';
  }
  const s = String(v);
  if (s === '') return '""';
  // Quote when the value could confuse a YAML parser.
  if (/[:#\-\[\]{}",\n]/.test(s) || /^\s|\s$/.test(s)) return quote(s);
  return s;
}

function quote(s) {
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"';
}

// ---- Download helpers -----------------------------------------------------
function download(filename, mime, data) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRecordMarkdown(r) {
  download(`${r.id}.md`, 'text/markdown;charset=utf-8', recordToMarkdown(r));
}

export function exportRecordJSON(r) {
  download(
    `${r.id}.json`,
    'application/json;charset=utf-8',
    JSON.stringify(r, null, 2)
  );
}

export function exportAllJSON(records) {
  const stamp = fileStamp();
  download(
    `book-os-records-${stamp}.json`,
    'application/json;charset=utf-8',
    JSON.stringify(records, null, 2)
  );
}

export function exportAllMarkdownZip(records) {
  const files = records.map((r) => ({
    name: `${r.id}.md`,
    data: new TextEncoder().encode(recordToMarkdown(r)),
  }));
  const zip = zipStore(files);
  download(
    `book-os-markdown-${fileStamp()}.zip`,
    'application/zip',
    new Blob([zip], { type: 'application/zip' })
  );
}

// ---- Backup / restore -----------------------------------------------------
export function backupAll(records) {
  const payload = {
    format: 'book-os-backup',
    version: 1,
    exported_at: new Date().toISOString(),
    count: records.length,
    records,
  };
  download(
    `book-os-backup-${fileStamp()}.json`,
    'application/json;charset=utf-8',
    JSON.stringify(payload, null, 2)
  );
}

// Parse a backup or a plain records array. Returns an array of records.
export function parseBackup(jsonText) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (e) {
    throw new Error('JSONの読み込みに失敗しました: ' + e.message);
  }
  let records;
  if (Array.isArray(data)) {
    records = data;
  } else if (data && Array.isArray(data.records)) {
    records = data.records;
  } else {
    throw new Error('バックアップ形式が認識できません（records配列が見つかりません）。');
  }
  for (const r of records) {
    if (!r || typeof r.id !== 'string' || typeof r.original !== 'string') {
      throw new Error('記録の形式が不正です（id / original が必要）。');
    }
  }
  return records;
}

function fileStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
  );
}

// ===========================================================================
// Minimal store-only ZIP writer (no compression, no dependencies).
// Produces a valid .zip; each entry is stored (method 0) with a real CRC-32.
// ===========================================================================
function zipStore(files) {
  const chunks = [];
  const central = [];
  let offset = 0;
  const enc = new TextEncoder();

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const data = f.data;
    const crc = crc32(data);
    const size = data.length;

    // Local file header
    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // flags: UTF-8 filename
    lv.setUint16(8, 0, true); // method: store
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true); // compressed size
    lv.setUint32(22, size, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    local.set(nameBytes, 30);

    chunks.push(local, data);

    // Central directory header
    const cen = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // flags
    cv.setUint16(10, 0, true); // method
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk number
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    cen.set(nameBytes, 46);
    central.push(cen);

    offset += local.length + data.length;
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const centralOffset = offset;

  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, centralOffset, true);
  ev.setUint16(20, 0, true);

  const total =
    offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  for (const c of central) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(end, pos);
  return out;
}

// CRC-32 (IEEE 802.3), table built once.
let _crcTable = null;
function crc32(bytes) {
  if (!_crcTable) {
    _crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      _crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = _crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
