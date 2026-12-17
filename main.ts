import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

// Log secret redactor: mask API keys, then emails, then card numbers,
// in that order, leaving every other byte exactly as it was.
//
// The input is valid UTF-8 and every character the patterns name is
// ASCII, so the file is handled as latin1: each byte becomes one code
// unit, multi-byte UTF-8 sequences become non-ASCII code units that no
// pattern matches (and that \b treats as non-word characters, exactly
// as it treats the decoded letters), and writing back as latin1
// reproduces every untouched byte. No UTF-8 decode/validate/encode.
//
// Pass order matters because each pass searches what the previous one
// wrote: a key inside an email is masked first and leaves no email
// behind, and a card glued to an email's last letter becomes a card
// once the email is [EMAIL] ("]" before a digit is a word boundary).

// Character-class flags for the email scanner, one byte per code unit
// (latin1 keeps every code unit under 256):
//   1 = may appear in an email local part  [A-Za-z0-9._%+-]
//   2 = may appear in an email domain      [A-Za-z0-9.-]
//   4 = ASCII letter                       [A-Za-z]
const flags = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const alnum =
    (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57);
  if (alnum || c === 46 || c === 95 || c === 37 || c === 43 || c === 45) {
    flags[c] |= 1;
  }
  if (alnum || c === 46 || c === 45) flags[c] |= 2;
  if ((c >= 97 && c <= 122) || (c >= 65 && c <= 90)) flags[c] |= 4;
}

// Equivalent to s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
// '[EMAIL]'), but anchored on '@' instead of trying the pattern at every
// position: the regex's local part has no literal prefix, so a plain
// replace rescans and backtracks through almost every word in the log.
//
// For each '@' left to right, the regex's leftmost match using it starts
// at the beginning of the maximal local-part run before it (never before
// the end of the previous match, where the search resumes), and its
// greedy domain gives back characters until a dot and two letters can
// end it — that is the rightmost dot in the domain run that has a domain
// character before it and at least two letters after it, ending after
// the whole letter run (so a@b.co1 masks to [EMAIL]1). If that '@'
// cannot match, no shorter local part with the same '@' can either, and
// the next '@' is tried with its own maximal local run, which is how
// a@b@c.io masks only b@c.io.
function maskEmails(s) {
  const n = s.length;
  let out = null;
  let cursor = 0;
  let search = 0;
  let at;
  while ((at = s.indexOf('@', search)) !== -1) {
    let start = at;
    while (start > cursor && (flags[s.charCodeAt(start - 1)] & 1)) start--;
    if (start === at) {
      search = at + 1;
      continue;
    }
    let end = at + 1;
    while (end < n && (flags[s.charCodeAt(end)] & 2)) end++;
    let matchEnd = -1;
    for (let d = end - 1; d > at + 1; d--) {
      if (s.charCodeAt(d) !== 46) continue;
      let l = d + 1;
      while (l < end && (flags[s.charCodeAt(l)] & 4)) l++;
      if (l - d >= 3) {
        matchEnd = l;
        break;
      }
    }
    if (matchEnd === -1) {
      search = at + 1;
      continue;
    }
    out =
      (out === null ? s.slice(0, start) : out + s.slice(cursor, start)) +
      '[EMAIL]';
    cursor = matchEnd;
    search = matchEnd;
  }
  return out === null ? s : out + s.slice(cursor);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inputDir)[0];
const text = readFileSync(inputDir + '/' + name, 'latin1');
// [\w-] is [A-Za-z0-9_-]; spelling the first twelve out instead of
// {12,} (like the card's \d\d\d\d instead of \d{4}) is measurably
// faster in the regex engine and matches exactly the same keys.
const masked = maskEmails(
  text.replace(
    /(?:sk|pk|mfk)_[\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-][\w-]*/g,
    '[KEY]',
  ),
).replace(/\b\d\d\d\d(?:[- ]?\d\d\d\d){3}\b/g, '[CARD]');
writeFileSync(outputDir + '/' + name.slice(0, -3) + '.out', masked, 'latin1');
