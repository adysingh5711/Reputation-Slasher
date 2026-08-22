"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GITHUB_URL } from "@/lib/site";

const NAV_LINKS = [
  { label: "Problem", href: "#problem" },
  { label: "Mechanism", href: "#mechanism" },
  { label: "Contracts", href: "#contracts" },
] as const;

export function Nav() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled((prev) => {
        const next = window.scrollY > 40;
        return prev === next ? prev : next;
      });
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 flex justify-center px-3">
      {/* One element morphs between two states — no bounding box at all until scrolled */}
      <div
        className={`flex w-full items-center justify-between transition-[margin,max-width,border-radius,border-color,background-color,padding,box-shadow,backdrop-filter] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          scrolled
            ? "mt-3 max-w-2xl rounded-full border border-black/[0.06] bg-white/70 px-2 py-1.5 shadow-[0_8px_30px_rgba(40,30,60,0.1)] backdrop-blur-2xl"
            : "mt-5 max-w-5xl rounded-none border border-transparent bg-transparent px-3 py-3"
        }`}
      >
        <span className="pl-2 text-sm font-semibold tracking-tight">Reputation Slasher</span>

        <nav className="hidden items-center gap-1 sm:flex">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="rounded-full px-3 py-2 text-sm text-zinc-600 transition-colors hover:bg-black/5"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            className="hidden rounded-full px-3 py-2 text-sm text-zinc-600 transition-colors hover:bg-black/5 sm:inline-block"
          >
            GitHub
          </a>
          <Link
            href="/app"
            className="rounded-full bg-[#6d5ef8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#0a0a0a]"
          >
            Launch demo →
          </Link>
        </div>
      </div>
    </header>
  );
}
