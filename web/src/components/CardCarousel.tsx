"use client";

import { useEffect, useRef, useState } from "react";

type Card = {
  title: string;
  body: string;
  chip?: string;
  stat?: string;
};

const NOISE_URL = "/textures/noise.png";

// phantom.app runs several of these carousels down the page and each one uses
// its own 3-color cycle (their first is lavender/black/gray, another further
// down is lavender/blue/cream) - that's the real source of "color shifts by
// section," not a page-background change. Two palettes here, same rule.
// Each fill is a subtle two-tone gradient (not flat) - the noise overlay below
// is what turns that into a grainy, "neo" premium surface instead of a plain
// gradient card.
export const PALETTE_BOLD = [
  "bg-gradient-to-br from-[#8b7ffa] to-[#5b4be0] text-white",
  "bg-gradient-to-br from-[#242424] to-[#0a0a0a] text-white",
  "bg-gradient-to-br from-white to-[#f3f2ef] text-[#0a0a0a]",
];
const CHIP_BOLD = ["bg-white/15 text-white", "bg-white/10 text-white", "bg-white text-zinc-500"];

export const PALETTE_COOL = [
  "bg-gradient-to-br from-[#c9c0ff] to-[#a89bfb] text-[#0a0a0a]",
  "bg-gradient-to-br from-[#6355e8] to-[#3d31b8] text-white",
  "bg-gradient-to-br from-white to-[#f3f2ef] text-[#0a0a0a]",
];
export const CHIP_COOL = ["bg-white/40 text-[#0a0a0a]", "bg-white/15 text-white", "bg-white text-zinc-500"];

export function CardCarousel({
  cards,
  palette = PALETTE_BOLD,
  chipPalette = CHIP_BOLD,
  dark = false,
}: {
  cards: Card[];
  palette?: string[];
  chipPalette?: string[];
  dark?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    function update() {
      if (!el) return;
      setAtStart(el.scrollLeft <= 4);
      setAtEnd(el.scrollLeft >= el.scrollWidth - el.clientWidth - 4);
    }
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [cards.length]);

  function scrollByStep(dir: 1 | -1) {
    trackRef.current?.scrollBy({ left: dir * trackRef.current.clientWidth * 0.9, behavior: "smooth" });
  }

  // Matches phantom.app's arrow buttons exactly (checked their computed styles):
  // no border ever. Disabled = transparent + opacity-40 (a ghost, not an outline).
  // Enabled = a solid, filled light-tint circle - that's what makes it read as
  // clickable at a glance instead of blending into the row.
  const enabledClasses = dark ? "bg-white/15 text-white hover:bg-white/25" : "bg-[#6d5ef8]/15 text-[#0a0a0a] hover:bg-[#6d5ef8]/25";
  const disabledClasses = dark ? "text-white" : "text-[#0a0a0a]";
  // atStart and atEnd both true means every card already fits - no scroll
  // possible, so the arrow row would just be two permanently-ghosted buttons.
  const canScroll = !(atStart && atEnd);

  return (
    <div className="w-screen ml-[calc(50%-50vw)] mr-[calc(50%-50vw)]">
      {canScroll && (
        <div className="mb-6 flex justify-end gap-2 px-6">
          <button
            type="button"
            aria-label="Previous card"
            onClick={() => scrollByStep(-1)}
            disabled={atStart}
            className={`flex h-10 w-10 items-center justify-center rounded-full text-lg transition-colors disabled:opacity-40 ${atStart ? disabledClasses : enabledClasses}`}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next card"
            onClick={() => scrollByStep(1)}
            disabled={atEnd}
            className={`flex h-10 w-10 items-center justify-center rounded-full text-lg transition-colors disabled:opacity-40 ${atEnd ? disabledClasses : enabledClasses}`}
          >
            ›
          </button>
        </div>
      )}
      {/* Cards have a min-width floor and a max-width cap with flex-grow between:
          when they all fit, `justify-[safe_center]` distributes leftover
          space evenly on both sides instead of dumping it all after the last
          card. Plain `justify-center` looks identical in that case but is
          wrong: when cards DON'T fit (overflow), centering an overflowing
          flex row makes browsers clip the start-side overflow entirely -
          unreachable by scrolling, not just visually cut - which is exactly
          why the leftmost card went missing on narrow screens. The `safe`
          keyword centers only when it can't strand content that way,
          falling back to start-alignment (normal, fully scrollable) when the
          row overflows. */}
      <div
        ref={trackRef}
        className="flex snap-x snap-mandatory [justify-content:safe_center] gap-4 overflow-x-auto scroll-smooth px-6 pb-6 pt-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {cards.map((c, i) => (
          <div
            key={c.title}
            className={`relative flex min-h-[220px] min-w-[260px] max-w-[420px] flex-1 snap-start flex-col justify-between overflow-hidden rounded-3xl p-8 transition-all duration-300 hover:-translate-y-2 hover:shadow-xl ${palette[i % palette.length]}`}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
              style={{ backgroundImage: `url(${NOISE_URL})`, backgroundSize: "300px 300px" }}
            />
            <div className="relative z-10">
              {c.stat && <div className="text-3xl font-medium">{c.stat}</div>}
              <h3 className={`font-medium ${c.stat ? "mt-3 text-sm opacity-80" : "text-lg"}`}>{c.title}</h3>
              {!c.stat && <p className="mt-2 text-sm leading-relaxed opacity-70">{c.body}</p>}
            </div>
            {c.chip && (
              <span className={`relative z-10 mt-6 inline-block w-fit rounded-full px-3 py-1.5 font-mono text-xs ${chipPalette[i % chipPalette.length]}`}>
                {c.chip}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
