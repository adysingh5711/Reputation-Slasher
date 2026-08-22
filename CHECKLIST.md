# Build Checklist — Reputation Slasher (Tier 0)

Tracking implementation of `plan.md` §4 Tier 0 scope. Checked off as each step lands.

- [x] Repo scaffolded (contracts/ + web/), git initialized
- [x] Foundry project set up for Monad testnet (chain 10143)
- [x] OpenZeppelin contracts installed as dependency
- [x] Minimal ERC-8004 Identity Registry (ERC-721 + agentURI)
- [x] Minimal ERC-8004 Reputation Registry (giveFeedback / getSummary)
- [x] `StakedReputation.sol` — stake-to-review, challenge window, dispute, slash, lazy decay view (zero external code, our actual innovation)
- [x] Foundry tests: happy path (stake → finalize) and attack path (fake review → dispute → slash)
- [x] Contracts deployed to Monad Testnet via Alchemy Agent Wallet session + CreateX CREATE2
  - IdentityRegistry: `0x4B2f87d6AfF55cc5D57D449F1B6b5e3F48367042`
  - ReputationRegistry: `0x2cf73cfBca6A6d642012025e07DA7DBB6392386c`
  - StakedReputation: `0x95270C91C8A98afB8ce9fD5c593FE7827CFFfC13`
- [x] Contracts verified on Monad explorer (Monadscan + MonadVision, all 3 contracts)
- [x] Frontend scaffolded (Next.js + wagmi), wired to contracts via env vars
- [x] Frontend flow: register agent → stake feedback → replay fake review → dispute → slash → decayed score display
- [x] Frontend publicly hosted: https://web-psi-beige-flumoony96.vercel.app (temporary Vercel deploy — needs claiming, see note to user)
- [ ] README: live URL, contract addresses, chain ID/RPC, reproduction steps, arXiv-grounded mechanism explanation
- [ ] `.monskills` metadata file
