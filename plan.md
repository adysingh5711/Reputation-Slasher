# Plan: Reputation Slasher — A Staked Trust Layer for ERC-8004 on Monad

**One-liner:** A live, on-chain demo that reproduces the ERC-8004 ecosystem's core vulnerability (buy a fake five-star review for a fraction of a cent) and then neutralizes it in real time with a staked, disputable, decaying reputation layer built on top of Monad's official ERC-8004 deployment.

**Target:** Publicly hosted web app, wallet-connected, every core action a real transaction on Monad Testnet (chain ID `10143`), demoable end-to-end in a **3-minute live pitch**.

## 0. Event Reality Check (verified live from the official Notion, do not skip)

This is **Monad Blitz Hyderabad V3**, August 22, 2026, at NIAT Hyderabad. The actual constraints are tighter and more specific than a generic hackathon brief:

- **Time budget: ~6 hours of actual build time**, not 48-72h. Hack Start 11:30 AM → Code Freeze 5:30 PM → Submission Deadline 5:45 PM → Demos 6:00-8:30 PM. Everything below is re-scoped against this.
- **No pre-built projects, no forking existing codebases beyond standard libraries/boilerplates.** All coding must start during the event window. Pre-event research and planning (this document) is explicitly encouraged; pre-written contract code is not allowed. The line that matters: "standard library" (a widely-used, unmodified building block you depend on, like OpenZeppelin) is explicitly permitted; "forking an existing codebase" (taking someone's finished project and building on it as if it were yours) is not. ERC-8004 reference registries fall on the library side of that line — they're a published standard's canonical implementation, not a hackathon project — so import them as an unmodified dependency (`forge install` / npm), same as you would OpenZeppelin's ERC-721. `foundry-monad` and `scaffold-monad-foundry` are empty scaffolds, also squarely on the boilerplate side. The one thing that must be 100% written live, with zero external code, is `StakedReputation.sol` — that's your actual submission, the part judges score for "Innovation & Originality," and the part where "fresh code written during Blitz" has to be true without qualification.
- **Scoring is a hard 400-point rubric**, not general impressions:
  - **Basic (100 pts, gates prize eligibility)**: public GitHub repo (25), proper README with live page + contract address (25), contracts deployed on Monad Testnet (25), publicly hosted project (25). Say all four out loud during the pitch.
  - **Advance — Working (100 pts)**: all announced functions work (25), a live transaction on chain during the demo (25), contract verified on the explorer with published source (25), someone else can run it from the README without your help (25).
  - **Advance — Virality (100 pts)**: posted on X/LinkedIn tagging @monad @monad_dev @geeky_kartikey (25), 30s+ demo video posted (25), a creative ad-style video (25), 5K+ views or (alternative) 25+ waitlist signups or 10+ non-team users on the day with screenshot + live link (25).
  - **Bonus (100 pts)**: mainnet deployment (25, organizer-verified), custom domain (15, organizer-verified), PMF (up to 20, judges), revenue potential & strategy (up to 20, judges), innovation & originality (up to 20, judges).
  - Everything locks at 5:45 PM. Nothing submitted after counts.
- **Demo is 3 minutes, to a developer audience** (peers, not VCs): the brief explicitly wants (a) the live demo on testnet as the core, (b) a brief note on which Monad features/tools were used and what technical challenges came up, (c) what's innovative. Optional minimal slides only if they help; live demo is preferred over slides.
- **Team size cap: 3.**

**What this changes versus a generic plan:** scope ruthlessly to Tier 0 only (§4). Do not budget time for TEE, Sybil-graph visuals, or x402 integration — there is no time. Budget real minutes for the README, contract verification, and a recorded backup video, since those are directly worth rubric points, not just risk mitigation.

---

## 1. The Research This Is Built On

This project is not a generic "let's build an agent reputation system" idea. It is a direct, cited response to a documented, peer-reviewable finding:

- **arXiv 2606.26028**, "Can Trustless Agents Be Trusted? An Empirical Study of the ERC-8004 Decentralized AI Agent Ecosystem" (Imperial College London et al., June-July 2026), audited every live ERC-8004 registration on Ethereum, BSC, and Base through May 2026 and found:
  - 170,000+ registered agents, but only 3-15% expose a working service endpoint.
  - Top 1% of wallets control 58.5% of registrations on Ethereum (Gini 0.733).
  - A single crafted feedback entry can move any agent's score to any target value, because the Reputation Registry aggregates by plain arithmetic mean with zero breakdown point. Median cost to do this: **$0.0027 on Base, $0.0042 on BSC, $0.055 on Ethereum**.
  - 59-91% of reviewer wallets show coordinated Sybil behavior (shared first-funder graph clustering).
- The paper's own remedy section names four conditions this project directly implements:
  - **C1** — standardized, typed feedback semantics
  - **C2** — robust, bounded-influence aggregation (not naive averaging)
  - **C3** — bind feedback to a verified on-chain interaction, not an unverifiable claim
  - **C4** — raise the cost of manipulation, e.g. via staking, so cost scales with the value a score controls

**We are not inventing a new primitive.** ChaosChain, Assay Protocol, and RNWY each already explore pieces of stake/slash/Sybil-detection for ERC-8004. What is genuinely undone, per the research, is the specific combination: **ERC-8004 identity/reputation on Monad + a stake-to-review bonding contract + an optimistic dispute-and-slash mechanism + a live, on-stage replay of the paper's own attack.** That replay is the demo's spine.

---

## 2. The Problem, Stated Precisely

ERC-8004's Reputation Registry (`giveFeedback`) accepts a signed integer score from any client address and aggregates it with `getSummary()` — by default, an unweighted mean. This means:

1. **No cost to lie.** Posting fake feedback costs one gas-cheap transaction.
2. **No link to reality.** Nothing in the base standard requires feedback to correspond to an actual completed interaction between the reviewer and the agent.
3. **No consequence for being caught.** Even if fraud is detected off-chain (e.g. by an indexer or a Sybil-graph tool), there is no on-chain mechanism to reverse the damage or punish the reviewer.

The fix is not "add more reputation," it's "make lying costly and reversible." That is a mechanism-design problem, not a machine-learning problem — which is why blockchain is the right substrate: the chain provides the one thing a classifier cannot, an irreversible, publicly auditable slash.

---

## 3. The Solution: `StakedReputation`

A thin contract layered **on top of** (not replacing) the standard ERC-8004 Identity and Reputation Registries, so the project stays interoperable with the wider ecosystem and Monad's own Agent Hub tooling.

### Core mechanics

| Step | What happens | On-chain? |
|---|---|---|
| 1. Register | Agent mints an ERC-8004 Identity NFT (unmodified reference implementation) | Yes |
| 2. Stake-to-review | A reviewer calls `submitFeedback(agentId, score, tag, evidenceHash)` with a bonded stake in MON. Feedback is held in a **pending** state during a short challenge window | Yes |
| 3. Dispute | Anyone can call `disputeFeedback(feedbackId, proofOfNonInteraction)` during the window, posting a counter-stake | Yes |
| 4. Resolve | If undisputed after the window, feedback auto-finalizes into the aggregate (optimistic path — this is the common case, matching real-world dispute rates of ~1.5% seen in comparable optimistic oracle systems). If disputed, an objective, scripted check resolves it (see §4) | Yes |
| 5. Slash | A successful dispute burns/redistributes the reviewer's stake and reduces their "reviewer credibility" score, which discounts the weight of their future reviews | Yes |
| 6. Decay | Every agent's aggregate score decays exponentially with time since last update, computed lazily in a `view` function — no keeper, no cron | Computed at read-time |

### Why optimistic + bonded, not Kleros-style jurors

A full decentralized court is out of scope for a hackathon and unnecessary for the demo. The paper's own C3/C4 fixes only require (a) a bond and (b) a way to check the bond against ground truth. Optimistic-with-challenge-period is the industry-standard shape for exactly this (see UMA's Optimistic Oracle, ~98% of assertions go unchallenged, disputes settle via a defined resolution path) — it is dramatically simpler to build correctly in 48-72 hours than a voting system, and it is *more* demoable because the "happy path" and "attack path" are both a handful of clean transactions.

