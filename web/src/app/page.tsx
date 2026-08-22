"use client";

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

const identityAbi = identityAbiJson as Abi;
const reputationAbi = reputationAbiJson as Abi;
const stakedAbi = stakedAbiJson as Abi;

const STATUS_LABELS = ["Pending", "Finalized", "Disputed", "Slashed"] as const;
const STATUS_PILL: Record<string, string> = {
  Pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  Finalized: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  Disputed: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  Slashed: "bg-red-500/15 text-red-300 border-red-500/30",
};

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

export default function Home() {
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const publicClient = usePublicClient();
  const { data: walletClient } = useWalletClient();

  const [agentId, setAgentId] = useState<bigint | null>(null);
  const [agentOwner, setAgentOwner] = useState<Address | null>(null);
  const [agentUri, setAgentUri] = useState("ipfs://demo-agent-card");
  const [naiveSummary, setNaiveSummary] = useState<{ count: bigint; mean: bigint } | null>(null);
  const [decayedScore, setDecayedScore] = useState<bigint | null>(null);
  const [feedbacks, setFeedbacks] = useState<Record<string, Feedback>>({});
  const [minStake, setMinStake] = useState<bigint | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [lastTx, setLastTx] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);

  const pushLog = (msg: string) => setLog((l) => [msg, ...l].slice(0, 8));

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
      .catch(() => {});
  }, [publicClient]);

  async function refreshAgent(id: bigint) {
    if (!publicClient) return;
    const owner = (await publicClient.readContract({
      address: IDENTITY_REGISTRY_ADDRESS,
      abi: identityAbi,
      functionName: "ownerOf",
      args: [id],
    })) as Address;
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
      const hash = await fn();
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
    <div className="mx-auto flex max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Reputation Slasher
          </h1>
          <p className="text-sm text-zinc-400">
            A staked, disputable, decaying reputation layer for ERC-8004 — live on Monad Testnet.
          </p>
        </div>
        {isConnected ? (
          <button
            onClick={() => disconnect()}
            className="rounded-full border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-sm font-medium text-violet-300 hover:bg-violet-500/20"
          >
            {address?.slice(0, 6)}…{address?.slice(-4)} · disconnect
          </button>
        ) : (
          <button
            onClick={() => connect({ connector: connectors[0] })}
            className="rounded-full bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
          >
            Connect wallet
          </button>
        )}
      </header>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <h2 className="text-lg font-medium text-white">1. Register an agent</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Mints an ERC-8004 identity NFT. Reuse an existing agent ID below if you already registered one.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <input
            value={agentUri}
            onChange={(e) => setAgentUri(e.target.value)}
            className="min-w-64 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            placeholder="agent URI"
          />
          <button
            disabled={!isConnected || busy !== null}
            onClick={registerAgent}
            className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-violet-500"
          >
            Register agent
          </button>
          <input
            value={agentId?.toString() ?? ""}
            onChange={(e) => {
              const v = e.target.value.trim();
              if (v === "") return setAgentId(null);
              try {
                const id = BigInt(v);
                setAgentId(id);
                refreshAgent(id);
              } catch {}
            }}
            className="w-32 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100"
            placeholder="agent ID"
          />
        </div>
        {agentId !== null && (
          <p className="mt-3 text-xs text-zinc-500">
            Agent #{agentId.toString()} · owner {agentOwner ?? "…"}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-red-900/40 bg-red-950/10 p-6">
        <h2 className="text-lg font-medium text-white">2. Replay the attack (naive ReputationRegistry)</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Anyone can post a signed score with zero stake and zero real interaction — the ERC-8004
          vulnerability documented in arXiv 2606.26028 (median attack cost $0.0027 on Base).
        </p>
        <button
          disabled={!isConnected || agentId === null || busy !== null}
          onClick={giveFakeFeedback}
          className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-red-500"
        >
          Post fake 5-star review (free)
        </button>
        {naiveSummary && (
          <p className="mt-3 text-sm text-zinc-300">
            Naive mean: <span className="font-mono text-red-300">{naiveSummary.mean.toString()}</span> over{" "}
            {naiveSummary.count.toString()} review(s)
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-emerald-900/40 bg-emerald-950/10 p-6">
        <h2 className="text-lg font-medium text-white">3. The fix: stake, dispute, slash</h2>
        <p className="mt-1 text-sm text-zinc-400">
          A reviewer bonds {minStake ? formatEther(minStake) : "…"} MON to post feedback. It sits Pending
          during a challenge window. Only the agent owner can attest a real interaction happened —
          a fake reviewer can&apos;t manufacture that, so a dispute against them is a deterministic slash.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <button
            disabled={!isConnected || agentId === null || busy !== null}
            onClick={() => address && attestInteraction(address)}
            className="rounded-lg border border-emerald-700 px-4 py-2 text-sm font-medium text-emerald-300 disabled:opacity-40 hover:bg-emerald-500/10"
          >
            Attest my own interaction (as agent owner)
          </button>
          <button
            disabled={!isConnected || agentId === null || busy !== null || minStake === null}
            onClick={() => submitFeedback(80)}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-emerald-500"
          >
            Submit staked review (+80)
          </button>
          <button
            disabled={!isConnected || agentId === null || busy !== null || minStake === null}
            onClick={() => submitFeedback(100)}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 hover:bg-red-500"
          >
            Submit staked fake review (+100, no attestation)
          </button>
        </div>

        <div className="mt-6 space-y-3">
          {feedbackList.length === 0 && <p className="text-sm text-zinc-500">No staked feedback yet.</p>}
          {feedbackList.map((f, i) => {
            const id = BigInt(Object.keys(feedbacks)[i] ?? i);
            const canFinalize = f.status === "Pending" && BigInt(now) >= f.challengeEnds;
            return (
              <div key={id.toString()} className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                <span className={`rounded-full border px-3 py-1 text-xs font-medium ${STATUS_PILL[f.status]}`}>{f.status}</span>
                <span className="text-sm text-zinc-300">
                  value <span className="font-mono">{f.value}</span> · stake{" "}
                  <span className="font-mono">{formatEther(f.stake)} MON</span> · reviewer{" "}
                  <span className="font-mono">{f.reviewer.slice(0, 6)}…</span>
                </span>
                <div className="ml-auto flex gap-2">
                  {f.status === "Pending" && (
                    <>
                      <button onClick={() => disputeFeedback(id)} disabled={busy !== null} className="rounded-lg border border-orange-600 px-3 py-1.5 text-xs font-medium text-orange-300 hover:bg-orange-500/10">
                        Dispute
                      </button>
                      <button onClick={() => finalizeFeedback(id)} disabled={busy !== null || !canFinalize} className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-medium text-emerald-300 disabled:opacity-30 hover:bg-emerald-500/10">
                        Finalize
                      </button>
                    </>
                  )}
                  {f.status === "Disputed" && (
                    <button onClick={() => resolveDispute(id)} disabled={busy !== null} className="rounded-lg border border-violet-600 px-3 py-1.5 text-xs font-medium text-violet-300 hover:bg-violet-500/10">
                      Resolve dispute
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {decayedScore !== null && (
          <p className="mt-5 text-sm text-zinc-300">
            StakedReputation decayed score for agent #{agentId?.toString()}:{" "}
            <span className="font-mono text-violet-300">{decayedScore.toString()}</span>
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
        <h2 className="text-sm font-medium text-zinc-300">Activity</h2>
        <ul className="mt-2 space-y-1 text-xs text-zinc-500">
          {log.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
        {lastTx && (
          <a
            href={explorerTxUrl(lastTx)}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-block text-xs text-violet-400 underline"
          >
            View last transaction on explorer →
          </a>
        )}
      </section>
    </div>
  );
}
