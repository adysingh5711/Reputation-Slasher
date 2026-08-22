# Build Checklist — Reputation Slasher (Tier 0)

Tracking implementation of `plan.md` §4 Tier 0 scope. Checked off as each step lands.

- [ ] Repo scaffolded (contracts/ + web/), git initialized
- [ ] Foundry project set up for Monad testnet (chain 10143)
- [ ] OpenZeppelin contracts installed as dependency
- [ ] Minimal ERC-8004 Identity Registry (ERC-721 + agentURI)
- [ ] Minimal ERC-8004 Reputation Registry (giveFeedback / getSummary)
- [ ] `StakedReputation.sol` — stake-to-review, challenge window, dispute, slash, lazy decay view (zero external code, our actual innovation)
- [ ] Foundry tests: happy path (stake → finalize) and attack path (fake review → dispute → slash)
- [ ] Contracts deployed to Monad Testnet
- [ ] Contracts verified on Monad explorer
- [ ] Frontend scaffolded (Next.js + wagmi), wired to deployed contracts
- [ ] Frontend flow: register agent → stake feedback → replay fake review → dispute → slash → decayed score display
- [ ] Frontend publicly hosted
- [ ] README: live URL, contract addresses, chain ID/RPC, reproduction steps, arXiv-grounded mechanism explanation
- [ ] `.monskills` metadata file
