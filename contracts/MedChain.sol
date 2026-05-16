// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * MedChain - Patient Record Hash Registry
 * Deployed on Ethereum Sepolia Testnet
 *
 * Each patient record's SHA-256 hash is stored on-chain.
 * This makes it impossible to alter records without detection,
 * because the on-chain hash will no longer match.
 */
contract MedChain {
    // ── Storage ────────────────────────────────────────────────
    struct Record {
        string  recordHash;   // SHA-256 hash of the patient data
        address storedBy;     // wallet that submitted this record
        uint256 timestamp;    // block timestamp when stored
        bool    exists;
    }

    // patientId (Supabase row id) => Record
    mapping(uint256 => Record) private records;

    // All patient IDs that have been stored (for enumeration)
    uint256[] private patientIds;

    // Owner of the contract (deployer)
    address public owner;

    // ── Events ─────────────────────────────────────────────────
    event RecordStored(
        uint256 indexed patientId,
        string  recordHash,
        address indexed storedBy,
        uint256 timestamp
    );

    event RecordUpdated(
        uint256 indexed patientId,
        string  newHash,
        address indexed updatedBy,
        uint256 timestamp
    );

    // ── Constructor ────────────────────────────────────────────
    constructor() {
        owner = msg.sender;
    }

    // ── Store a new record hash ────────────────────────────────
    function storeHash(uint256 patientId, string memory recordHash) external {
        require(bytes(recordHash).length > 0, "Hash cannot be empty");
        require(!records[patientId].exists, "Record already exists, use updateHash");

        records[patientId] = Record({
            recordHash: recordHash,
            storedBy:   msg.sender,
            timestamp:  block.timestamp,
            exists:     true
        });

        patientIds.push(patientId);

        emit RecordStored(patientId, recordHash, msg.sender, block.timestamp);
    }

    // ── Update an existing record hash (e.g. after edit) ───────
    function updateHash(uint256 patientId, string memory newHash) external {
        require(bytes(newHash).length > 0, "Hash cannot be empty");
        require(records[patientId].exists, "Record does not exist, use storeHash");

        records[patientId].recordHash = newHash;
        records[patientId].storedBy   = msg.sender;
        records[patientId].timestamp  = block.timestamp;

        emit RecordUpdated(patientId, newHash, msg.sender, block.timestamp);
    }

    // ── Read a stored hash ─────────────────────────────────────
    function getHash(uint256 patientId) external view returns (
        string  memory recordHash,
        address        storedBy,
        uint256        timestamp,
        bool           exists
    ) {
        Record memory r = records[patientId];
        return (r.recordHash, r.storedBy, r.timestamp, r.exists);
    }

    // ── Verify: does on-chain hash match a given hash? ─────────
    function verifyHash(uint256 patientId, string memory hashToCheck)
        external
        view
        returns (bool)
    {
        require(records[patientId].exists, "Record not found on chain");
        return keccak256(bytes(records[patientId].recordHash)) ==
               keccak256(bytes(hashToCheck));
    }

    // ── Get total number of stored records ─────────────────────
    function totalRecords() external view returns (uint256) {
        return patientIds.length;
    }

    // ── Get all stored patient IDs ─────────────────────────────
    function getAllPatientIds() external view returns (uint256[] memory) {
        return patientIds;
    }
}
