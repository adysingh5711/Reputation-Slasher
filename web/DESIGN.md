# Design system - Reputation Slasher landing page

Source of truth for `src/app/page.tsx` (and anything else on the marketing
surface). The interactive demo at `src/app/app/page.tsx` is a separate
"console" surface and keeps its own dark theme - this file governs the
landing page only. Update this file first when the design changes; the code
should always match what's written here.

## Research

Reviewed three live sites for framing, animation, and typographic patterns
(not colors/copy to lift verbatim - patterns to adapt):

- **phantom.app** - huge display type (~84px, tight tracking), one soft
  full-bleed hero card instead of a bare background, horizontal carousel of
  feature cards where each card is a *different* fill (lavender / black /
  light gray) rather than one repeated card style, pill buttons everywhere,
  small eyebrow line above the headline.
- **crossmint.com** - white base, a single accent color used sparingly (their
  green, `rgb(0,199,104)`), one accent-colored word inside an otherwise
  black-ink headline, a pill "New · ..." announcement badge, a 4-column bento
  grid of product cards (light gray fill, small mock-UI screenshot pinned at
  the card's bottom edge), a trusted-by logo strip, 12px button radius.
- **aave.com** - alternating full-bleed sections (white → black → white),
  each with its own eyebrow (icon + label), a headline that mixes plain
  sans-serif with one *italic* accent word, generous whitespace, pill CTAs
  (one solid, one tinted/ghost), a live ticking number as a liveliness
  detail, phone-mockup screenshots to make abstract product concepts
  concrete.

**Common thread across all three:** an eyebrow badge → big headline with
exactly one visually distinct "signature" word → short subtext → 1-2 pill
CTAs, then alternating full-bleed sections (not one long uniform-background
page), bento-style cards over bulleted lists, and real product detail (mock
UI, logos, numbers) instead of stock icons.

**Revision 2** - a follow-up pass studied phantom.app specifically (via
`/clone-website` in research-only mode) for structure and motion that the v1
static-grid version didn't capture: its fixed pill navbar, its link-column
footer, its click-arrow card carousel with cycling per-card fills, and its
scroll-reveal entrances. Those patterns are now adopted below (see
**Navbar**, **Footer**, **Card carousel**, **Scroll reveal**) - this
superseded the v1 "no carousel" non-goal. Colors and copy stayed ours; only
the structural/interaction/animation patterns were adapted, per the same
"adapt, don't lift" rule as the original three-site research.

## What we discarded

The old landing page was a single uniform `zinc-950` dark page with violet
buttons - visually identical to the demo console, so the two pages read as
one long screen. That theme is gone from the landing page. The demo console
keeps it (it suits a "terminal"/live-transaction feel).

The v1 redesign's eyebrow badge had a small colored dot before the label
(`● THE PROBLEM`). Revision 2 dropped the dot - plain uppercase text in the
pill reads cleaner and doesn't compete with the accent color used elsewhere.

## Tokens

| Token | Value | Notes |
|---|---|---|
| `--ink` | `#0a0a0a` | Primary text on light sections |
| `--paper` | `#fafaf9` | Light section background (not pure white - warmer, like Crossmint's off-white) |
| `--paper-raised` | `#f3f2ef` | Bento card fill on light sections |
| `--void` | `#0a0a0a` | Dark section background (bookend sections) |
| `--void-raised` | `#171717` | Card fill on dark sections |
| `--accent` | `#6d5ef8` | Single signature accent (indigo-violet, kept from the protocol's existing violet identity, tuned closer to Aave's accent) |
| `--accent-ink` | `#ffffff` | Text on accent-filled surfaces |
| `--danger` | `#ff5d5d` | Reserved for the "attack" framing only |
| `--ok` | `#00c768` | Reserved for the "fix" framing only |

Fonts: `Geist Sans` (nav, body, small text) + `Geist Mono` (code chips,
addresses) + `Space Grotesk` as `--font-display` (headlines only), all via
`next/font/google` in `layout.tsx`. Phantom mixes a huge custom display face
against small body/nav text ("somewhere big, somewhere small") - Space
Grotesk gives us that same big/small contrast without hotlinking a
competitor's proprietary web font. Utility class: `font-display` (generated
by the `--font-display` key in the `@theme inline` block in `globals.css`).

Radii: pills (`9999px`) for every button and badge. Cards use `24px`
(`rounded-3xl`) - generous, matching the softness of all three references,
not the old `rounded-2xl` used uniformly for everything including buttons.

Type scale (landing page only):
- Hero headline: `56px` mobile → `88px` desktop, weight 500-600, tracking `-0.02em`
- Section headline: `36px` → `48px`
- Body: `18px`, `text-zinc-600` on light / `text-zinc-400` on dark
- Eyebrow: `13px`, uppercase, tracked out (`0.08em`), inside a pill badge

## Component patterns

**Eyebrow badge** - small pill, 1px border, uppercase label, no leading dot
(see Revision 2 above). Sits above every section headline (hero, problem,
fix, CTA). Never skip it - it's the connective tissue between sections of
very different color.

**Signature word** - exactly one word per headline gets accent treatment
(color or italic), never a whole phrase. Overusing this flattens it.

**Alternating full-bleed sections** - the page is a stack of full-width
sections with their own background (paper / void / paper), not one
continuous canvas. Each section owns its own vertical rhythm
(`py-24`–`py-32`).

**Pill button** - solid accent (primary) or 1px-border ghost (secondary).
Never a rectangular button on the landing page.

**Navbar** (from phantom.app) - `<header>` is `fixed inset-x-0 top-0 z-50`,
centered, containing one pill (`rounded-full`, `bg-white/75`,
`backdrop-blur-md`, subtle shadow) holding: wordmark → anchor nav links
(`#problem` / `#mechanism` / `#contracts`) → GitHub link → solid dark
"Launch demo" pill. It does not shrink or restyle on scroll (Phantom's
doesn't either - its nav is `position: fixed` with a static pill, no
scroll listener). The white/75 + blur keeps it legible floating over both
`paper` and `void` sections. Section headings need enough top padding
(`pt-32`/`pt-40` on the hero) to clear the floating pill.

**Card carousel** (from phantom.app, adapted - see `CardCarousel.tsx`) -
Phantom's feature-card row is **click-driven, not scroll-driven**: a
`translateX` slide with a CSS transition (~500ms ease-out), triggered only
by prev/next arrow buttons in the section's top-right corner, never by
native horizontal scroll or drag. Cards cycle through exactly 3 fills in a
fixed rotation (Phantom: lavender / black / light-gray). We reuse that
3-cycle with our own tokens: `accent` / `void` / `paper-raised`. Each card is
`rounded-3xl`, fixed width (`min(85vw, 420px)`) so the next card visibly
peeks at the container edge, and lifts slightly on hover
(`hover:-translate-y-1`, 300ms). Arrow buttons disable (`opacity-30`) at
either end instead of wrapping. Used for both the Problem stats and the
Mechanism steps - the same component, so both sections move identically.
The mono "chip" naming a real Solidity function (`submitFeedback()`, etc.)
inside each Mechanism card is our stand-in for Crossmint's mock-UI
screenshots - real detail, not decoration.

**Scroll reveal** (from phantom.app-style entrances, see `Reveal.tsx`) -
every headline, paragraph, and card group is wrapped in a client component
that starts at `opacity-0 translate-y-6` and animates to
`opacity-100 translate-y-0` (700ms ease-out) the first time it crosses 15%
into the viewport (`IntersectionObserver`, fires once, no replay). Adjacent
elements in the same section stagger via a `delay` prop (0ms, 80ms, 160ms,
...) so a section's content arrives as a sequence, not a single flash. This
also covers the hero, which is in-viewport at load - the observer fires
immediately on mount there, so it reads as a load-in rather than a
scroll-in.

**Footer** (from phantom.app) - link columns, not a single closing line: a
brand blurb column plus 2-3 short columns of plain links (Product /
Resources / Network here), transparent background matching the section
above it (`void`), a hairline divider, then a one-line copyright row. No nav
repeat, no newsletter signup (we have no email capture to justify one).

## Page structure (top to bottom)

1. **Navbar** (fixed, floats over everything) - see Navbar pattern above.
2. **Hero** (paper) - eyebrow ("Live on Monad Testnet"), `font-display`
   headline with one accent word, subtext, two pill CTAs (Launch demo /
   Read the writeup). All four reveal in sequence on load.
3. **Problem** (void, full-bleed, `id="problem"`) - eyebrow ("The problem"),
   headline stating the attack cost, then a card carousel of the paper's
   3 findings (stat-led cards, no body chip).
4. **The fix** (paper, `id="mechanism"`) - eyebrow ("The mechanism"),
   headline, a card carousel of the 4 mechanism steps, each with a mono chip
   naming the actual Solidity function/state variable.
5. **Contracts** (`--paper-raised` strip, `id="contracts"`) - trust strip:
   3 rows, contract name + monospace address linking to Monadscan. Not a
   carousel - it's a scannable list, not a set of visually distinct cards.
6. **Closing CTA** (void, full-bleed, bookend to match Problem) - short line,
   one large pill CTA back to the demo.
7. **Footer** (void, continues the closing CTA's background) - link columns,
   see Footer pattern above.

## Non-goals

- No fabricated live/animated counters (Aave's ticking earnings number) -
  we don't have a real live feed to justify one, and a fake one would be
  dishonest for a security-focused product.
- No animation library (Framer Motion, GSAP) - the carousel is a few lines
  of `useState` + a CSS `transform` transition; the reveal is one
  `IntersectionObserver` hook. Neither needed a dependency.
- The navbar does not restyle on scroll - matching phantom.app's actual
  behavior (confirmed via computed styles: it's `position: fixed` with no
  scroll listener), not an oversight.
