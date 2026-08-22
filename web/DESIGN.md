# Design system - Reputation Slasher

Source of truth for `src/app/page.tsx` (landing) and `src/app/app/page.tsx`
(demo console) - both share one system. Update this file when the design
changes; the code should always match what's written here.

**Inspiration:** phantom.app (huge display type, one gradient/video hero
panel, click-and-scroll card carousels with a per-carousel 3-color cycle,
scroll-crossfaded page background), crossmint.com (one sparing accent color,
bento cards), aave.com (pill CTAs, one signature word per headline). Adapted
patterns, not colors/copy.

## Tokens

| Token | Value | Notes |
|---|---|---|
| `--ink` | `#0a0a0a` | Body/heading text; also the hover fill for primary buttons |
| `--paper` | `#fafaf9` | Page background |
| `--paper-raised` | `#f3f2ef` | Card fill (neutral cards, one of the 3 carousel fills) |
| `--accent` | `#6d5ef8` | Primary brand color - default fill for every primary button |
| `--accent-ink` | `#ffffff` | Text on accent-filled surfaces |
| Dark zone | `#1d1730` | Crossfade target for the Problem/Closing-CTA/Footer sections (see Background crossfade) |
| Danger (sparing) | `red-200`/`red-600` ghost | The one reserved semantic color - attack/adversarial actions and the `Slashed` status only |

Primary buttons: **accent fill, ink on hover** (`bg-[#6d5ef8]
hover:bg-[#0a0a0a]`). No other page-region background besides `--paper` -
color lives in cards, the nav, and buttons, never a static per-section
`background` CSS rule (that reads as a hard seam/box, not a design choice).

Fonts: `Geist Sans` (body/nav/small text) + `Geist Mono` (code chips,
addresses) + `Space Grotesk` as `--font-display` (headlines and both pages'
`<h1>` only - utility class `font-display`), via `next/font/google`.

Radii: pills (`9999px`) for every button/badge. Cards `rounded-3xl`. `/app`
inputs `rounded-xl`, feedback rows `rounded-2xl`.

Type scale (landing): hero `56px`→`88px/96px` weight 500-600 tracking
`-0.02em`; section headline `36px`→`48px`; body `18px` `text-zinc-600`;
eyebrow `13px` uppercase tracked `0.08em` in a pill.

## Component patterns

**Eyebrow badge** - small pill, 1px border, uppercase label, no icon/dot.
`dark` variant (`border-white/15 text-zinc-400`) for dark-zone sections.

**Signature word** - exactly one word per headline gets accent treatment
(color or italic), never a whole phrase.

**Pill button** - solid accent/ink-hover (primary) or 1px-border ghost
(secondary). Never rectangular on the landing page.

**Navbar** (`Nav.tsx`) - fixed, centered, **one element that morphs**
(not several boxed chips):
- Top of page (`scrollY ≤ 40`): `border-transparent bg-transparent
  rounded-none`, `max-w-5xl` - no bounding box at all, just the
  wordmark/links/CTA floating on the page.
- Scrolled (`scrollY > 40`): `rounded-full border-black/[0.06]
  bg-white/70 backdrop-blur-2xl shadow-[...]`, `max-w-2xl` - one glass pill.
- One `transition-[margin,max-width,border-radius,border-color,
  background-color,padding,box-shadow,backdrop-filter] duration-500
  ease-[cubic-bezier(0.16,1,0.3,1)]` drives the whole morph. Reference
  implementation: `~/Dev/Web2/Innernode/src/components/SiteNav.tsx`.

**Card carousel** (`CardCarousel.tsx`) - a genuine `overflow-x-auto`
scroll container (`snap-x snap-mandatory`, scrollbar hidden); trackpad/
touch/drag all work natively. Prev/next arrows call `scrollBy` and derive
their disabled state from a `scroll` listener - they're a convenience on
top of native scroll, not the only way to move. No border on arrow buttons
ever: disabled = transparent + `opacity-40`; enabled = solid filled
light-tint circle (`bg-[#6d5ef8]/15`, or `bg-white/15` via the `dark` prop
in dark-zone sections). The whole arrow row hides itself
(`canScroll = !(atStart && atEnd)`) when every card already fits.

Cards: `min-w-[260px] max-w-[420px] flex-1` (not a fixed width) - when a
row's minimums fit the container, flexbox grows them to fill it evenly with
no cropped edge; when they don't, the row genuinely overflows. Track uses
`[justify-content:safe_center]` (raw arbitrary-property syntax - Tailwind's
`justify-[safe_center]` utility silently emits no CSS at all, verify in the
built output if this ever changes) - **plain `justify-center` is wrong
here**: centering an overflowing flex row makes browsers clip the start-side
overflow entirely (unreachable by scroll, not just visually cut), which
strands the leftmost card on narrow screens. `safe` centers only when it
won't strand content, falling back to normal start-alignment otherwise.
The carousel wrapper bleeds full-width (`w-screen ml-[calc(50%-50vw)]
mr-[calc(50%-50vw)]`) so an overflow crop lands at the true viewport edge,
not an arbitrary interior column boundary.

Each card: `rounded-3xl`, `min-h-[220px]`, `relative overflow-hidden`,
two-tone `bg-gradient-to-br` fill (not flat - flat reads cheap), a
`noise.png` overlay (`absolute inset-0 opacity-[0.07] mix-blend-overlay`,
tiled 300px, needs the card's own `overflow-hidden` to clip to the rounded
corners; content needs `relative z-10` to paint above it). Hover:
`-translate-y-2 hover:shadow-xl`; track needs `pt-2 pb-6` so the lift has
room to render. Two palettes, same brand hue, different weighting:
`PALETTE_BOLD` (accent/black/paper-raised, Problem) and `PALETTE_COOL`
(light accent tint/deep accent/paper-raised, Mechanism) - this per-carousel
color cycling (not a page-background change) is phantom.app's actual
"color varies by section" mechanism.

