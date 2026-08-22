import { NextResponse } from "next/server";
import { createPublicClient, http, decodeEventLog, type Abi, type Log } from "viem";
import { monadTestnet } from "@/lib/chain";
import identityAbiJson from "@/abi/IdentityRegistry.json";
import reputationAbiJson from "@/abi/ReputationRegistry.json";
import stakedAbiJson from "@/abi/StakedReputation.json";
import {
  IDENTITY_REGISTRY_ADDRESS,
  REPUTATION_REGISTRY_ADDRESS,
  STAKED_REPUTATION_ADDRESS,
} from "@/lib/contracts";

const identityAbi = identityAbiJson as Abi;
const reputationAbi = reputationAbiJson as Abi;
const stakedAbi = stakedAbiJson as Abi;

type ContractKey = "identity" | "reputation" | "staked";
const CONTRACTS: { address: `0x${string}`; abi: Abi; key: ContractKey; events: Set<string> }[] = [
  { address: IDENTITY_REGISTRY_ADDRESS, abi: identityAbi, key: "identity", events: new Set(["Registered", "URIUpdated"]) },
  { address: REPUTATION_REGISTRY_ADDRESS, abi: reputationAbi, key: "reputation", events: new Set(["NewFeedback"]) },
  {
    address: STAKED_REPUTATION_ADDRESS,
    abi: stakedAbi,
    key: "staked",
    events: new Set(["InteractionAttested", "FeedbackSubmitted", "FeedbackFinalized", "FeedbackDisputed", "DisputeResolved"]),
  },
];

// ponytail: this RPC caps eth_getLogs at 100 blocks/call (confirmed via direct probe),
// so "recent" is fetched in 100-block chunks over a bounded window rather than full
// history — upgrade to a real indexer (Envio) if this ever needs to go back further.
const CHUNK_BLOCKS = 100n;
const WINDOW_BLOCKS = 5_000n; // ~33 minutes of Monad's 400ms blocks
const CONCURRENCY = 8;
const CACHE_MS = 15_000;

const client = createPublicClient({ chain: monadTestnet, transport: http() });

export type ActivityItem = {
  event: string;
  args: Record<string, string>;
  blockNumber: string;
  txHash: string;
};

let cache: { at: number; data: Record<ContractKey, ActivityItem[]> } | null = null;
let inflight: Promise<Record<ContractKey, ActivityItem[]>> | null = null;

async function fetchAll(): Promise<Record<ContractKey, ActivityItem[]>> {
  const latest = await client.getBlockNumber();
  const from = latest > WINDOW_BLOCKS ? latest - WINDOW_BLOCKS : 0n;

  const ranges: [bigint, bigint][] = [];
  for (let start = from; start <= latest; start += CHUNK_BLOCKS) {
    const end = start + CHUNK_BLOCKS - 1n > latest ? latest : start + CHUNK_BLOCKS - 1n;
    ranges.push([start, end]);
  }

  const logs: Log[] = [];
  for (let i = 0; i < ranges.length; i += CONCURRENCY) {
    const batch = ranges.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(([fromBlock, toBlock]) =>
        client.getLogs({ fromBlock, toBlock, address: CONTRACTS.map((c) => c.address) }),
      ),
    );
    for (const r of results) logs.push(...r);
  }

  const grouped: Record<ContractKey, ActivityItem[]> = { identity: [], reputation: [], staked: [] };

  for (const log of logs) {
    const contract = CONTRACTS.find((c) => c.address.toLowerCase() === log.address.toLowerCase());
    if (!contract) continue;
    try {
      const decoded = decodeEventLog({ abi: contract.abi, data: log.data, topics: log.topics });
      if (!decoded.eventName || !contract.events.has(decoded.eventName)) continue;
      const args: Record<string, string> = {};
      for (const [k, v] of Object.entries(decoded.args ?? {})) {
        args[k] = String(v);
      }
      grouped[contract.key].push({
        event: decoded.eventName ?? "Unknown",
        args,
        blockNumber: (log.blockNumber ?? 0n).toString(),
        txHash: log.transactionHash ?? "",
      });
    } catch {
      // topic didn't match any event in this contract's ABI — ignore
    }
  }

  for (const key of Object.keys(grouped) as ContractKey[]) {
    grouped[key].sort((a, b) => Number(BigInt(b.blockNumber) - BigInt(a.blockNumber)));
    grouped[key] = grouped[key].slice(0, 20);
  }

  return grouped;
}

export async function GET() {
  if (cache && Date.now() - cache.at < CACHE_MS) {
    return NextResponse.json(cache.data);
  }
  // Collapse concurrent requests during a refresh into one shared fetch, so a burst of
  // visitors hitting a cold cache doesn't each trigger their own 50-chunk RPC sweep.
  if (!inflight) {
    inflight = fetchAll().finally(() => {
      inflight = null;
    });
  }
  const data = await inflight;
  cache = { at: Date.now(), data };
  return NextResponse.json(data);
}