### Ground truth for disputes (the hard part, made tractable)

Rather than solving "is this review honest" in general (the actual open research problem), scope the dispute check to one objective, attestable predicate for the demo:

> *"Does a matching completed-interaction record (an x402 payment receipt, or a scripted mock of one) exist for this feedback claim?"*

This directly implements C3. If a fake reviewer stakes and posts feedback with no matching interaction record, the dispute check is a simple existence check the contract or a small off-chain resolver can answer deterministically — no subjective judgment required, no jury, no LLM-as-judge risk. This is what makes it honestly demoable rather than hand-waved.

### Lazy exponential decay

Store only `(score, lastUpdateTimestamp)` per agent. Compute `decayedScore = score * exp(-λ * Δt)` in a `view` function at read time. No off-chain keeper, no scheduled job, no gas spent unless someone reads the score. This is strictly the correct engineering choice, not a shortcut: an active/cron approach would mean rewriting every agent's storage on a timer, which is O(n) writes for zero benefit, since nobody needs an up-to-date score until they ask for one.

---

## 4. What to Build (Scope, Ranked for a ~6-Hour Window)

**Tier 0 — Must work live, no exceptions. This is the entire hackathon-day scope.** With ~6 hours total (including lunch, a mid-morning workshop block, and buffer for RPC flakiness), there is realistically no time for anything beyond this list. Every item here maps directly to rubric points (§0), not just "nice to have."

