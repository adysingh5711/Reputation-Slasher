// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IIdentityRegistry {
    function ownerOf(uint256 agentId) external view returns (address);
}

/// @title StakedReputation
/// @notice A staked, disputable, decaying reputation layer for ERC-8004 agents.
/// Implements the arXiv 2606.26028 remedy conditions C3 (bind feedback to a verified
/// on-chain interaction) and C4 (raise the cost of manipulation via staking):
///
/// - submitFeedback: a reviewer bonds MON to post a score. It sits Pending during a
///   challenge window instead of landing immediately (unlike the naive ReputationRegistry).
/// - attestInteraction: only the agent's own owner can mark a client as having actually
///   interacted with the agent — the ground truth a dispute is checked against. A fake
///   reviewer cannot manufacture this, because the real agent owner won't attest to an
///   interaction that never happened.
/// - disputeFeedback / resolveDispute: anyone can challenge a Pending entry by bonding a
///   counter-stake; resolution is a deterministic existence check against attestInteraction,
///   not a subjective vote.
/// - Slashing discounts a reviewer's credibility, which is the weight of all their future
///   reviews in the aggregate — repeat liars get quieter, not just this one entry killed.
/// - getDecayedScore: the aggregate is stored as (score, lastUpdate) and decayed lazily at
///   read time — no keeper, no scheduled job, no gas spent unless someone reads it.
contract StakedReputation {
    enum Status {
        Pending,
        Finalized,
        Disputed,
        Slashed
    }

    struct FeedbackEntry {
        uint256 agentId;
        address reviewer;
        int8 value; // -100..100
        uint256 stake;
        uint64 challengeEnds;
        Status status;
        address disputer;
        uint256 disputerStake;
    }

    struct AgentScore {
        int256 score; // raw (undecayed) weighted-average value as of lastUpdate
        uint64 lastUpdate;
        uint256 totalWeight; // sum of reviewer credibility weights folded in so far
    }

    IIdentityRegistry public immutable identityRegistry;

    uint256 public constant MIN_STAKE = 0.001 ether; // MON uses 18 decimals, same as ETH
    uint64 public constant CHALLENGE_WINDOW = 10 minutes; // ponytail: short for a live demo; production would use hours/days
    uint64 public constant HALF_LIFE = 7 days; // ponytail: fixed half-life; make a per-agent param if products need tuning
    uint256 public constant DEFAULT_CREDIBILITY = 100;

    uint256 public feedbackCount;
    mapping(uint256 => FeedbackEntry) public feedback;
    mapping(uint256 => AgentScore) public agentScores;
    mapping(address => uint256) public reviewerCredibility; // 0 = never set => treated as DEFAULT_CREDIBILITY
    mapping(uint256 => mapping(address => bool)) public interacted; // agentId => client => attested

    event InteractionAttested(uint256 indexed agentId, address indexed client);
    event FeedbackSubmitted(uint256 indexed feedbackId, uint256 indexed agentId, address indexed reviewer, int8 value, uint256 stake);
    event FeedbackFinalized(uint256 indexed feedbackId);
    event FeedbackDisputed(uint256 indexed feedbackId, address indexed disputer, uint256 disputerStake);
    event DisputeResolved(uint256 indexed feedbackId, bool reviewerWasHonest);

    constructor(address identityRegistry_) {
        identityRegistry = IIdentityRegistry(identityRegistry_);
    }

    /// @notice Only the agent's owner can attest a client actually interacted with it.
    /// Stand-in for checking an x402 payment receipt: whatever the real proof source,
    /// the property that matters is that a fake reviewer cannot self-issue it.
    function attestInteraction(uint256 agentId, address client) external {
        require(msg.sender == identityRegistry.ownerOf(agentId), "not agent owner");
        interacted[agentId][client] = true;
        emit InteractionAttested(agentId, client);
    }

    function submitFeedback(uint256 agentId, int8 value) external payable returns (uint256 feedbackId) {
        require(value >= -100 && value <= 100, "value out of range");
        require(msg.value >= MIN_STAKE, "stake too low");
        identityRegistry.ownerOf(agentId); // reverts if agent doesn't exist

        feedbackId = feedbackCount++;
        feedback[feedbackId] = FeedbackEntry({
            agentId: agentId,
            reviewer: msg.sender,
            value: value,
            stake: msg.value,
            challengeEnds: uint64(block.timestamp) + CHALLENGE_WINDOW,
            status: Status.Pending,
            disputer: address(0),
            disputerStake: 0
        });

        emit FeedbackSubmitted(feedbackId, agentId, msg.sender, value, msg.value);
    }

    /// @notice Anyone can finalize an undisputed entry once its challenge window has passed.
    function finalizeFeedback(uint256 feedbackId) external {
        FeedbackEntry storage f = feedback[feedbackId];
        require(f.status == Status.Pending, "not pending");
        require(block.timestamp >= f.challengeEnds, "still in challenge window");

        f.status = Status.Finalized;
        _applyToAggregate(f.agentId, f.value, f.reviewer);
        _refund(f.reviewer, f.stake);

        emit FeedbackFinalized(feedbackId);
    }

    /// @notice Bond a counter-stake to challenge a Pending entry before its window closes.
    function disputeFeedback(uint256 feedbackId) external payable {
        FeedbackEntry storage f = feedback[feedbackId];
        require(f.status == Status.Pending, "not pending");
        require(block.timestamp < f.challengeEnds, "challenge window closed");
        require(msg.value >= MIN_STAKE, "stake too low");

        f.status = Status.Disputed;
        f.disputer = msg.sender;
        f.disputerStake = msg.value;

        emit FeedbackDisputed(feedbackId, msg.sender, msg.value);
    }

    /// @notice Deterministic resolution: does the agent owner's attestation cover this
    /// reviewer? If yes, the dispute was bad-faith and the disputer's stake is forfeit to
    /// the reviewer. If no, the reviewer is slashed and their stake goes to the disputer.
    function resolveDispute(uint256 feedbackId) external {
        FeedbackEntry storage f = feedback[feedbackId];
        require(f.status == Status.Disputed, "not disputed");

        bool reviewerWasHonest = interacted[f.agentId][f.reviewer];

        if (reviewerWasHonest) {
            f.status = Status.Finalized;
            _applyToAggregate(f.agentId, f.value, f.reviewer);
            _refund(f.reviewer, f.stake);
            _refund(f.reviewer, f.disputerStake); // bad-faith dispute stake goes to the reviewer it targeted
        } else {
            f.status = Status.Slashed;
            uint256 currentCredibility = _credibility(f.reviewer);
            reviewerCredibility[f.reviewer] = currentCredibility / 2;
            _refund(f.disputer, f.disputerStake);
            _refund(f.disputer, f.stake); // slashed reviewer stake goes to the disputer as a bounty
        }

        emit DisputeResolved(feedbackId, reviewerWasHonest);
    }

    /// @notice Current decayed aggregate score for an agent, computed lazily at read time.
    function getDecayedScore(uint256 agentId) external view returns (int256) {
        return _decay(agentScores[agentId].score, agentScores[agentId].lastUpdate);
    }

    function getRawScore(uint256 agentId) external view returns (int256 score, uint64 lastUpdate) {
        AgentScore storage s = agentScores[agentId];
        return (s.score, s.lastUpdate);
    }

    function _credibility(address reviewer) internal view returns (uint256) {
        uint256 c = reviewerCredibility[reviewer];
        return c == 0 ? DEFAULT_CREDIBILITY : c;
    }

    function _applyToAggregate(uint256 agentId, int8 value, address reviewer) internal {
        AgentScore storage s = agentScores[agentId];
        uint256 weight = _credibility(reviewer);
        int256 decayed = s.totalWeight == 0 ? int256(0) : _decay(s.score, s.lastUpdate);

        uint256 newTotalWeight = s.totalWeight + weight;
        // Weighted running average: prior contributions carry s.totalWeight, the new
        // entry carries `weight`. When totalWeight is 0 (first entry) this reduces
        // exactly to `value`, since decayed * 0 drops out of the numerator.
        s.score = (decayed * int256(s.totalWeight) + int256(value) * int256(weight)) / int256(newTotalWeight);
        s.totalWeight = newTotalWeight;
        s.lastUpdate = uint64(block.timestamp);
    }

    /// @dev Exponential decay approximated by halving the magnitude every HALF_LIFE elapsed
    /// — cheap, exact at halving boundaries, and (unlike a naive arithmetic right-shift on a
    /// signed int) reaches exactly zero for negative scores too, since it shifts the
    /// magnitude and re-applies the sign rather than shifting the signed value directly.
    function _decay(int256 score, uint64 lastUpdate) internal view returns (int256) {
        if (lastUpdate == 0 || score == 0) return 0;
        uint256 elapsed = block.timestamp - lastUpdate;
        uint256 halvings = elapsed / HALF_LIFE;
        if (halvings >= 256) return 0;
        bool negative = score < 0;
        uint256 magnitude = uint256(negative ? -score : score) >> halvings;
        return negative ? -int256(magnitude) : int256(magnitude);
    }

    function _refund(address to, uint256 amount) internal {
        if (amount == 0) return;
        (bool ok, ) = to.call{value: amount}("");
        require(ok, "refund failed");
    }
}
