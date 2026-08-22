# Reputation Slasher

A staked, disputable, decaying reputation layer for [ERC-8004](https://github.com/erc-8004/erc-8004-contracts) agents, live on Monad Testnet.

**Live app:** https://web-psi-beige-flumoony96.vercel.app
**Repo:** https://github.com/adysingh5711/Reputation-Slasher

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

Open http://localhost:3000, connect a Monad Testnet wallet funded with test MON (faucet: https://testnet.monad.xyz/), and:

1. **Register an agent** — mints an ERC-8004 identity NFT.
2. **Replay the attack** — post a fake 5-star review directly on the naive `ReputationRegistry`, for free, with no real interaction. Watch the naive mean move to 100.
3. **Use the fix** — attest a real interaction as the agent owner, submit a staked review, wait out the challenge window (10 minutes), and finalize it into the decaying aggregate. Or submit a *fake* staked review with no attestation, dispute it, and watch `resolveDispute` slash its stake to the disputer and halve the reviewer's credibility.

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