1. ERC-8004 Identity Registry + Reputation Registry deployed to Monad Testnet. Write these quickly from a clear understanding of the spec (pre-studied before the event, per the "no pre-built code" rule) rather than debugging an unfamiliar vendored contract live — a minimal, correct Identity (ERC-721 + agentURI) and Reputation (`giveFeedback`/`getSummary`) pair is a small amount of Solidity if you already know the interface cold going in.
2. `StakedReputation.sol`: stake-to-review, a short challenge window, dispute, slash, lazy decay `view`. This is the one contract worth spending the most live-coding time on — it's your actual innovation and what "Innovation & Originality" (up to 20 judge pts) is scored against.
3. A wallet-connected frontend, publicly hosted (Vercel), that walks a judge through, live, in under 3 minutes:
   - Register Agent → mint tx visible
   - Post genuine feedback with stake → tx visible
   - **Replay the paper's attack**: from one or two extra testnet wallets, post a fake glowing review for a fraction of a testnet MON
   - Trigger dispute → tx visible
   - Slash executes → stake transferred/burned → tx visible
   - Show the aggregate score with decay applied, before and after
4. **README that lets a stranger run it with zero help from you** — this is a direct, named rubric line (25 pts) and also the only artifact judges can check after you've walked away. Include: live URL, contract addresses, chain ID/RPC, a one-command or copy-paste path to reproduce register→stake→dispute→slash, and a one-paragraph explanation of the mechanism referencing the arXiv paper.
5. **Contract verification on the Monad Testnet explorer** — a directly scored line (25 pts), and cheap to do if budgeted, expensive to skip and remember at 5:40 PM.
6. **A 30-90 second recorded backup video** of the full flow working — required for the "Demo Gremlins" resilience advice on the official Preparing-for-Demo page, and directly reusable for the Virality score's "30 sec+ demo video posted on socials" line (25 pts) if posted before the deadline.

**Explicitly out of scope — do not attempt these today, there is no time:**

- Full Phala TEE attestation integration. Depends on external infra outside your control; use the scripted "does a matching interaction record exist" check instead (§3) — it satisfies C3 without needing hardware attestation.
- Any Sybil-graph indexing over real chain data. Two or three of your own demo wallets making a coordinated fake review is enough to sell the mechanism live; do not try to index real Ethereum/Base/BSC data.
- x402 integration, cross-chain anything, Kleros-style juror voting. All good v2 ideas, all out of scope for a 6-hour build.
- A slide deck beyond 2-3 minimal slides at most. The official guidance explicitly favors live demo over slides for this audience.

---

## 5. Success Metrics — Scored Directly Against the Official 400-Point Rubric

This is not a generic "execution matters" heuristic — it's the literal scoring sheet, verified live from the event's Judging Process & Rubrics Criteria page. Track against this exactly:

| Points | Item | How to guarantee it |
|---|---|---|
| 25 | Public GitHub repo | Push early, keep pushing — don't wait until the end |
| 25 | Proper README (live public page + contract address) | Write this as you go, not at 5:40 PM — see §4 item 4 |
| 25 | Smart contracts deployed on Monad Testnet | Deploy early, re-deploy is cheap on testnet if you need to iterate |
| 25 | Project publicly hosted | Vercel deploy checkpoint by roughly the halfway mark of your build window |
| 25 | All announced functions working | Don't announce a function in the pitch or README that isn't actually wired up live |
| 25 | Live transaction on chain during the demo | Literally click a button during your 3 minutes that fires a real tx — say "watch the explorer" |
| 25 | Contract verified on the explorer | Budget 10 real minutes for this near the end; it's a rubric line, not vanity |
| 25 | Someone else can run it from the README without your help | Have a teammate (or yourself, cold) try the README exactly as written before submission |
| up to 100 | Virality (posts, video, views/signups/users) | Post the demo video the moment it's recorded, tag the three required accounts, don't leave this to after the deadline — it locks at 5:45 PM |
| up to 60 (judges) | PMF / revenue potential / innovation | This is where the arXiv-grounded framing pays off — open the pitch with the paper's real numbers (58.5% concentration, $0.0027 median attack cost, 59-91% Sybil rate), name the specific fix categories (C3, C4) you implement, and be precise about what's real vs. scripted |

