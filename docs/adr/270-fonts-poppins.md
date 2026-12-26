# ADR-270 · Fonts: Poppins

- Status: Accepted (owner asked for Poppins on 26 Dec 2026)
- Date: 2026-12-26
- Supersedes: ADR-127 (IBM Plex Serif and IBM Plex Sans)
- Related: DEC-01

## Decision

- **Headings and interface text both use Poppins**, loaded through `next/font/google` and self-hosted at build, as before. Noto Sans Tamil stays as the non-preloaded Tamil fallback.
- **Weights 400, 500, 600 and 700, normal and italic.** The family is static, so each weight is its own file.
- **The two tokens stay.** `--font-display` and `--font-ui` both start with Poppins, so a later heading font is a one-line change.

## Consequences

- **Text is wider.** Poppins sets wider than Plex, so lines may wrap differently. The 390 px sideways-scroll check is the one to watch.
- **Up to eight font files** for Latin text. LCP is not yet measured with them.
- **The written design is brought in line** (`docs/ux/final-ux/` and the requirements).