**Scroll reveal** (`Reveal.tsx`) - starts `opacity-0 translate-y-6`,
animates to `opacity-100 translate-y-0` (700ms ease-out) the first time it
crosses 15% into the viewport (`IntersectionObserver`, fires once). Stagger
via a `delay` prop. Covers the hero too (fires on mount there).

**Whole-page background crossfade** (`ScrollTheme.tsx`) - wraps the entire
page body in one `<div>` with inline `backgroundColor` + `transition-colors
duration-500`. An `IntersectionObserver` with `rootMargin: "-50% 0px -50%
0px"` and `threshold: 0` pins a single trigger line at the viewport's
vertical center; whichever `[data-bg="<color>"]` section currently contains
that line writes its color to the wrapper. (Do not compare
`intersectionRatio` across multiple thresholds instead - two adjacent
sections can have close, both-changing ratios near a boundary, which
flickers.) This is a direct port of phantom.app's own mechanism (confirmed:
`<html>`'s `background-color` itself crossfades there, `transition:
background-color 0.4s`, driven by scroll position - not a static
per-section CSS background). Current zones in `page.tsx`: `--paper` (Hero,
Mechanism, Contracts) and the dark zone `#1d1730` (Problem, Closing CTA,
Footer - Footer shares the CTA's zone so the page doesn't flash light right
before the end). Each dark-zone section sets its own light-on-dark text;
the crossfade only ever touches the shared canvas.

**Footer** - link columns (brand blurb + Product/Resources/Network), same
background as the rest of the page, separated by a `border-t border-black/5`
hairline only. No newsletter signup.

**Step rail** (`/app` only) - a numbered circular badge (`bg-[#6d5ef8]
text-white`) per step, connected by a `w-px bg-black/10` vertical line,
content in a `rounded-3xl` card to the right.

**Inline hints** (`/app` only, `Hint` component) - `text-xs text-zinc-500`
under a field/button group, sourced from the README's step-by-step
walkthrough (what a field means, a button's actual on-chain effect, a
value's scale, what happens to a stake).

## Page structure - landing (top to bottom)

Every section sits on the same `--paper`/dark-zone crossfade canvas - none
have their own static background. The one inset color zone is the Hero
panel (below); nothing else gets one.

1. **Navbar** (fixed, floats over everything).
2. **Hero** - a `rounded-[32px]` gradient panel (`from-[#8b7ffa]
   via-[#6d5ef8] to-[#0a0a0a]`, standing in for phantom.app's video, inset
   from the viewport, spans the content column) holding: eyebrow, white
   headline with one italic word, white/75 subtext, two pill CTAs (white
   solid / white ghost). All reveal in sequence on load.
3. **Problem** (`id="problem"`, dark zone) - eyebrow, headline, a card
   carousel of the paper's 3 findings (`PALETTE_BOLD`, `dark` arrows).
4. **The fix** (`id="mechanism"`, paper) - eyebrow, headline, a card
   carousel of the 4 mechanism steps (`PALETTE_COOL`), each with a mono
   chip naming the real Solidity function/state variable.
5. **Contracts** (`id="contracts"`, paper) - a bounded `rounded-3xl
   bg-[#f3f2ef]` card (not a full-width strip): 3 rows, contract name +
   monospace address linking to Monadscan.
6. **Closing CTA** (dark zone) - short line, one large pill CTA.
7. **Footer** (dark zone) - link columns.

## `/app` (demo console)

Same `--paper`/`--ink`/`--accent` system and `font-display` as the landing
page, wired into a numbered step rail (Register → Replay the attack → The
fix → Session log → Recent on-chain activity) with inline `Hint`s.

Palette is deliberately narrow - ink + paper + paper-raised + accent purple
(+ shades) + **one** muted red, matching the landing page's discipline
rather than a separate wider one:
- All step cards share the same neutral fill (`border-black/10
  bg-[#f3f2ef]`) - no colored card backgrounds.
- Accent purple covers every "proceeds normally" action: Attest, Submit
  staked review (+80), Finalize, Resolve dispute, Connect wallet.
- Dispute is a plain neutral ghost (`border-black/15 text-zinc-700`) - it's
  a game-theoretic action, not inherently bad.
- The one reserved red (`border-red-200 text-red-600 hover:bg-red-50`
  ghost, never a solid fill) marks the two actually-bad actions (the free
  and staked fake reviews) and the `Slashed` status pill.
- Status pills: `Pending`/`Disputed` are plain neutral zinc (in-progress,
  not good or bad); `Finalized` gets the accent-purple tint (good outcome);
  `Slashed` keeps the one red (bad outcome).

## Non-goals

- No fabricated live/animated counters (e.g. a ticking earnings number) -
  no real live feed to justify one, and a fake one would be dishonest for a
  security-focused product.
- No animation library (Framer Motion, GSAP) - the carousel is `useState` +
  a CSS transform transition; reveal and nav scroll state are each one
  small hook referencing our exact tokens directly.
- No static per-section `background` CSS on a `<section>` - a section may
  only change the shared canvas via `data-bg` + `ScrollTheme`'s crossfade,
  never its own fixed `bg-*` class.
