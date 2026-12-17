# Fastest Log Secret Redactor: Mask PII & Keys

[![make.fun competition](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![make.fun rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/lerrboyy/log-secret-redactor/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![make.fun reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/lerrboyy/log-secret-redactor/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Entry for the make.fun bounty "Fastest Log Secret Redactor: Mask PII &
Keys": replace API keys with `[KEY]`, then email addresses with
`[EMAIL]`, then 16-digit card sequences with `[CARD]`, in that order,
leaving every other byte untouched. Least CPU time wins.

## How it works

- The whole log is read and written as latin1. The input is valid UTF-8
  and every character the patterns name is ASCII, so each byte maps to
  one code unit, multi-byte sequences become non-ASCII code units that
  nothing matches (and that `\b` treats as non-word, exactly as it
  treats the decoded letters), and untouched bytes round-trip exactly —
  CRLF endings, a missing final newline and non-ASCII text included.
  No UTF-8 decoding, validation or re-encoding is paid for.
- Keys and cards use the brief's patterns as native regex replaces
  (the card pattern with its groups unrolled, which the regex engine
  runs faster than the counted repetition).
- Emails are the expensive pass as a regex: the local part has no
  literal prefix, so `replace` tries and backtracks through almost
  every word in the log. Instead the scanner anchors on `@` with
  `indexOf`, expands left over the maximal local-part run (never past
  the previous match, where the regex search would resume) and picks
  the rightmost dot in the domain run that has a domain character
  before it and at least two letters after it — exactly where the
  greedy domain pattern gives back characters to. That reproduces the
  regex's leftmost-match behaviour on the tricky cases (`a@b.co1` →
  `[EMAIL]1`, `a@b.com.x@y.org` → `[EMAIL][EMAIL]`, `a@b@c.io` masks
  only `b@c.io`) while touching each character a constant number of
  times. A 256-entry flag table classifies local-part, domain and
  letter characters.
- The three passes stay separate and in order, because each searches
  what the previous one wrote: a key inside an email leaves no email
  behind, and a card glued to an email's last letter becomes a card
  once the email is `[EMAIL]`.

Verified byte-for-byte against all kit examples, targeted edge cases
(keys inside words, short/uppercase keys, near-miss emails and cards,
IPs and UUIDs left alone, non-ASCII next to matches, CRLF, empty
input) and 600 fuzz cases against the brief's three literal regex
replaces. On the 1.8 MB practice log the masking itself takes roughly
8 ms in-process locally, against roughly 70–95 ms for the plain
three-regex latin1 version (the email regex alone is most of that).

## Run

```sh
MAKEFUN_INPUT_DIR=/input MAKEFUN_OUTPUT_DIR=/output node main.ts
```

Reads the single `<id>.in` file in the input directory and writes
`<id>.out` in the output directory. Node.js 22, standard library only.

## License

MIT
