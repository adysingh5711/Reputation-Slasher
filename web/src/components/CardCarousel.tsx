"use client";

import { useState } from "react";

type Card = {
  title: string;
  body: string;
  chip?: string;
  stat?: string;
};

const FILL_CLASSES = [
  "bg-[#6d5ef8] text-white",
  "bg-[#0a0a0a] text-white",
  "bg-[#f3f2ef] text-[#0a0a0a]",
];

const CHIP_CLASSES = [
  "bg-white/15 text-white",
  "bg-white/10 text-white",
  "bg-white text-zinc-500",
];

export function CardCarousel({ cards, dark = false }: { cards: Card[]; dark?: boolean }) {
  const [index, setIndex] = useState(0);
  const max = cards.length - 1;
  const arrowClasses = dark
    ? "border-white/20 text-white hover:bg-white/10"
    : "border-black/15 text-black hover:bg-black/5";

  return (
    <div>
      <div className="mb-6 flex justify-end gap-2">
        <button
          type="button"
          aria-label="Previous card"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors disabled:opacity-30 ${arrowClasses}`}
        >
          ‹
        </button>
        <button
          type="button"
          aria-label="Next card"
          onClick={() => setIndex((i) => Math.min(max, i + 1))}
          disabled={index === max}
          className={`flex h-10 w-10 items-center justify-center rounded-full border transition-colors disabled:opacity-30 ${arrowClasses}`}
        >
          ›
        </button>
      </div>
      <div className="overflow-hidden">
        <div
          className="flex gap-4 transition-transform duration-500 ease-out"
          style={{ transform: `translateX(calc(-${index} * (min(85vw, 420px) + 16px)))` }}
        >
          {cards.map((c, i) => (
            <div
              key={c.title}
              className={`w-[85vw] shrink-0 rounded-3xl p-8 transition-transform duration-300 hover:-translate-y-1 sm:w-[420px] ${FILL_CLASSES[i % 3]}`}
            >
              {c.stat && <div className="text-3xl font-medium">{c.stat}</div>}
              <h3 className={`font-medium ${c.stat ? "mt-3 text-sm opacity-80" : "text-lg"}`}>{c.title}</h3>
              {!c.stat && <p className="mt-2 text-sm leading-relaxed opacity-70">{c.body}</p>}
              {c.chip && (
                <span className={`mt-6 inline-block w-fit rounded-full px-3 py-1.5 font-mono text-xs ${CHIP_CLASSES[i % 3]}`}>
                  {c.chip}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
