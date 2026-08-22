// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {IdentityRegistry} from "./IdentityRegistry.sol";

/// @notice Minimal ERC-8004 Reputation Registry: any address can post signed feedback for
/// an agent, aggregated by plain unweighted mean via getSummary — this is deliberately the
/// naive baseline the ERC-8004 draft spec defines (see ERC8004SPEC.md giveFeedback/getSummary).
/// It has no cost-to-lie and no link to a real interaction: this IS the documented
/// vulnerability (arXiv 2606.26028) the demo reproduces. StakedReputation.sol is the fix,
/// layered on top, not a modification of this contract.
contract ReputationRegistry {
    struct Feedback {
        address client;
        int128 value;
        uint8 valueDecimals;
        string tag1;
        string tag2;
        bool isRevoked;
    }

    IdentityRegistry public immutable identityRegistry;

    mapping(uint256 => mapping(address => Feedback[])) private _feedback;
    mapping(uint256 => address[]) private _clients;
    mapping(uint256 => mapping(address => bool)) private _isClient;

    event NewFeedback(
        uint256 indexed agentId,
        address indexed client,
        int128 value,
        uint8 valueDecimals,
        string tag1,
        string tag2,
        string endpoint,
        string feedbackURI,
        bytes32 feedbackHash
    );

    constructor(address identityRegistry_) {
        identityRegistry = IdentityRegistry(identityRegistry_);
    }

    function giveFeedback(
        uint256 agentId,
        int128 value,
        uint8 valueDecimals,
        string calldata tag1,
        string calldata tag2,
        string calldata endpoint,
        string calldata feedbackURI,
        bytes32 feedbackHash
    ) external {
        identityRegistry.ownerOf(agentId); // reverts if agent doesn't exist

        if (!_isClient[agentId][msg.sender]) {
            _isClient[agentId][msg.sender] = true;
            _clients[agentId].push(msg.sender);
        }
        _feedback[agentId][msg.sender].push(
            Feedback(msg.sender, value, valueDecimals, tag1, tag2, false)
        );

        emit NewFeedback(agentId, msg.sender, value, valueDecimals, tag1, tag2, endpoint, feedbackURI, feedbackHash);
    }

    /// @dev Unweighted mean over all non-revoked feedback matching tag1/tag2 (empty = wildcard),
    /// filtered to clientAddresses when non-empty. This naive aggregation is the point:
    /// one crafted entry moves the mean arbitrarily, at the cost of a single transaction.
    function getSummary(uint256 agentId, address[] calldata clientAddresses, string calldata tag1, string calldata tag2)
        external
        view
        returns (uint64 count, int128 summaryValue, uint8 summaryValueDecimals)
    {
        address[] memory clients = clientAddresses.length > 0 ? clientAddresses : _copyClients(agentId);

        int256 sum;
        uint64 n;
        for (uint256 i; i < clients.length; i++) {
            Feedback[] storage entries = _feedback[agentId][clients[i]];
            for (uint256 j; j < entries.length; j++) {
                Feedback storage f = entries[j];
                if (f.isRevoked) continue;
                if (bytes(tag1).length > 0 && keccak256(bytes(f.tag1)) != keccak256(bytes(tag1))) continue;
                if (bytes(tag2).length > 0 && keccak256(bytes(f.tag2)) != keccak256(bytes(tag2))) continue;
                sum += int256(f.value);
                n++;
            }
        }

        if (n == 0) return (0, 0, 0);
        return (n, int128(sum / int256(uint256(n))), 0);
    }

    function getClients(uint256 agentId) external view returns (address[] memory) {
        return _clients[agentId];
    }

    function _copyClients(uint256 agentId) internal view returns (address[] memory) {
        return _clients[agentId];
    }
}
