## Contracts

Foundry project, Monad-flavored (`foundry.toml` points at `https://testnet-rpc.monad.xyz`, chain 10143). See the [root README](../README.md) for the project narrative, deployed addresses, and the full reproduction guide.

- `src/IdentityRegistry.sol` — minimal ERC-8004 identity registry (ERC-721 + agentURI).
- `src/ReputationRegistry.sol` — minimal ERC-8004 reputation registry; deliberately the naive unweighted-mean baseline the demo attacks.
- `src/StakedReputation.sol` — the actual innovation: stake-to-review, challenge window, dispute, slash, lazy decay.

### Build & test

```shell
forge build
forge test -vv
```

### Deploy

```shell
cast wallet import monad-deployer --private-key $(cast wallet new | grep 'Private key:' | awk '{print $3}')
forge script script/Deploy.s.sol --account monad-deployer --broadcast --rpc-url https://testnet-rpc.monad.xyz
```

### Verify

Use the Monad verification API (verifies on Monadscan + MonadVision in one call) rather than `forge verify-contract` directly:

```shell
forge verify-contract <address> src/<Contract>.sol:<Contract> --chain 10143 --show-standard-json-input > /tmp/standard-input.json
cat out/<Contract>.sol/<Contract>.json | jq '.metadata' > /tmp/metadata.json
# then POST { chainId, contractAddress, contractName, compilerVersion, standardJsonInput, foundryMetadata } to
# https://agents.devnads.com/v1/verify
```
