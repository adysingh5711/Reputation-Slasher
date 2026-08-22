# Reputation Slasher

A staked, disputable, decaying reputation **protocol** for [ERC-8004](https://github.com/erc-8004/erc-8004-contracts) agents, live on Monad Testnet.

**Live app:** https://reputation-slasher.vercel.app
**Repo:** https://github.com/adysingh5711/Reputation-Slasher

## What this is

Three permissionless smart contracts, not just a UI:

- `IdentityRegistry.sol` and `ReputationRegistry.sol` — minimal, from-scratch implementations of the ERC-8004 draft standard's identity/reputation interfaces. `ReputationRegistry` is deliberately the naive, unweighted-mean baseline the research below documents as exploitable — it is the vulnerability, reproduced live, not a strawman.
- `StakedReputation.sol` — the actual contribution: an independent contract, zero external code, that adds staking, a challenge window, owner-attested ground truth, and slashing on top.

All three are deployed and callable by anyone directly on-chain — the Next.js app in `web/` is one client built against them, not the thing itself. That's what makes "protocol" the right word here rather than "app": any wallet, script, or other agent can call `submitFeedback` or `disputeFeedback` without ever touching our frontend. It's a hackathon-scoped protocol, though — no governance, no upgradeability, fixed constants (10-minute challenge window, 7-day decay half-life).

### Is this an upgrade to ERC-8004?

No — ERC-8004 itself is untouched. `StakedReputation.sol` is an **opt-in extension layer**, not a fork or a new version of the standard. The base `IdentityRegistry` / `ReputationRegistry` pair still works exactly as the draft spec defines, naive mean and all — anyone can keep using it standalone, and existing ERC-8004 tooling doesn't break. `StakedReputation` sits beside it: it reads `IdentityRegistry.ownerOf` to confirm an agent exists and to gate who can attest an interaction, but it doesn't modify, wrap, or replace either base registry. A client (a marketplace, an agent directory, another contract) chooses to also check `StakedReputation.getDecayedScore(agentId)` if it wants a manipulation-resistant signal instead of, or alongside, the naive `getSummary()` mean. Think of it the way a credit bureau sits beside a bank rather than replacing the currency — same underlying identity and interaction, a second, harder-to-game trust signal layered on top.

## Where and how this could actually be used

- **Agent marketplaces / directories** (e.g. something like Monad's Agent Hub) could rank or filter listed agents by `getDecayedScore` instead of, or blended with, the raw ERC-8004 mean — directly closing the manipulation gap the paper documents for any directory built on the naive registry.
- **Agent-to-agent hiring/payment flows**: before an agent or a human routes a task or a payment to another agent, it can check the staked score as a pre-flight trust gate, the same way you'd check a credit score before extending credit.
- **x402-settled services**: `attestInteraction` is written today as an owner-self-report (a deliberate simplification, see below) — in a real integration, an agent's own backend would call it automatically the moment it receives and verifies an x402 payment receipt, making the ground truth fully automatic instead of manual.
- **Any app that wants a bonded review system**, not just agent reputation — the stake/challenge/dispute/slash pattern here is generic enough to reuse for product reviews, freelancer ratings, or oracle attestations wherever "anyone can claim anything for free" is the failure mode to close.
- **Deploy your own instance**: `StakedReputation` takes an `IdentityRegistry` address in its constructor and has zero other external dependencies, so any team can deploy their own copy pointed at their own identity registry (or at ERC-8004's official one, once it's live on more networks) without needing our permission or our frontend.

## Future plans

- **Replace self-attestation with real x402 receipt verification.** The current `attestInteraction` is an honest simplification (see "What's real vs. scripted" below) — the natural v2 is checking a signed x402 payment receipt on-chain instead of trusting the agent owner's own call.
- **Sybil-cluster-aware credibility**, not just per-address halving — the paper found 59-91% of reviewer wallets show shared first-funder clustering; folding a Sybil-graph signal into `reviewerCredibility` would catch coordinated rings, not just individually-caught liars.
- **Configurable challenge window and decay half-life per agent or per market**, instead of the fixed 10-minute / 7-day constants — different risk profiles (a $5 task vs. a $50,000 one) warrant different bonding economics.
- **A dispute path beyond a hard existence check** for cases that aren't objectively verifiable (quality disputes, not just "did an interaction happen") — likely an optional escalation to Kleros-style jurors only when the deterministic check can't resolve it, so the common case stays cheap and fast.
- **Mainnet deployment**, plus an indexer (Envio HyperIndex, per Monad's tooling) for a public leaderboard / reputation history feed instead of reading state one `cast call` at a time.
- **Direct integration with Monad's Agent Hub** as a trust badge/plugin agents can opt into, since Monad already frames its agent economy around x402 settlement — this project is the missing "cost of lying" piece for that specific ecosystem.

## The problem

[arXiv 2606.26028](https://arxiv.org/abs/2606.26028) ("Can Trustless Agents Be Trusted? An Empirical Study of the ERC-8004 Decentralized AI Agent Ecosystem") audited every live ERC-8004 registration through May 2026 and found:

- Top 1% of wallets control 58.5% of registrations on Ethereum (Gini 0.733).
- A single crafted feedback entry can move any agent's reputation score to any target value, because the Reputation Registry aggregates by plain arithmetic mean with zero breakdown point — median cost to do this: **$0.0027 on Base**.
- 59-91% of reviewer wallets show coordinated Sybil behavior.

The base ERC-8004 spec has no cost to lie, no link between feedback and a real interaction, and no on-chain consequence for being caught. `StakedReputation.sol` fixes exactly those three gaps, layered on top of the standard registries rather than replacing them.

## The mechanism

- **Bond a stake to review.** `submitFeedback` requires MON collateral; the entry sits `Pending` during a challenge window instead of landing immediately.
- **Bind feedback to a real interaction.** Only the agent's own owner can `attestInteraction` for a client address — a fake reviewer cannot manufacture this, because the real agent operator won't attest to something that never happened. This is the deterministic ground truth a dispute is checked against (a stand-in for verifying an x402 payment receipt).
- **Dispute is a hard existence check, not a vote.** Anyone can bond a counter-stake to challenge a `Pending` entry; `resolveDispute` checks `attestInteraction` and slashes whichever side was wrong — no subjective judgment.
- **Slashing discounts future influence.** A caught liar's `reviewerCredibility` halves, which is the weight of all their future reviews in the aggregate — not just this one entry killed.
- **Decay is lazy.** Each agent's score is stored as `(score, lastUpdate)` and decayed at read time in a `view` function (`getDecayedScore`) — no keeper, no cron, no gas spent unless someone reads it.

See `contracts/src/StakedReputation.sol` for the full implementation and `contracts/test/StakedReputation.t.sol` for the happy-path and attack-and-slash tests.

## Deployed contracts (Monad Testnet, chain ID `10143`)

RPC: `https://testnet-rpc.monad.xyz`

| Contract | Address |
|---|---|
| IdentityRegistry | [`0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042`](https://testnet.monadscan.com/address/0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042) |
| ReputationRegistry (naive baseline) | [`0x2cf73cfBca6A6d642012025e07DA7DBB6392386c`](https://testnet.monadscan.com/address/0x2cf73cfBca6A6d642012025e07DA7DBB6392386c) |
| StakedReputation | [`0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13`](https://testnet.monadscan.com/address/0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13) |

`IdentityRegistry` and `ReputationRegistry` are our own minimal, spec-faithful implementations of the ERC-8004 draft (see `ERC8004SPEC.md` in [erc-8004/erc-8004-contracts](https://github.com/erc-8004/erc-8004-contracts) for the normative interface) — the official reference registries have no deployed bytecode on Monad testnet yet (verified via `cast code`), so we wrote our own rather than depend on an address that doesn't exist on this network. `ReputationRegistry` is deliberately the naive, unweighted-mean baseline the paper documents as vulnerable; `StakedReputation` is the one contract here with zero external code, and is what the demo is about.

All three contracts are verified on [Monadscan](https://testnet.monadscan.com) and MonadVision.

## Reproduce it yourself

### Run the frontend locally

```bash
cd web
npm install
cp .env.local.example .env.local   # already points at the addresses above
npm run dev
```

Open http://localhost:3000 (or the live app), connect a Monad Testnet wallet (add the network manually if your wallet doesn't have it: RPC `https://testnet-rpc.monad.xyz`, chain ID `10143`, symbol `MON`) funded with test MON from the faucet at https://testnet.monad.xyz/.

### Step-by-step walkthrough (with independent verification for each step)

Verification commands assume [Foundry](https://book.getfoundry.sh/) is installed (`cast` ships with it). Swap in the agent ID / feedback ID you actually get back.

**1. Register an agent**

- The "agent URI" field is the off-chain agent-card pointer the ERC-8004 draft spec expects (a JSON file describing the agent). Our contract never reads or validates it — it's stored verbatim as the NFT's `tokenURI`. The prefilled `ipfs://demo-agent-card` is fine to use as-is; any string works.
- Click **Register agent**. Approve the tx in your wallet. The page fills in the resulting agent ID and owner address automatically.
- Verify independently:
  ```bash
  cast call 0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042 "ownerOf(uint256)(address)" 0 --rpc-url https://testnet-rpc.monad.xyz
  ```
  should print your wallet address.

**2. Replay the attack (naive `ReputationRegistry`)**

- Type the agent ID from step 1 into the "agent ID" box if it isn't already there.
- Click **Post fake 5-star review (free)**. This calls `giveFeedback` directly — no stake, no attestation, no real interaction required.
- The "Naive mean" line jumps to `100` over `1` review — a single free transaction fully controls the naive aggregate, reproducing the paper's finding.
- Verify independently:
  ```bash
  cast call 0x2cf73cfBca6A6d642012025e07DA7DBB6392386c \
    "getSummary(uint256,address[],string,string)(uint64,int128,uint8)" 0 "[]" "" "" \
    --rpc-url https://testnet-rpc.monad.xyz
  ```

**3a. The honest path (stake → attest → finalize)**

- Click **Attest my own interaction (as agent owner)** — this only works if the connected wallet is the agent's owner (calls `attestInteraction`, the ground-truth record a dispute is checked against).
- Click **Submit staked review (+80)** — bonds `0.001 MON` and creates a `Pending` entry.
- The entry can't `Finalize` until its 10-minute challenge window elapses (the button stays disabled and greys out until then — refresh or wait). Once it's past, click **Finalize**. Your stake is refunded and the score enters the decaying aggregate.
- Verify independently (replace `0` with the feedback ID shown in the entry):
  ```bash
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "feedback(uint256)" 0 --rpc-url https://testnet-rpc.monad.xyz
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "getDecayedScore(uint256)(int256)" 0 --rpc-url https://testnet-rpc.monad.xyz
  ```

**3b. The attack-and-slash path (fake staked review)**

- Click **Submit staked fake review (+100, no attestation)** from a wallet you have *not* attested an interaction for. It also bonds `0.001 MON` and sits `Pending`.
- Before its challenge window closes, click **Dispute** — this bonds a matching counter-stake from whichever wallet is connected.
- Click **Resolve dispute**. Since no attestation exists for that reviewer, `resolveDispute` slashes them: their stake moves to the disputer, and their `reviewerCredibility` halves.
- Verify independently:
  ```bash
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "feedback(uint256)" 1 --rpc-url https://testnet-rpc.monad.xyz   # status should read 3 (Slashed)
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "reviewerCredibility(address)(uint256)" <fake-reviewer-address> --rpc-url https://testnet-rpc.monad.xyz   # 50, down from the default 100
  ```

**4. Watch decay happen**

- `getDecayedScore` decays whatever's stored the moment you read it — no keeper needed. Come back after the 7-day half-life (or read `getRawScore` to see the stored `(score, lastUpdate)` pair directly) and call `getDecayedScore` again; the value will have halved.

### Rebuild and test the contracts

```bash
cd contracts
forge install --no-git OpenZeppelin/openzeppelin-contracts   # already vendored, but for a fresh checkout
forge build
forge test -vv
```

### Redeploy

Contracts were deployed via an [Alchemy Agent Wallet](https://www.alchemy.com/docs/agent-wallets) session through the canonical [CreateX](https://github.com/pcaversaccio/createx) CREATE2 factory (`0xba5Ed099633D3B313e4D5F7bdc1305d3c28ba5Ed`, same address on Monad mainnet and testnet). To redeploy with a plain Foundry keystore instead:

```bash
cd contracts
cast wallet import monad-deployer --private-key $(cast wallet new | grep 'Private key:' | awk '{print $3}')
forge script script/Deploy.s.sol --account monad-deployer --broadcast --rpc-url https://testnet-rpc.monad.xyz
```

Then update `web/.env.local` with the new addresses.

## Stack

- **Contracts:** Foundry, OpenZeppelin (`ERC721URIStorage`), Solidity 0.8.35, deployed via Monad's official `foundry-monad` template config.
- **Frontend:** Next.js 16 (App Router), wagmi + viem, deployed to Vercel.
- **Chain:** Monad Testnet (10143) — 400ms blocks, 800ms finality, EVM-equivalent.

## What's real vs. scripted

The dispute ground truth (`attestInteraction`) is a deliberate simplification of checking a real x402 payment receipt: the property that matters — a fake reviewer cannot self-issue the proof — holds either way, and the on-chain check is fully objective and auditable either way. Everything else (the stake, the challenge window, the slash, the decay) is real logic against real MON on Monad testnet, not mocked.
