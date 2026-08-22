# Reputation Slasher

A staked, disputable, decaying reputation **protocol** for [ERC-8004](https://github.com/erc-8004/erc-8004-contracts) agents, live on Monad Testnet.

**Live app:** https://reputation-slasher.vercel.app
**Repo:** https://github.com/adysingh5711/Reputation-Slasher

## Quick start (just use the app, no reading required)

1. Open https://reputation-slasher.vercel.app/app
2. Get free test MON from https://faucet.monad.xyz/ (needs a wallet address - see step 3 first if you don't have one).
3. Click **Connect wallet** (MetaMask or similar). If it asks to add a network, use RPC `https://testnet-rpc.monad.xyz`, chain ID `10143`, symbol `MON`.
4. Click **Register agent** - approve the transaction. This is a real on-chain transaction, watch it confirm.
5. Click **Post fake 5-star review (free)** - this is the attack the whole project responds to; watch the naive score jump to 100 for free.
6. Click **Submit staked fake review**, then **Dispute**, then **Resolve dispute** - watch the fake reviewer's stake get slashed.
7. Scroll to "Recent on-chain activity" to see the same events, permanently, from any browser.

Want to understand *why* any of that matters, or verify each step independently on-chain? Keep reading below. Nothing past this point is required just to use the app.

## New to AI agents or crypto? Start here

This sits at the intersection of two things that might both be unfamiliar, so here's the two-minute version before anything else.

**What's an "AI agent," and why would it need an identity on a blockchain?**
An AI agent is software that acts on its own - books things, pays for things, negotiates with other agents - without a human clicking every button. As more of these start transacting with each other and with people, something needs to answer two questions before anyone trusts one: *which agent, exactly, is this?* and *has it done good work before?* ERC-8004 is a draft internet standard that answers the first question (an on-chain "ID card" for an agent) and attempts the second (a public place to leave and read feedback about it - like a rating).

**Some blockchain basics, one line each:**
- A **blockchain** is a shared, public record book that anyone can add to (for a small fee) and nobody can secretly edit afterward.
- A **smart contract** is a small program stored on that record book. It's a fixed set of rules that runs the same way for everyone - there's no owner who can quietly change it later, which is why "the rules are the rules" here in a way a normal app can't promise.
- A **wallet** is your key into that record book: an address plus a way to sign actions, roughly like an email address plus a password.
- **Monad** is the specific blockchain this runs on; **MON** is its currency, the same way ETH is Ethereum's.
- A **testnet** is a free practice copy of a blockchain, where the currency is worthless on purpose so people can build and break things without risking real money. Everything here runs on Monad's testnet.
- **Gas** is the small fee - paid in MON here - that every on-chain action costs. Pennies' worth on a testnet, since the MON itself is free from a faucet.

**So what do "staking" and "slashing" mean?**
- **Staking** means putting down a small refundable deposit before you're allowed to post a review - like a $20 deposit that comes back once nobody disputes what you said.
- **Slashing** means losing that deposit because you got caught lying - someone challenged your review, proved you never actually interacted with the agent, and your deposit goes to them instead of back to you.

With that in place, the rest of this README should read normally.

## The problem

[arXiv 2606.26028](https://arxiv.org/abs/2606.26028) ("Can Trustless Agents Be Trusted? An Empirical Study of the ERC-8004 Decentralized AI Agent Ecosystem") audited every live ERC-8004 registration through May 2026 and found:

- Top 1% of wallets control 58.5% of registrations on Ethereum (Gini 0.733) - registration is concentrated in very few hands, not evenly spread out.
- A single crafted feedback entry can move any agent's reputation score to any target value. Why: the Reputation Registry averages every review it's ever received with a plain arithmetic mean, and a plain mean has "zero breakdown point" - a fancy way of saying even one extreme fake entry can drag the whole average wherever you want, since nothing caps how much influence a single review can have. Median cost to do this: **$0.0027 on Base** (that's a third of a cent).
- 59-91% of reviewer wallets show coordinated Sybil behavior - "Sybil" means one person quietly controlling many wallets and using them to look like many independent reviewers agreeing with each other, when it's really just one actor talking to itself.

In plain terms: imagine online reviews where anyone can post a glowing 5-star review for a product they've never touched, for a fraction of a cent, with no way to ever undo it. The base ERC-8004 spec has no cost to lie, no link between feedback and a real interaction, and no on-chain consequence for being caught. `StakedReputation.sol` - this project's actual contribution - fixes exactly those three gaps, layered on top of the standard registries rather than replacing them: a second reputation number where posting a fake review costs a real deposit instead of nothing, and getting caught costs that deposit for good.

## What this is

Three permissionless smart contracts, not just a UI:

- `IdentityRegistry.sol` and `ReputationRegistry.sol` - minimal, from-scratch implementations of the ERC-8004 draft standard. `ReputationRegistry` is deliberately the naive, unweighted-mean baseline described above - the vulnerability, reproduced live, not a strawman.
- `StakedReputation.sol` - the actual contribution: an independent contract, zero external code, that adds staking, a challenge window, owner-attested ground truth, and slashing on top.

All three are deployed and callable by anyone directly on-chain - the Next.js app in `web/` is one client built against them, not the thing itself. Any wallet, script, or other agent can call `submitFeedback` or `disputeFeedback` without ever touching our frontend, which is what makes "protocol" the right word here rather than "app." It's a hackathon-scoped protocol though - no governance, no upgradeability, fixed constants (10-minute challenge window, 7-day decay half-life).

This is **not** an upgrade to ERC-8004 itself - the standard is untouched. `StakedReputation` is an opt-in extension layer: the base `IdentityRegistry`/`ReputationRegistry` pair still works exactly as the draft spec defines, naive mean and all, and any existing ERC-8004 tooling keeps working unmodified. `StakedReputation` reads `IdentityRegistry.ownerOf` only to confirm an agent exists and to gate who can attest an interaction - it never modifies, wraps, or replaces either base registry. A client that wants a harder-to-game signal calls `StakedReputation.getDecayedScore(agentId)` instead of, or alongside, the naive `getSummary()` mean - the way a credit bureau sits beside a bank rather than replacing the currency.

## The actors

Everything above, as one sequence: who does what, in what order, and what happens on each fork.

```mermaid
sequenceDiagram
    actor Attacker
    actor Owner as Agent Owner
    actor Reviewer
    actor Disputer
    participant Identity as IdentityRegistry
    participant Naive as ReputationRegistry (naive)
    participant Staked as StakedReputation

    Owner->>Identity: register(agentURI)
    Identity-->>Owner: agentId (ERC-721 minted)

    Note over Attacker,Naive: The vulnerability (arXiv 2606.26028) - reproduced live
    Attacker->>Naive: giveFeedback(agentId, 100) - no stake, no proof of use
    Naive->>Naive: naive mean = 100, instantly, for a third of a cent

    Note over Owner,Staked: The fix
    Owner->>Staked: attestInteraction(agentId, Reviewer)
    Note right of Staked: ground truth - only the real agent owner can do this

    Reviewer->>Staked: submitFeedback(agentId, value) + stake
    Note over Staked: entry is Pending for a 10-minute challenge window

    alt Nobody disputes
        Reviewer->>Staked: finalizeFeedback(id)
        Staked->>Reviewer: stake refunded
        Note over Staked: score updated (decaying aggregate)
    else Disputer challenges within the window
        Disputer->>Staked: disputeFeedback(id) + matching stake
        Disputer->>Staked: resolveDispute(id)
        alt attestation exists (reviewer was honest)
            Staked->>Reviewer: own stake + disputer's stake refunded
            Note over Staked: review finalizes into the score
        else no attestation (reviewer was lying)
            Staked->>Disputer: reviewer's stake + own stake, as a bounty
            Note over Staked: review discarded, reviewerCredibility halved
        end
    end
```

The rest of this section walks through the same flow in prose, with the exact function names and edge cases a diagram can't show.

### Who actually posts a review?

In the intended real-world flow, the reviewer is whoever just used the agent - the client of an AI agent's service, the same way you'd leave a review after a purchase, not a random third party. The contract itself doesn't enforce that (anyone with MON can call `submitFeedback`), the same way nothing stops a random person from writing an Amazon review for a product they never bought. What changes is the cost and consequence of doing that dishonestly.

### How a review gets from "posted" to "counted"

1. **A reviewer bonds a stake to post feedback.** `submitFeedback(agentId, value)` requires a MON deposit. The entry sits `Pending` - visible, but not yet part of the aggregate score - for a 10-minute challenge window.
2. **Nothing happens automatically.** If nobody challenges it before the window closes, anyone can call `finalizeFeedback`: the reviewer's stake is refunded in full, and the value now counts toward the agent's decaying score. This is the common, no-drama path - most honest reviews should end here.
3. **Anyone can dispute it during the window**, by bonding a matching stake of their own via `disputeFeedback`. This is the only way a review's fate changes from "will auto-finalize."

### How a dispute is actually decided (the "verification" step)

This is a deterministic on-chain check, not a vote or a jury: `resolveDispute` asks one yes/no question - *has the agent's own owner called `attestInteraction` for this reviewer's address?* That attestation is the ground truth: only the real agent operator can create it, so a reviewer who never interacted with the agent cannot manufacture one. (In this demo `attestInteraction` is a manual owner action - a stand-in for automatically checking a real x402 payment receipt, see "What's real vs. scripted" below.)

Two outcomes, both settled immediately, on-chain, in `resolveDispute`:
- **Attestation exists → the reviewer was telling the truth.** Their own stake is refunded, their review finalizes into the score as normal, *and* the disputer's stake is forfeited to them - a bad-faith challenge costs the challenger, not the honest reviewer.
- **No attestation → the reviewer was lying.** Their stake is forfeited to the disputer as a bounty, the review is thrown out (never enters the score), and their `reviewerCredibility` is halved, discounting every review they post from now on, not just this one.

Separately, anyone can also independently re-verify any of this after the fact by reading the contract directly - see the `cast call` commands in the walkthrough below. That's a different thing from the on-chain dispute check above: one is the protocol deciding a dispute automatically, the other is a human double-checking the protocol's own state from outside it.

### So why would anyone bother reviewing, if it costs money?

Being honest here: for a truthful reviewer, the mechanism is designed to cost nothing in expectation - your stake comes back on finalize, and you can even profit if someone wrongly disputes you. What it does **not** currently do is pay reviewers anything extra for showing up and reviewing in the first place. That's a real, unsolved piece of this design, not just a documentation gap: today the incentive to review is "no downside," not "a reason to bother." A production version of this would likely need to add an actual reward - e.g. a small cut of the agent's future fees routed to good-standing reviewers, or making review participation a prerequisite for something the reviewer wants (access, a discount, a rating boost of their own) - to get organic reviews rather than relying on people reviewing out of goodwill. Lying, on the other hand, has a very concrete disincentive: a real deposit, lost for good, the moment you're caught.

### Decay, independent of all of the above

Once a review is finalized, it doesn't sit at full weight forever. Each agent's score is stored as just `(value, when it was last updated)`, and a read-only function (`getDecayedScore`) computes what it should be worth *right now* on demand - old reviews quietly matter less the longer nobody adds a new one, at zero extra gas cost, since nothing is spent unless someone actually reads the score.

See `contracts/src/StakedReputation.sol` for the full implementation and `contracts/test/StakedReputation.t.sol` for the happy-path and attack-and-slash tests.

## Where this fits

Anywhere something reads an ERC-8004 agent's reputation to decide whether to trust it, that decision is only as good as the number it's reading. Today that number is free to fake; `StakedReputation` gives the same decision a second number that costs real money to fake and gets automatically discounted the moment a lie is caught. Concretely:

- **An agent marketplace or directory** calls `getDecayedScore(agentId)` instead of (or alongside) the raw ERC-8004 average, and shows that.
- **A payment or task-routing flow** checks the score before committing, the way you'd check a credit score before extending credit.
- **`attestInteraction`** - currently a manual owner action - could fire automatically off a real x402 payment receipt instead, closing the loop without anyone clicking anything.
- **The stake/dispute/slash pattern isn't agent-specific.** The same three contracts work for any "anyone can claim anything for free" problem - product reviews, freelance ratings, any feedback system that needs a cost to lying.
- **Any team can deploy their own copy.** `StakedReputation` only needs an `IdentityRegistry` address in its constructor - no permission from us required.

What's still missing before any of that is production-ready: real receipt-based attestation instead of self-report (see the incentive gap above, too), Sybil-aware credibility rather than one address at a time, configurable stake/timing per market instead of fixed constants, and a mainnet deployment.

## Deployed contracts (Monad Testnet, chain ID `10143`)

RPC: `https://testnet-rpc.monad.xyz`

| Contract | Address |
|---|---|
| IdentityRegistry | [`0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042`](https://testnet.monadscan.com/address/0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042) |
| ReputationRegistry (naive baseline) | [`0x2cf73cfBca6A6d642012025e07DA7DBB6392386c`](https://testnet.monadscan.com/address/0x2cf73cfBca6A6d642012025e07DA7DBB6392386c) |
| StakedReputation | [`0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13`](https://testnet.monadscan.com/address/0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13) |

We wrote `IdentityRegistry` and `ReputationRegistry` ourselves rather than depending on ERC-8004's official reference registries, because those have no deployed bytecode on Monad testnet yet (verified via `cast code`) - not because anything needed modifying. See `ERC8004SPEC.md` in [erc-8004/erc-8004-contracts](https://github.com/erc-8004/erc-8004-contracts) for the normative interface we followed.

All three contracts are verified on [Monadscan](https://testnet.monadscan.com) and MonadVision.

## Activity feed / indexer

The live app's "Recent on-chain activity" section is backed by an [Envio HyperIndex](https://envio.dev) indexer, deployed separately at [adysingh5711/reputation-slasher-indexer](https://github.com/adysingh5711/reputation-slasher-indexer). It watches all three contracts from their deploy block, decodes every event into one generic `ActivityEvent` row (contract, event name, JSON-encoded args, block, tx hash), and exposes it over a GraphQL endpoint the frontend queries directly (`web/src/lib/indexer.ts`, `NEXT_PUBLIC_INDEXER_URL`).

This replaced an earlier version that scanned `eth_getLogs` directly from the frontend's own serverless route. That approach hit two hard limits on Monad's public testnet RPC: `eth_getLogs` is capped at 100 blocks per call, and the endpoint rate-limits at 25 requests/second - so covering more than a recent, narrow window of blocks meant hundreds of paced calls per page load, which is both slow and prone to 500s under load (confirmed in production, not just locally). A real indexer moves that scanning into a continuously-running background service instead of doing it live on every request.

## Reproduce it yourself

### Run the frontend locally

```bash
cd web
npm install
cp .env.local.example .env.local   # already points at the addresses above
npm run dev
```

Open http://localhost:3000 (or the live app), connect a Monad Testnet wallet (add the network manually if your wallet doesn't have it: RPC `https://testnet-rpc.monad.xyz`, chain ID `10143`, symbol `MON`) funded with test MON from the faucet at https://faucet.monad.xyz/.

### Step-by-step walkthrough (with independent verification for each step)

Verification commands assume [Foundry](https://book.getfoundry.sh/) is installed (`cast` ships with it). Swap in the agent ID / feedback ID you actually get back.

**1. Register an agent**

- The "agent URI" field is the off-chain agent-card pointer the ERC-8004 draft spec expects (a JSON file describing the agent). Our contract never reads or validates it - it's stored verbatim as the NFT's `tokenURI`. The prefilled `ipfs://demo-agent-card` is fine to use as-is; any string works.
- Click **Register agent**. Approve the tx in your wallet. The page fills in the resulting agent ID and owner address automatically.
- Verify independently:
  ```bash
  cast call 0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042 "ownerOf(uint256)(address)" 0 --rpc-url https://testnet-rpc.monad.xyz
  ```
  should print your wallet address.

**2. Replay the attack (naive `ReputationRegistry`)**

- Type the agent ID from step 1 into the "agent ID" box if it isn't already there.
- Click **Post fake 5-star review (free)**. This calls `giveFeedback` directly - no stake, no attestation, no real interaction required.
- The "Naive mean" line jumps to `100` over `1` review - a single free transaction fully controls the naive aggregate, reproducing the paper's finding.
- Verify independently:
  ```bash
  cast call 0x2cf73cfBca6A6d642012025e07DA7DBB6392386c \
    "getSummary(uint256,address[],string,string)(uint64,int128,uint8)" 0 "[]" "" "" \
    --rpc-url https://testnet-rpc.monad.xyz
  ```

**3a. The honest path (stake → attest → finalize)**

- Click **Attest my own interaction (as agent owner)** - this only works if the connected wallet is the agent's owner (calls `attestInteraction`, the ground-truth record a dispute is checked against).
- Click **Submit staked review (+80)** - bonds `0.001 MON` and creates a `Pending` entry.
- The entry can't `Finalize` until its 10-minute challenge window elapses (the button stays disabled and greys out until then - refresh or wait). Once it's past, click **Finalize**. Your stake is refunded and the score enters the decaying aggregate.
- Verify independently (replace `0` with the feedback ID shown in the entry):
  ```bash
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "feedback(uint256)" 0 --rpc-url https://testnet-rpc.monad.xyz
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "getDecayedScore(uint256)(int256)" 0 --rpc-url https://testnet-rpc.monad.xyz
  ```

**3b. The attack-and-slash path (fake staked review)**

- Click **Submit staked fake review (+100, no attestation)** from a wallet you have *not* attested an interaction for. It also bonds `0.001 MON` and sits `Pending`.
- Before its challenge window closes, click **Dispute** - this bonds a matching counter-stake from whichever wallet is connected.
- Click **Resolve dispute**. Since no attestation exists for that reviewer, `resolveDispute` slashes them: their stake moves to the disputer, and their `reviewerCredibility` halves.
- Verify independently:
  ```bash
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "feedback(uint256)" 1 --rpc-url https://testnet-rpc.monad.xyz   # status should read 3 (Slashed)
  cast call 0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13 "reviewerCredibility(address)(uint256)" <fake-reviewer-address> --rpc-url https://testnet-rpc.monad.xyz   # 50, down from the default 100
  ```

**4. Watch decay happen**

- `getDecayedScore` decays whatever's stored the moment you read it - no keeper needed. Come back after the 7-day half-life (or read `getRawScore` to see the stored `(score, lastUpdate)` pair directly) and call `getDecayedScore` again; the value will have halved.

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
- **Indexer:** Envio HyperIndex, deployed to Envio Cloud, queried over GraphQL - separate repo, see above.
- **Chain:** Monad Testnet (10143) - 400ms blocks, 800ms finality, EVM-equivalent.

## What's real vs. scripted

The dispute ground truth (`attestInteraction`) is a deliberate simplification of checking a real x402 payment receipt: the property that matters - a fake reviewer cannot self-issue the proof - holds either way, and the on-chain check is fully objective and auditable either way. Everything else (the stake, the challenge window, the slash, the decay) is real logic against real MON on Monad testnet, not mocked.
