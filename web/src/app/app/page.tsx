"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, usePublicClient, useWalletClient } from "wagmi";
import { decodeEventLog, formatEther, isAddressEqual, type Abi, type Address, zeroHash } from "viem";
import identityAbiJson from "@/abi/IdentityRegistry.json";
import reputationAbiJson from "@/abi/ReputationRegistry.json";
import stakedAbiJson from "@/abi/StakedReputation.json";
import {
  IDENTITY_REGISTRY_ADDRESS,
  REPUTATION_REGISTRY_ADDRESS,
  STAKED_REPUTATION_ADDRESS,
} from "@/lib/contracts";
import { monadTestnet } from "@/lib/chain";
import { queryIndexer } from "@/lib/indexer";

const identityAbi = identityAbiJson as Abi;
const reputationAbi = reputationAbiJson as Abi;
const stakedAbi = stakedAbiJson as Abi;

// Two colors do the work here, matching the landing page's palette: the
// accent purple for a good/normal outcome, and one muted red reserved for
// the single genuinely bad outcome. Pending/Disputed are just neutral
// "in progress" states - they don't need their own hue.
const STATUS_LABELS = ["Pending", "Finalized", "Disputed", "Slashed"] as const;
const STATUS_PILL: Record<string, string> = {
  Pending: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Finalized: "bg-[#6d5ef8]/10 text-[#6d5ef8] border-[#6d5ef8]/20",
  Disputed: "bg-zinc-100 text-zinc-600 border-zinc-200",
  Slashed: "bg-red-50 text-red-600 border-red-200",
};
const STATUS_HINT: Record<string, string> = {
  Pending: "Visible, not yet counted - sits in its challenge window.",
  Finalized: "Window closed unchallenged - now part of the decaying score.",
  Disputed: "Someone bonded a counter-stake - awaiting resolution.",
  Slashed: "Caught lying - stake moved to the disputer, credibility halved.",
};

