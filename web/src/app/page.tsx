import Link from "next/link";
import { Reveal } from "@/components/Reveal";
import { CardCarousel, PALETTE_COOL, CHIP_COOL } from "@/components/CardCarousel";
import { Nav } from "@/components/Nav";
import { ScrollTheme } from "@/components/ScrollTheme";
import { GITHUB_URL } from "@/lib/site";

const EXPLORER = "https://testnet.monadscan.com/address";
const DARK_ZONE = "#1d1730";

function Eyebrow({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full border px-3 py-1 text-[13px] font-medium uppercase tracking-[0.08em] ${
        dark ? "border-white/15 text-zinc-400" : "border-black/10 text-zinc-500"
      }`}
    >
      {children}
    </span>
  );
}

const PROBLEM_CARDS = [
  { stat: "58.5%", title: "of ERC-8004 registrations controlled by the top 1% of wallets (Gini 0.733)", body: "" },
  { stat: "$0.0027", title: "median cost on Base to move any agent's naive reputation score to any target", body: "" },
  { stat: "59–91%", title: "of reviewer wallets show coordinated Sybil / shared-funder behavior", body: "" },
];

const MECHANISM_CARDS = [
  { title: "Bond a stake to review", body: "MON collateral required up front. The entry sits Pending during a challenge window instead of landing immediately.", chip: "submitFeedback()" },
  { title: "Bind feedback to reality", body: "Only the agent's own owner can attest a client interaction happened — a fake reviewer can't manufacture that.", chip: "attestInteraction()" },
  { title: "Dispute is a hard check", body: "Anyone can bond a counter-stake to challenge a Pending entry. Resolution checks the attestation, not a vote.", chip: "resolveDispute()" },
  { title: "Slashing compounds", body: "A caught liar's credibility halves — the weight of all their future reviews, not just this one entry killed.", chip: "reviewerCredibility" },
];

const CONTRACTS = [
  { name: "IdentityRegistry", address: "0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042" },
  { name: "ReputationRegistry", address: "0x2cf73cfBca6A6d642012025e07DA7DBB6392386c" },
  { name: "StakedReputation", address: "0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13" },
];

export default function Landing() {
  return (
    <ScrollTheme>
      <Nav />

      {/* Hero — the one place color lives in an inset "zone" panel rather than a
          full-bleed section. Phantom fills this exact shape with a video; we use
          a gradient in our own two brand colors. */}
      <section data-bg="#fafaf9" className="mx-auto w-full max-w-5xl px-4 pb-20 pt-28 sm:px-6 sm:pb-28 sm:pt-36">
        <div className="flex flex-col items-start gap-6 rounded-[32px] bg-gradient-to-br from-[#8b7ffa] via-[#6d5ef8] to-[#0a0a0a] px-8 py-16 sm:px-14 sm:py-24">
          <Reveal>
            <span className="inline-flex w-fit items-center rounded-full border border-white/25 px-3 py-1 text-[13px] font-medium uppercase tracking-[0.08em] text-white/80">
              Live on Monad Testnet
            </span>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="max-w-3xl font-display text-[56px] font-medium leading-[1.02] tracking-[-0.02em] text-white sm:text-[88px]">
              Reputation you can&apos;t <span className="italic">fake</span>.
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="max-w-xl text-lg text-white/75">
              A staked, disputable, decaying reputation layer for ERC-8004 agents. Post a fake review
              for free, watch it get slashed — live, on-chain, no mocks.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/app"
                className="rounded-full bg-white px-7 py-3 text-sm font-medium text-[#0a0a0a] transition-colors hover:bg-[#0a0a0a] hover:text-white"
              >
                Launch the demo →
              </Link>
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-white/30 px-7 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10"
              >
                Read the writeup
              </a>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Problem — a "dark zone": the shared page background crossfades to
          DARK_ZONE here (see ScrollTheme), no bg class on the section itself. */}
      <section id="problem" data-bg={DARK_ZONE} className="mx-auto w-full max-w-5xl px-6 py-24 sm:py-32">
        <Reveal>
          <div className="flex flex-col gap-5">
            <Eyebrow dark>The problem</Eyebrow>
            <h2 className="max-w-2xl font-display text-4xl font-medium tracking-tight text-white sm:text-5xl">
              Anyone can fake a reputation for less than a cent.
            </h2>
            <p className="max-w-xl text-zinc-400">
              <a
                href="https://arxiv.org/abs/2606.26028"
                target="_blank"
                rel="noreferrer"
                className="underline decoration-zinc-600 underline-offset-4 hover:text-white"
              >
                arXiv 2606.26028
              </a>{" "}
              audited every live ERC-8004 registration through May 2026. The base spec has no cost
              to lie, no link between feedback and a real interaction, and no on-chain consequence
              for being caught.
            </p>
          </div>
        </Reveal>
        <Reveal delay={120} className="mt-10">
          <CardCarousel cards={PROBLEM_CARDS} dark />
        </Reveal>
      </section>

      {/* The fix — back to the light zone */}
      <section id="mechanism" data-bg="#fafaf9" className="mx-auto w-full max-w-5xl px-6 py-24 sm:py-32">
        <Reveal>
          <div className="flex flex-col gap-5">
            <Eyebrow>The mechanism</Eyebrow>
            <h2 className="max-w-2xl font-display text-4xl font-medium tracking-tight sm:text-5xl">
              Stake it, bind it to reality, or lose it.
            </h2>
            <p className="max-w-xl text-zinc-600">
              Three contracts, zero external dependencies in the part that matters. Anyone can call
              them directly — the app is one client, not the thing itself.
            </p>
          </div>
        </Reveal>
        <Reveal delay={120} className="mt-10">
          <CardCarousel cards={MECHANISM_CARDS} palette={PALETTE_COOL} chipPalette={CHIP_COOL} />
        </Reveal>
      </section>

      {/* Contracts trust strip — a bounded card, not a full-bleed section */}
      <section id="contracts" data-bg="#fafaf9" className="mx-auto w-full max-w-5xl px-6 py-20 sm:py-24">
        <Reveal>
          <span className="text-[13px] font-medium uppercase tracking-[0.08em] text-zinc-500">
            Deployed contracts · Monad Testnet · chain 10143
          </span>
        </Reveal>
        <Reveal delay={100}>
          <div className="mt-4 flex flex-col divide-y divide-black/5 rounded-3xl bg-[#f3f2ef] px-6">
            {CONTRACTS.map((c) => (
              <a
                key={c.address}
                href={`${EXPLORER}/${c.address}`}
                target="_blank"
                rel="noreferrer"
                className="flex flex-wrap items-center justify-between gap-2 py-4 text-sm text-[#0a0a0a] transition-colors hover:text-[#6d5ef8]"
              >
                <span className="font-medium">{c.name}</span>
                <span className="font-mono text-xs text-zinc-500">{c.address}</span>
              </a>
            ))}
          </div>
        </Reveal>
      </section>

      {/* Closing CTA — dark zone again, and the footer continues it so the
          page doesn't flash back to light right before the very end. */}
      <section data-bg={DARK_ZONE} className="mx-auto w-full max-w-5xl px-6 py-24 text-center sm:py-32">
        <Reveal className="flex flex-col items-center gap-6">
          <Eyebrow dark>Try it live</Eyebrow>
          <h2 className="max-w-xl font-display text-4xl font-medium tracking-tight text-white sm:text-5xl">
            Register an agent. Fake a review. Watch it get slashed.
          </h2>
          <Link
            href="/app"
            className="mt-2 inline-block rounded-full bg-[#6d5ef8] px-8 py-4 text-sm font-medium text-white transition-colors hover:bg-white hover:text-[#0a0a0a]"
          >
            Launch the demo →
          </Link>
        </Reveal>
      </section>

      {/* Footer */}
      <footer data-bg={DARK_ZONE} className="w-full border-t border-white/10">
        <div className="mx-auto w-full max-w-5xl px-6 py-16">
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1">
              <span className="font-display text-lg font-medium text-white">Reputation Slasher</span>
              <p className="mt-2 text-xs text-zinc-500">Hackathon-scoped ERC-8004 extension, live on Monad Testnet.</p>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <span className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500">Product</span>
              <Link href="/app" className="text-zinc-400 hover:text-white">Launch demo</Link>
              <a href="#mechanism" className="text-zinc-400 hover:text-white">Mechanism</a>
              <a href="#contracts" className="text-zinc-400 hover:text-white">Contracts</a>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <span className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500">Resources</span>
              <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="text-zinc-400 hover:text-white">GitHub</a>
              <a href="https://arxiv.org/abs/2606.26028" target="_blank" rel="noreferrer" className="text-zinc-400 hover:text-white">The paper</a>
              <a href="https://testnet.monadscan.com" target="_blank" rel="noreferrer" className="text-zinc-400 hover:text-white">Monadscan</a>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <span className="text-xs font-medium uppercase tracking-[0.08em] text-zinc-500">Network</span>
              <span className="text-zinc-400">Monad Testnet</span>
              <span className="text-zinc-400">Chain ID 10143</span>
            </div>
          </div>
          <div className="mt-12 border-t border-white/10 pt-6 text-xs text-zinc-500">
            © 2026 Reputation Slasher
          </div>
        </div>
      </footer>
    </ScrollTheme>
  );
}
