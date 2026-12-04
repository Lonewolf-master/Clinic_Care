import { ICD10 } from '../data/icd10.js';

/** ICD-10 code format (WHO): letter, two characters, optional subdivision. */
export const ICD10_FORMAT = /^[A-Z][0-9][0-9A-Z](\.[0-9A-Z]{1,4})?$/;
const IN_TEXT = /\b([A-Z][0-9][0-9A-Z](?:\.[0-9A-Z]{1,4})?)\b/g;

const entries = ICD10.map(([code, description]) => ({
  code, description, key: code.replace('.', ''), words: description.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),
}));
const byCode = new Map(entries.map((e) => [e.code, e]));

/**
 * FR-CLN-03 search, offline (bundled catalogue). Prefix match on the code (dot optional, any case)
 * or on every word of the query against the title; code matches rank first, then by code.
 */
export function searchIcd10(q, limit = 10) {
  const query = q.trim().toLowerCase();
  const codeQuery = query.replace('.', '').toUpperCase();
  const terms = query.split(/[^a-z0-9]+/).filter(Boolean);
  const scored = [];
  for (const e of entries) {
    if (codeQuery && e.key.startsWith(codeQuery)) scored.push([0, e]);
    else if (terms.length && terms.every((t) => e.words.some((w) => w.startsWith(t)))) scored.push([1, e]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].code.localeCompare(b[1].code));
  return scored.slice(0, limit).map(([, e]) => ({ code: e.code, description: e.description }));
}

export const findIcd10 = (code) => byCode.get(code) ?? null;

/** Codes written in free text (BR-CLN-01: "soapAssessment contains at least one ICD-10 code"). */
export function icd10CodesIn(text) {
  return [...new Set([...(text ?? '').matchAll(IN_TEXT)].map((m) => m[1]))];
}