**Two failure modes to design against, specifically for a 3-minute developer-audience pitch:**
- **Talking instead of clicking.** The brief explicitly says "get to the demo fast, minimize intro talk." Have the wallet already connected and both accounts pre-funded before you start your 3 minutes — don't burn pitch time on setup.
- **An unverified or unhosted project at 5:45 PM.** These are flat rubric zeros regardless of how good the mechanism is. Treat the Basic 100 as non-negotiable and front-load it in your build sequence (§8), not as cleanup at the end.

---

## 6. How to Build It — Templates to Fork, Not Rewrite

**The library-vs-fork line, applied concretely:** a "standard library" is a widely-used, unmodified building block you depend on and cite as a dependency (OpenZeppelin's ERC-721, Uniswap's router interface, ERC-8004's canonical registries). "Forking an existing codebase" is taking someone's finished project — a demo, a hackathon submission, a product — and shipping it as your own with cosmetic changes. ERC-8004's reference registries are the former: a published EIP's canonical implementation, referenced unmodified by hundreds of projects across chains, exactly the kind of thing "standard libraries" is meant to permit. Use them as-is, don't fork or rewrite them unless something concretely breaks on Monad (see note below), and put your actual engineering time into `StakedReputation.sol`, which has no external code in it at all.

### Smart contracts

1. **`monad-developers/foundry-monad`** — the official Monad-configured Foundry template (an empty scaffold). Comes with `foundry.toml` already pointed at `eth-rpc-url = "https://testnet-rpc.monad.xyz"`, `chain_id = 10143`. Start here:
   ```
   forge init --template monad-developers/foundry-monad reputation-slasher
   ```
2. **Import as a library: `erc-8004/erc-8004-contracts`** — the curated reference implementation of the Identity, Reputation, and Validation registries (ERC721URIStorage-based Identity, `giveFeedback`/`getSummary` Reputation interface, `ERC8004SPEC.md` for the exact normative interface). Add it as a dependency and deploy it unmodified:
   ```
   forge install erc-8004/erc-8004-contracts
   ```
   Only touch its internals if something concretely fails on Monad's EVM (e.g. a precompile difference) — in that case, patch the minimum needed and say so plainly in the README and the pitch ("we forked X because Y broke on Monad"), since an honest, specific reason for a modification reads as engineering judgment, not rule-skirting. Absent a concrete reason, deploy it as-is and cite it as your dependency, the same way you'd cite OpenZeppelin.
3. **Reference only, don't import: `chaoschain/erc-8004-example`** (also mirrored as `vistara-apps/erc-8004-example`) — a working end-to-end demo with a Python demo script. Useful for confirming your integration matches expected behavior; it's a demo project (not a standard library), so don't pull code from it directly — read it, don't import it.

### Frontend + full-stack scaffold

4. **`monad-developers/scaffold-monad-foundry`** — Scaffold-ETH 2 pre-configured for Monad: Next.js + RainbowKit + Foundry + Wagmi + Viem + TypeScript, contract hot-reload (frontend auto-adapts as contracts change), a Debug Contracts page for free, and a deploy script wiring pattern already pointed at Monad. This is an empty application scaffold (no product logic), squarely on the boilerplate side of the line, and removes nearly all wallet-connect/contract-binding boilerplate that would otherwise eat a third of your ~6 hours.
   ```
   npx create-eth@latest -e monad-developers/scaffold-monad-foundry
   ```

### Onboarding UX (strongly consider for judge-facing friction reduction)

5. **`mera` (`@category-labs/mera`, Category Labs)** — a passkey-based onboarding library announced July 2026: Face ID/fingerprint account creation and signing, no browser extension, no seed phrase, client-side only (nothing chain-specific to integrate, works on any EVM chain including Monad). For a judge who doesn't already have MetaMask configured for Monad Testnet, this removes the single largest friction point in a live demo. Evaluate early (`npm install @category-labs/mera`, see `mera.category.xyz`); if it integrates cleanly with the scaffold's wagmi setup, use it as the primary connect flow, with a standard MetaMask fallback (auto-add-network flow) as backup.

### Agent-economy alignment (Tier 1, if time remains)

6. Monad's own **Agent Hub** (`app.monad.xyz/agents`) frames the entire agent economy around **x402** settlement and a skills-manifest model (see Uniswap, Morpho, Kuru, Nad.fun listings, each exposing agent-readable skill manifests). If you build the x402-receipt-backed dispute check (Tier 1, item 6 above), you are directly plugging into the exact framing Monad's own hub uses for "how agents transact here" — this is a strong narrative hook for a Monad-specific judging panel, since it shows awareness of *this specific chain's* agent-economy design, not just "ERC-8004 exists on many chains."
7. Monad's own developer guide, **`docs.monad.xyz/guides/erc-8004`**, walks through registering agents and building trust-score examples with recency weighting on Monad specifically — read this before writing your registration/feedback code, since it may surface Monad-specific gas or precompile considerations (Monad Foundry is a fork with staking-precompile support) not present in the generic reference implementation.

### Deployment/verification

8. Monad Foundry's contract verification flow (`docs.monad.xyz/guides/deploy-smart-contract/foundry`) — verify your contracts on the Monad testnet explorer as part of your build checklist, not an afterthought; a judge clicking into an unverified contract mid-demo is a minor but avoidable credibility hit.
9. Hosting: any static/serverless host works per the stated criteria — Vercel is the natural choice given the Next.js scaffold (`vercel deploy`, zero config beyond env vars for RPC URL and contract addresses).

---

## 7. Design System — Match the Aesthetic to the Domain

The project sits at the intersection of **on-chain trust infrastructure** and **AI agent economy**. The most fitting reference is Monad's own **Agent Hub** (`app.monad.xyz/agents`) — it is the canonical "agent economy on Monad" surface, already establishes the visual language judges will associate with legitimacy in this specific ecosystem, and signals direct alignment with how Monad itself frames agent products.

**Action item before writing any frontend code:** pull the Agent Hub's actual design tokens (not guess from memory) —

- Fetch `app.monad.xyz/agents` and inspect: color palette (the hero uses a dark background with a purple/violet accent consistent with Monad's brand — confirm exact hex values from computed styles, don't approximate), typography scale, card layout for the "Discovery" grid (rounded cards, logo + name + tag pills + CTA button — directly reusable pattern for an "Agents" or "Feedback Log" list view in this project), spacing rhythm, and button/pill styling for tags (`defi`, `infra`, `gaming`, etc. — same pattern works for `verified`, `disputed`, `slashed` status pills here).
- Also check **`monad.xyz/brand-and-media-kit`** for official brand colors/logos/typography if a stricter brand match is wanted over reverse-engineering the live app.
- Use the `frontend-design` skill (available in this environment) when building the actual UI, feeding it the extracted Agent Hub tokens as the target design system, so the interactive elements (buttons, cards, status pills, transaction toasts) read as a native extension of Monad's own agent-economy surface rather than a generic dApp template.

Concretely: dark theme, purple/violet primary accent, pill-tagged cards for agents and for feedback entries (color-coded: green for finalized-honest, amber for pending/in-challenge-window, red for disputed/slashed), and a live transaction feed styled like the Agent Hub's "Discovery" grid but repurposed to show the stake→dispute→slash pipeline in real time during the demo.

---

## 8. Build Sequence — Realistic for ~6 Hours (11:30 AM Hack Start → 5:30 PM Code Freeze)

This assumes the team arrives having already read this plan, the ERC-8004 spec, and the Monad ERC-8004/Foundry guides beforehand (explicitly allowed — only the code itself must start at Blitz). No slack for exploration; every block below is a checkpoint, not a suggestion.

| Time | Block | Goal |
|---|---|---|
| 11:30-12:15 | **Scaffold + import registries** | `npx create-eth@latest -e monad-developers/scaffold-monad-foundry`, then `forge install erc-8004/erc-8004-contracts` into the foundry package. Deploy Identity + Reputation unmodified to Monad Testnet. Confirm one register + one feedback tx via the scaffold's Debug Contracts page. Because these are imported, not hand-written, this block should be short — if it's dragging past 12:15, something is wrong with the environment, not the contracts. |
| 12:15-13:00 | Lunch (per schedule) | — |
| 13:00-15:30 | **`StakedReputation.sol`** | The only contract with zero external code, and your actual judged innovation: stake escrow on `submitFeedback`, challenge window, `disputeFeedback`, slash logic, lazy exponential decay `view`. Importing the registries buys back the extra time this needs. Write Foundry tests for the happy path and the attack-and-slash path as you go — a passing test is also your fastest way to confirm the mechanism works before touching UI. |
| 15:30-16:30 | **Frontend + deploy** | Wire the scaffold's existing wagmi hooks to your contracts. Build exactly the flow in §4 item 3, nothing more. Apply the Agent Hub-derived dark/violet design tokens (§7) quickly via Tailwind config, don't hand-tune components. Push to Vercel. **Hard checkpoint at 16:30: if the live hosted flow isn't working end-to-end against real testnet, stop adding features and fix the loop.** |
| 16:30-17:00 | **Verify + README** | Verify all contracts (including the imported registries) on the Monad Testnet explorer. Write the README so a stranger can run it cold: live URL, contract addresses, RPC/chain ID, a line crediting `erc-8004/erc-8004-contracts` as the standard-library dependency you built on, and the exact click-path to reproduce register→stake→attack→dispute→slash. |
| 17:00-17:25 | **Record backup + rehearse** | Record a clean 60-90s screen capture of the full flow (covers both the "demo gremlins" backup and the Virality video requirement). Do one full timed rehearsal of the 3-minute pitch against the actual deployed URL, wallets pre-funded and pre-connected. |
| 17:25-17:30 | **Submit + post** | Submit on the Blitz Portal (repo URL + hosted demo URL) before 5:45 PM lock — cutting it close here means submitting the moment the video finishes, not polishing further. Post the demo video to X/LinkedIn tagging @monad, @monad_dev, @geeky_kartikey. |
| 18:00-20:30 | **Live demos** | Deliver the 3-minute pitch: open with the paper's numbers, get to the live demo fast, name the Monad-specific tools used (and that you built atop the standard ERC-8004 registries deliberately, for interoperability) and one real technical challenge, close on what's novel in `StakedReputation.sol`. |

If a block runs over, the cut order is: drop UI polish first, drop the decay-`view` niceties second (a flat aggregate is acceptable if decay isn't finished), never drop contract verification or the README — both are directly scored and cheap relative to their point value.

---

## 9. Additional Considerations Worth Flagging

- **The dispute trigger must stay objective.** The moment the "is this fake" decision becomes subjective or centralized in a way you can't defend under a judge's follow-up question, the slash mechanism looks like theater rather than trust infrastructure. Keep the dispute check to a hard existence check (interaction record present or absent), and say so plainly in the pitch.
- **ERC-8004 is still a Draft-status EIP.** Say this if asked — it's a strength, not a weakness, to know your foundation's exact standards-track status, and it explains why your Identity/Reputation contracts are your own minimal implementation of the spec rather than a dependency on a stable, versioned package.
- **Testnet MON has no monetary value.** This is explicitly a feature for the demo — you can replay the attack, redeploy, and drain/refill wallets freely. State this clearly if a judge asks "so what actually stops this in production" — the honest answer is that on mainnet the stake is real MON, and the same mechanism holds, but the demo's zero-cost property is a testnet artifact, not a claim about production economics.
- **Have the elevator-pitch numbers memorized, not read off a slide:** 58.5% ownership concentration, $0.0027 median attack cost on Base, 59-91% Sybil reviewer rate. Open with these, then show the mechanism that closes the gap.
- **Team size is capped at 3.** Assign roles before 11:30 AM: one person owns contracts, one owns frontend/wiring, one owns README/verification/video/social posting in parallel with the other two rather than sequentially after — the virality and documentation rubric lines are worth 150+ points combined and are easy to under-resource when both other teammates are heads-down on code until 5:00 PM.
- **The submission deadline (5:45 PM) and the demo slot (6:00-8:30 PM) are different things.** Everything scored — repo, README, hosted URL, social posts — must exist before 5:45 PM. The live demo itself happens after, but a live transaction fired during your 3-minute slot is a separate, explicitly named rubric line (25 pts) from the "live tx" you may have already done during testing — plan to fire a fresh, visible transaction during the actual pitch, not just point at one from earlier.
