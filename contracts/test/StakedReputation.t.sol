// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Test} from "forge-std/Test.sol";
import {IdentityRegistry} from "../src/IdentityRegistry.sol";
import {ReputationRegistry} from "../src/ReputationRegistry.sol";
import {StakedReputation} from "../src/StakedReputation.sol";

contract StakedReputationTest is Test {
    IdentityRegistry identity;
    ReputationRegistry reputation;
    StakedReputation staked;

    address agentOwner = address(0xA6E7);
    // avoid 0x1/0x2/0x3 — those collide with EVM precompile addresses
    address honestReviewer = address(0x1001);
    address fakeReviewer = address(0x1002);
    address disputer = address(0x1003);
    uint256 agentId;

    function setUp() public {
        identity = new IdentityRegistry();
        reputation = new ReputationRegistry(address(identity));
        staked = new StakedReputation(address(identity));

        vm.prank(agentOwner);
        agentId = identity.register("ipfs://agent-card");

        vm.deal(honestReviewer, 1 ether);
        vm.deal(fakeReviewer, 1 ether);
        vm.deal(disputer, 1 ether);
    }

    /// @dev Reproduces the paper's vulnerability: the naive ReputationRegistry accepts a
    /// fake five-star review from anyone, for the price of one cheap transaction.
    function test_naiveRegistry_isVulnerableToFakeReview() public {
        vm.prank(fakeReviewer);
        reputation.giveFeedback(agentId, 100, 0, "quality", "", "", "", bytes32(0));

        (uint64 count, int128 mean, ) = reputation.getSummary(agentId, new address[](0), "", "");
        assertEq(count, 1);
        assertEq(mean, 100); // moved to the max score with zero real interaction, zero stake
    }

    function test_happyPath_stakeFinalizesIntoDecayingAggregate() public {
        vm.prank(agentOwner);
        staked.attestInteraction(agentId, honestReviewer);

        uint256 minStake = staked.MIN_STAKE();
        vm.prank(honestReviewer);
        uint256 fid = staked.submitFeedback{value: minStake}(agentId, 80);

        vm.warp(block.timestamp + staked.CHALLENGE_WINDOW() + 1);
        uint256 balBefore = honestReviewer.balance;
        staked.finalizeFeedback(fid);

        assertEq(honestReviewer.balance, balBefore + staked.MIN_STAKE(), "stake refunded on honest finalize");
        assertEq(staked.getDecayedScore(agentId), 80);
    }

    function test_decay_movesScoreTowardZeroOverTime() public {
        vm.prank(agentOwner);
        staked.attestInteraction(agentId, honestReviewer);
        uint256 minStake = staked.MIN_STAKE();
        vm.prank(honestReviewer);
        uint256 fid = staked.submitFeedback{value: minStake}(agentId, 80);
        vm.warp(block.timestamp + staked.CHALLENGE_WINDOW() + 1);
        staked.finalizeFeedback(fid);

        vm.warp(block.timestamp + staked.HALF_LIFE());
        assertEq(staked.getDecayedScore(agentId), 40);

        vm.warp(block.timestamp + staked.HALF_LIFE());
        assertEq(staked.getDecayedScore(agentId), 20);
    }

    /// @dev The attack-and-slash path: a fake reviewer bonds a stake to post a glowing
    /// review with no real interaction, gets disputed, and loses the stake — proving C4
    /// (manipulation now costs real money, not a fraction of a cent).
    function test_attackAndSlash_fakeReviewLosesItsStake() public {
        uint256 minStake = staked.MIN_STAKE();
        vm.prank(fakeReviewer);
        uint256 fid = staked.submitFeedback{value: minStake}(agentId, 100);

        vm.prank(disputer);
        staked.disputeFeedback{value: minStake}(fid);

        uint256 disputerBalBefore = disputer.balance;
        staked.resolveDispute(fid);

        assertEq(
            disputer.balance,
            disputerBalBefore + minStake + minStake,
            "disputer recovers counter-stake plus the slashed reviewer stake"
        );
        assertEq(staked.getDecayedScore(agentId), 0, "slashed feedback never enters the aggregate");
        assertEq(staked.reviewerCredibility(fakeReviewer), 50, "credibility halved after being caught");
    }

    function test_badFaithDispute_penalizesTheDisputer() public {
        vm.prank(agentOwner);
        staked.attestInteraction(agentId, honestReviewer);

        uint256 minStake = staked.MIN_STAKE();
        vm.prank(honestReviewer);
        uint256 fid = staked.submitFeedback{value: minStake}(agentId, 60);

        vm.prank(disputer);
        staked.disputeFeedback{value: minStake}(fid);

        uint256 reviewerBalBefore = honestReviewer.balance;
        staked.resolveDispute(fid);

        assertEq(
            honestReviewer.balance,
            reviewerBalBefore + minStake + minStake,
            "honest reviewer keeps their stake and collects the disputer's forfeited stake"
        );
        assertEq(staked.getDecayedScore(agentId), 60, "honest feedback still finalizes into the aggregate");
    }
}
