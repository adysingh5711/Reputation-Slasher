"use client";

import { useEffect, useRef } from "react";

/**
 * Replicates phantom.app's actual mechanism (verified via computed styles):
 * <html>'s background-color itself crossfades - `transition: background-color
 * 0.4s cubic-bezier(...)` - driven by an IntersectionObserver watching named
 * sections, not a static per-section CSS background. That's what makes their
 * color-per-section read as "soft," not a box: there's no seam, just one
 * shared canvas easing between values as you scroll past each zone.
 *
 * The active zone is whichever `[data-bg]` section contains a single
 * stable trigger line at the vertical center of the viewport
 * (`rootMargin: "-50% 0px -50% 0px"`, `threshold: 0` - margins summing to
 * -100% is what pins the line, per the standard IntersectionObserver
 * scrollspy pattern). Comparing intersectionRatio across multiple thresholds
 * instead (the first version of this component did) flickers: two adjacent
 * sections can both be "somewhat visible" near a boundary and the "highest
 * ratio wins" pick flips rapidly frame to frame. A single center line can
 * only ever be inside one section at a time, so there's nothing to flip
 * between - the callback only fires exactly when the line crosses a
 * section boundary.
 */
export function ScrollTheme({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const zones = [...root.querySelectorAll<HTMLElement>("[data-bg]")];
    if (zones.length === 0) return;

    const active = new Map<Element, boolean>(zones.map((z) => [z, false]));

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) active.set(entry.target, entry.isIntersecting);
        const current = zones.find((z) => active.get(z));
        if (current) root.style.backgroundColor = current.dataset.bg!;
      },
      { rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );
    zones.forEach((z) => observer.observe(z));
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className="flex flex-1 flex-col text-[#0a0a0a] transition-colors duration-500 ease-out"
      style={{ backgroundColor: "#fafaf9" }}
    >
      {children}
    </div>
  );
}