function formatDuration(totalSeconds: number) {
  const s = Math.max(0, totalSeconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

type Feedback = {
  agentId: bigint;
  reviewer: Address;
  value: number;
  stake: bigint;
  challengeEnds: bigint;
  status: (typeof STATUS_LABELS)[number];
  disputer: Address;
};

function explorerTxUrl(hash: string) {
  return `${monadTestnet.blockExplorers.default.url}/tx/${hash}`;
}

type ChainActivityItem = {
  event: string;
  args: Record<string, string>;
  blockNumber: string;
  txHash: string;
};
type ChainActivity = { identity: ChainActivityItem[]; reputation: ChainActivityItem[]; staked: ChainActivityItem[] };
type IndexedEvent = { contract: string; event: string; args: string; blockNumber: string; txHash: string };

function shortAddr(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function describeEvent(item: ChainActivityItem): string {
  const a = item.args;
  switch (item.event) {
    case "Registered":
      return `Agent #${a.agentId} registered · owner ${shortAddr(a.owner)}`;
    case "URIUpdated":
      return `Agent #${a.agentId} URI updated by ${shortAddr(a.updatedBy)}`;
    case "NewFeedback":
      return `Feedback on agent #${a.agentId}: value ${a.value} from ${shortAddr(a.client)}`;
    case "InteractionAttested":
      return `Interaction attested · agent #${a.agentId} ↔ ${shortAddr(a.client)}`;
    case "FeedbackSubmitted":
      return `#${a.feedbackId} submitted · agent #${a.agentId}, value ${a.value}, by ${shortAddr(a.reviewer)}`;
    case "FeedbackFinalized":
      return `#${a.feedbackId} finalized`;
    case "FeedbackDisputed":
      return `#${a.feedbackId} disputed by ${shortAddr(a.disputer)}`;
    case "DisputeResolved":
      return `#${a.feedbackId} resolved - reviewer ${a.reviewerWasHonest === "true" ? "vindicated" : "slashed"}`;
    default:
      return item.event;
  }
}

function ActivityColumn({ title, items }: { title: string; items: ChainActivityItem[] }) {
  return (
    <div className="flex-1 min-w-56">
      <h3 className="text-xs font-medium uppercase tracking-wide text-zinc-500">{title}</h3>
      <ul className="mt-2 space-y-2">
        {items.length === 0 && <li className="text-xs text-zinc-400">No recent events.</li>}
        {items.map((it, i) => (
          <li key={`${it.txHash}-${i}`} className="text-xs text-zinc-600">
            <a href={explorerTxUrl(it.txHash)} target="_blank" rel="noreferrer" className="hover:underline">
              {describeEvent(it)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Step({
  n,
  last = false,
  accent = "border-black/10 bg-[#f3f2ef]",
  children,
}: {
  n: number;
  last?: boolean;
  accent?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <div className="flex flex-col items-center">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#6d5ef8] text-sm font-medium text-white">
          {n}
        </div>
        {!last && <div className="mt-2 w-px flex-1 bg-black/10" />}
      </div>
      <div className={`mb-8 flex-1 rounded-3xl border p-6 ${accent}`}>{children}</div>
    </div>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return <p className="mt-2 text-xs leading-relaxed text-zinc-500">{children}</p>;
}

export default function Home() {
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();

  const [agentId, setAgentId] = useState<bigint | null>(null);
  const [agentOwner, setAgentOwner] = useState<Address | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentUri, setAgentUri] = useState("ipfs://demo-agent-card");
  const [naiveSummary, setNaiveSummary] = useState<{ count: bigint; mean: bigint } | null>(null);
  const [decayedScore, setDecayedScore] = useState<bigint | null>(null);
  const [feedbacks, setFeedbacks] = useState<Record<string, Feedback>>({});
  const [minStake, setMinStake] = useState<bigint | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [chainActivity, setChainActivity] = useState<ChainActivity | null>(null);

  const pushLog = (msg: string) => setLog((l) => [msg, ...l].slice(0, 8));

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      queryIndexer<{ ActivityEvent: IndexedEvent[] }>(
        `{ ActivityEvent(order_by: {blockNumber: desc}, limit: 60) { contract event args blockNumber txHash } }`,
      )
        .then(({ ActivityEvent }) => {
          if (cancelled) return;
          const grouped: ChainActivity = { identity: [], reputation: [], staked: [] };
          for (const row of ActivityEvent) {
            const key = row.contract as keyof ChainActivity;
            grouped[key]?.push({
              event: row.event,
              args: JSON.parse(row.args),
              blockNumber: row.blockNumber,
              txHash: row.txHash,
            });
          }
          setChainActivity(grouped);
        })
        .catch(() => { });
    };
    load();
    const t = setInterval(load, 20_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const t = setInterval(tick, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!publicClient) return;
    publicClient
      .readContract({ address: STAKED_REPUTATION_ADDRESS, abi: stakedAbi, functionName: "MIN_STAKE" })
      .then((v) => setMinStake(v as bigint))
      .catch(() => { });
  }, [publicClient]);

  async function refreshAgent(id: bigint) {
    if (!publicClient) return;
    let owner: Address;
    try {
      owner = (await publicClient.readContract({
        address: IDENTITY_REGISTRY_ADDRESS,
        abi: identityAbi,
        functionName: "ownerOf",
        args: [id],
      })) as Address;
    } catch {
      // ownerOf reverts for a nonexistent agent - clear stale state instead of
      // silently keeping whichever agent's data loaded last.
      setAgentOwner(null);
      setNaiveSummary(null);
      setDecayedScore(null);
      setAgentError(`No agent registered with ID ${id}`);
      return;
    }
    setAgentError(null);
    setAgentOwner(owner);

    const [count, mean] = (await publicClient.readContract({
      address: REPUTATION_REGISTRY_ADDRESS,
      abi: reputationAbi,
      functionName: "getSummary",
      args: [id, [], "", ""],
    })) as [bigint, bigint, number];
    setNaiveSummary({ count, mean });

    const decayed = (await publicClient.readContract({
      address: STAKED_REPUTATION_ADDRESS,
      abi: stakedAbi,
      functionName: "getDecayedScore",
      args: [id],
    })) as bigint;
    setDecayedScore(decayed);
  }

  async function refreshFeedback(id: bigint) {
    if (!publicClient) return;
    const f = (await publicClient.readContract({
      address: STAKED_REPUTATION_ADDRESS,
      abi: stakedAbi,
      functionName: "feedback",
      args: [id],
    })) as [bigint, Address, number, bigint, bigint, number, Address, bigint];
    setFeedbacks((prev) => ({
      ...prev,
      [id.toString()]: {
        agentId: f[0],
        reviewer: f[1],
        value: f[2],
        stake: f[3],
        challengeEnds: f[4],
        status: STATUS_LABELS[f[5]],
        disputer: f[6],
      },
    }));
  }

  async function run(label: string, fn: () => Promise<`0x${string}`>) {
    setBusy(label);
    try {
      // A wallet extension can hang forever on a request (seen in practice with
      // conflicting wallet extensions fighting over window.ethereum) - without a
      // timeout, `busy` never clears and every button on the page stays disabled.
      const hash = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Wallet did not respond in 60s - check for other wallet extensions and try again")), 60_000),
        ),
      ]);
      setLastTx(hash);
      pushLog(`${label} → ${hash.slice(0, 10)}…`);
      await publicClient?.waitForTransactionReceipt({ hash });
      pushLog(`${label} confirmed`);
      return hash;
    } catch (err) {
      pushLog(`${label} failed: ${(err as Error).message.slice(0, 120)}`);
      throw err;
    } finally {
      setBusy(null);
    }
  }

  async function registerAgent() {
    if (!walletClient) return;
    const hash = await run("Register agent", () =>
      walletClient.writeContract({ address: IDENTITY_REGISTRY_ADDRESS, abi: identityAbi, functionName: "register", args: [agentUri] }),
    );
    const receipt = await publicClient!.waitForTransactionReceipt({ hash });
    for (const rawLog of receipt.logs) {
      if (!isAddressEqual(rawLog.address, IDENTITY_REGISTRY_ADDRESS)) continue;
      try {
        const decoded = decodeEventLog({ abi: identityAbi, data: rawLog.data, topics: rawLog.topics, eventName: "Registered" });
        const id = (decoded.args as unknown as { agentId: bigint }).agentId;
        setAgentId(id);
        await refreshAgent(id);
        return;
      } catch {
        // not the event we're looking for
      }
    }
  }

  async function giveFakeFeedback() {
    if (!walletClient || agentId === null) return;
    await run("Post fake 5-star review (naive registry, zero stake)", () =>
      walletClient.writeContract({
        address: REPUTATION_REGISTRY_ADDRESS,
        abi: reputationAbi,
        functionName: "giveFeedback",
        args: [agentId, 100, 0, "quality", "", "", "", zeroHash],
      }),
    );
    await refreshAgent(agentId);
  }

  async function attestInteraction(client: Address) {
    if (!walletClient || agentId === null) return;
    await run("Attest interaction (agent owner only)", () =>
      walletClient.writeContract({
        address: STAKED_REPUTATION_ADDRESS,
        abi: stakedAbi,
        functionName: "attestInteraction",
        args: [agentId, client],
      }),
    );
  }

  async function submitFeedback(value: number) {
    if (!walletClient || agentId === null || minStake === null) return;
    const hash = await run(`Submit staked feedback (value ${value}, stake ${formatEther(minStake)} MON)`, () =>
      walletClient.writeContract({
        address: STAKED_REPUTATION_ADDRESS,
        abi: stakedAbi,
        functionName: "submitFeedback",
        args: [agentId, value],
        value: minStake,
      }),
    );
    const receipt = await publicClient!.waitForTransactionReceipt({ hash });
    for (const rawLog of receipt.logs) {
      if (!isAddressEqual(rawLog.address, STAKED_REPUTATION_ADDRESS)) continue;
      try {
        const decoded = decodeEventLog({ abi: stakedAbi, data: rawLog.data, topics: rawLog.topics, eventName: "FeedbackSubmitted" });
        const feedbackId = (decoded.args as unknown as { feedbackId: bigint }).feedbackId;
        await refreshFeedback(feedbackId);
      } catch {
        // not the event we're looking for
      }
    }
  }

  async function disputeFeedback(feedbackId: bigint) {
    if (!walletClient || minStake === null) return;
    await run("Dispute feedback", () =>
      walletClient.writeContract({
        address: STAKED_REPUTATION_ADDRESS,
        abi: stakedAbi,
        functionName: "disputeFeedback",
        args: [feedbackId],
        value: minStake,
      }),
    );
    await refreshFeedback(feedbackId);
  }

  async function finalizeFeedback(feedbackId: bigint) {
    if (!walletClient) return;
    await run("Finalize feedback", () =>
      walletClient.writeContract({ address: STAKED_REPUTATION_ADDRESS, abi: stakedAbi, functionName: "finalizeFeedback", args: [feedbackId] }),
    );
    await refreshFeedback(feedbackId);
    if (agentId !== null) await refreshAgent(agentId);
  }

  async function resolveDispute(feedbackId: bigint) {
    if (!walletClient) return;
    await run("Resolve dispute (slash or vindicate)", () =>
      walletClient.writeContract({ address: STAKED_REPUTATION_ADDRESS, abi: stakedAbi, functionName: "resolveDispute", args: [feedbackId] }),
    );
    await refreshFeedback(feedbackId);
    if (agentId !== null) await refreshAgent(agentId);
  }

  const feedbackList = Object.values(feedbacks).sort((a, b) => Number(a.agentId - b.agentId));

  return (
    <div className="min-h-screen bg-[#fafaf9] text-[#0a0a0a]">
      <div className="mx-auto flex max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Link
              href="/"
              className="mb-2 inline-block text-xs font-medium text-zinc-500 hover:text-black"
            >
              ← Back to overview
            </Link>
            <h1 className="font-display text-2xl font-medium tracking-tight">
              Reputation Slasher
            </h1>
            <p className="text-sm text-zinc-600">
              A staked, disputable, decaying reputation layer for ERC-8004 - live on Monad Testnet.
            </p>
          </div>
          {isConnected ? (
            <button
              onClick={() => disconnect()}
              className="rounded-full border border-[#6d5ef8]/30 bg-[#6d5ef8]/10 px-4 py-2 text-sm font-medium text-[#6d5ef8] hover:bg-[#6d5ef8]/20"
            >
              {address?.slice(0, 6)}…{address?.slice(-4)} · disconnect
            </button>
          ) : (
            <button
              onClick={() => connect({ connector: connectors[0] })}
              className="rounded-full bg-[#6d5ef8] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a0a0a]"
            >
              Connect wallet
            </button>
          )}
        </header>

        <div className="flex flex-col">
          <Step n={1}>
            <h2 className="text-lg font-medium">Register an agent</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Mints an ERC-8004 identity NFT. Reuse an existing agent ID below if you already registered one.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <div className="min-w-64 flex-1">
                <input
                  value={agentUri}
                  onChange={(e) => setAgentUri(e.target.value)}
                  className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-[#0a0a0a] placeholder-zinc-400"
                  placeholder="agent URI"
                />
                <Hint>
                  Off-chain metadata pointer the ERC-8004 spec expects. Never read on-chain by this
                  contract - any string works, the prefilled demo value is fine as-is.
                </Hint>
              </div>
              <button
                disabled={!isConnected || busy !== null}
                onClick={registerAgent}
                className="h-fit rounded-xl bg-[#6d5ef8] px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-[#0a0a0a]"
              >
                Register agent
              </button>
              <div>
                <input
                  value={agentId?.toString() ?? ""}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    setAgentOwner(null);
                    setNaiveSummary(null);
                    setDecayedScore(null);
                    setAgentError(null);
                    if (v === "") return setAgentId(null);
                    try {
                      const id = BigInt(v);
                      setAgentId(id);
                      refreshAgent(id);
                    } catch { }
                  }}
                  className="w-32 rounded-xl border border-black/10 bg-white px-3 py-2 text-sm text-[#0a0a0a] placeholder-zinc-400"
                  placeholder="agent ID"
                />
                <Hint>Already have one? Paste its ID to reuse it.</Hint>
              </div>
            </div>
            {agentId !== null && agentError && (
              <p className="mt-3 text-xs text-red-600">{agentError}</p>
            )}
            {agentId !== null && !agentError && (
              <p className="mt-3 text-xs text-zinc-500">
                Agent #{agentId.toString()} · owner {agentOwner ?? "…"}
              </p>
            )}
          </Step>

          <Step n={2}>
            <h2 className="text-lg font-medium">Replay the attack (naive ReputationRegistry)</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Anyone can post a signed score with zero stake and zero real interaction - the ERC-8004
              vulnerability documented in arXiv 2606.26028 (median attack cost $0.0027 on Base).
            </p>
            <button
              disabled={!isConnected || agentId === null || busy !== null}
              onClick={giveFakeFeedback}
              className="mt-4 rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 disabled:opacity-40 hover:bg-red-50"
            >
              Post fake 5-star review (free)
            </button>
            <Hint>Calls giveFeedback directly - no stake, no attestation, no real interaction required.</Hint>
            {naiveSummary && (
              <p className="mt-3 text-sm text-zinc-700">
                Naive mean: <span className="font-mono text-red-600">{naiveSummary.mean.toString()}</span> over{" "}
                {naiveSummary.count.toString()} review(s)
              </p>
            )}
          </Step>

          <Step n={3}>
            <h2 className="text-lg font-medium">The fix: stake, dispute, slash</h2>
            <p className="mt-1 text-sm text-zinc-600">
              A reviewer bonds {minStake ? formatEther(minStake) : "…"} MON to post feedback. It sits Pending
              during a challenge window. Only the agent owner can attest a real interaction happened -
              a fake reviewer can&apos;t manufacture that, so a dispute against them is a deterministic slash.
            </p>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                disabled={!isConnected || agentId === null || busy !== null}
                onClick={() => address && attestInteraction(address)}
                className="rounded-xl border border-[#6d5ef8]/30 px-4 py-2 text-sm font-medium text-[#6d5ef8] disabled:opacity-40 hover:bg-[#6d5ef8]/10"
              >
                Attest my own interaction (as agent owner)
              </button>
              <button
                disabled={!isConnected || agentId === null || busy !== null || minStake === null}
                onClick={() => submitFeedback(80)}
                className="rounded-xl bg-[#6d5ef8] px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-[#0a0a0a]"
              >
                Submit staked review (+80)
              </button>
              <button
                disabled={!isConnected || agentId === null || busy !== null || minStake === null}
                onClick={() => submitFeedback(100)}
                className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 disabled:opacity-40 hover:bg-red-50"
              >
                Submit staked fake review (+100, no attestation)
              </button>
            </div>
            <Hint>
              Score is 0–100. Only works from the wallet that owns this agent - attest first, or the
              staked review below has nothing to be checked against. Stake is refunded if nobody
              disputes it before the challenge window ends.
            </Hint>

            <div className="mt-6 space-y-3">
              {feedbackList.length === 0 && <p className="text-sm text-zinc-500">No staked feedback yet.</p>}
              {feedbackList.length > 0 && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                  {STATUS_LABELS.map((s) => (
                    <span key={s}>
                      <span className={`rounded-full border px-2 py-0.5 font-medium ${STATUS_PILL[s]}`}>{s}</span>{" "}
                      {STATUS_HINT[s]}
                    </span>
                  ))}
                </div>
              )}
              {feedbackList.map((f, i) => {
                const id = BigInt(Object.keys(feedbacks)[i] ?? i);
                const remaining = Number(f.challengeEnds) - now;
                const canFinalize = f.status === "Pending" && remaining <= 0;
                return (
                  <div key={id.toString()} className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/10 bg-white p-4">
                    <span className={`rounded-full border px-3 py-1 text-xs font-medium ${STATUS_PILL[f.status]}`}>{f.status}</span>
                    <span className="text-sm text-zinc-700">
                      value <span className="font-mono">{f.value}</span> · stake{" "}
                      <span className="font-mono">{formatEther(f.stake)} MON</span> · reviewer{" "}
                      <span className="font-mono">{f.reviewer.slice(0, 6)}…</span>
                    </span>
                    <div className="ml-auto flex items-center gap-2">
                      {f.status === "Pending" && (
                        <>
                          {!canFinalize && (
                            <span className="text-xs text-zinc-400">unlocks in {formatDuration(remaining)}</span>
                          )}
                          <button onClick={() => disputeFeedback(id)} disabled={busy !== null} className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-black/5">
                            Dispute
                          </button>
                          <button onClick={() => finalizeFeedback(id)} disabled={busy !== null || !canFinalize} className="rounded-lg border border-[#6d5ef8]/30 px-3 py-1.5 text-xs font-medium text-[#6d5ef8] disabled:opacity-30 hover:bg-[#6d5ef8]/10">
                            Finalize
                          </button>
                        </>
                      )}
                      {f.status === "Disputed" && (
                        <button onClick={() => resolveDispute(id)} disabled={busy !== null} className="rounded-lg border border-[#6d5ef8] px-3 py-1.5 text-xs font-medium text-[#6d5ef8] hover:bg-[#6d5ef8]/10">
                          Resolve dispute
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {decayedScore !== null && (
              <p className="mt-5 text-sm text-zinc-700">
                StakedReputation decayed score for agent #{agentId?.toString()}:{" "}
                <span className="font-mono text-[#6d5ef8]">{decayedScore.toString()}</span>
              </p>
            )}
            {decayedScore !== null && (
              <Hint>Recomputed on every read - halves every 7 days since the score was last updated, no keeper needed.</Hint>
            )}
          </Step>

          <Step n={4}>
            <h2 className="text-sm font-medium text-zinc-700">Your session</h2>
            <ul className="mt-2 space-y-1 text-xs text-zinc-500">
              {log.length === 0 && <li>No activity yet - actions you take above will show up here.</li>}
              {log.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
            {lastTx && (
              <a
                href={explorerTxUrl(lastTx)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-block text-xs text-[#6d5ef8] underline"
              >
                View last transaction on explorer →
              </a>
            )}
          </Step>

          <Step n={5} last>
            <h2 className="text-lg font-medium">Recent on-chain activity</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Backed by an Envio HyperIndex indexer watching all three contracts since
              deployment - not this browser&apos;s local state, and not limited to the last few
              minutes. Anyone who opens this page sees the same full history.
            </p>
            {chainActivity ? (
              <div className="mt-4 flex flex-wrap gap-6">
                <ActivityColumn title="Identity Registry" items={chainActivity.identity} />
                <ActivityColumn title="Reputation Registry (naive)" items={chainActivity.reputation} />
                <ActivityColumn title="StakedReputation" items={chainActivity.staked} />
              </div>
            ) : (
              <p className="mt-4 text-xs text-zinc-400">Loading on-chain activity…</p>
            )}
          </Step>
        </div>
      </div>
    </div>
  );
}
