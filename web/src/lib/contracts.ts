import identityAbi from "@/abi/IdentityRegistry.json";
import reputationAbi from "@/abi/ReputationRegistry.json";
import stakedAbi from "@/abi/StakedReputation.json";

// Filled in after `forge script script/Deploy.s.sol --broadcast`; see README.
export const IDENTITY_REGISTRY_ADDRESS = (process.env.NEXT_PUBLIC_IDENTITY_ADDRESS ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;
export const REPUTATION_REGISTRY_ADDRESS = (process.env.NEXT_PUBLIC_REPUTATION_ADDRESS ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;
export const STAKED_REPUTATION_ADDRESS = (process.env.NEXT_PUBLIC_STAKED_REPUTATION_ADDRESS ??
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

export const identityRegistryContract = {
  address: IDENTITY_REGISTRY_ADDRESS,
  abi: identityAbi,
} as const;

export const reputationRegistryContract = {
  address: REPUTATION_REGISTRY_ADDRESS,
  abi: reputationAbi,
} as const;

export const stakedReputationContract = {
  address: STAKED_REPUTATION_ADDRESS,
  abi: stakedAbi,
} as const;
