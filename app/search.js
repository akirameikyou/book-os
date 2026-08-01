// search.js
// Partial-match search across records. Prototype 001 covers original text,
// title and project at minimum; also scans tags / summary / decisions /
// open_questions when present. Japanese-safe (substring, case-insensitive
// for ASCII).

const FIELDS = [
  'title',
  'project',
  'record_type',
  'original',
  'summary',
];

const ARRAY_FIELDS = ['tags', 'decisions', 'open_questions'];

export function searchRecords(records, query) {
  const q = (query || '').trim();
  if (!q) return records;
  const needle = q.toLowerCase();

  return records.filter((r) => matches(r, needle));
}

function matches(r, needle) {
  for (const f of FIELDS) {
    const v = r[f];
    if (typeof v === 'string' && v.toLowerCase().includes(needle)) return true;
  }
  for (const f of ARRAY_FIELDS) {
    const arr = r[f];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (String(item).toLowerCase().includes(needle)) return true;
      }
    }
  }
  return false;
}

// Return a short snippet of the original around the first match, for the
// archive list. Falls back to the head of the text.
export function snippet(record, query, len = 90) {
  const text = record.original || '';
  const q = (query || '').trim().toLowerCase();
  if (!q) return head(text, len);
  const idx = text.toLowerCase().indexOf(q);
  if (idx < 0) return head(text, len);
  const start = Math.max(0, idx - Math.floor(len / 3));
  const raw = text.slice(start, start + len).replace(/\s+/g, ' ').trim();
  return (start > 0 ? '…' : '') + raw + (start + len < text.length ? '…' : '');
}

function head(text, len) {
  const raw = text.replace(/\s+/g, ' ').trim();
  return raw.length > len ? raw.slice(0, len) + '…' : raw;
}
