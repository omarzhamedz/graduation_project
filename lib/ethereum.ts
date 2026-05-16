import { JsonRpcProvider, Wallet, Contract } from "ethers";

// ── Polygon Amoy Testnet config ────────────────────────────────
// Chain ID: 80002
// Explorer: https://amoy.polygonscan.com
// Faucet:   https://faucet.polygon.technology  (select Amoy)

export const AMOY_RPC = "https://rpc-amoy.polygon.technology";
export const AMOY_CHAIN_ID = 80002;
export const POLYGONSCAN_BASE = "https://amoy.polygonscan.com/tx";

// ── Contract ABI (only the functions we call) ──────────────────
export const MEDCHAIN_ABI = [
  "function storeHash(uint256 patientId, string memory recordHash) external",
  "function updateHash(uint256 patientId, string memory newHash) external",
  "function getHash(uint256 patientId) external view returns (string memory recordHash, address storedBy, uint256 timestamp, bool exists)",
  "function verifyHash(uint256 patientId, string memory hashToCheck) external view returns (bool)",
  "event RecordStored(uint256 indexed patientId, string recordHash, address indexed storedBy, uint256 timestamp)",
  "event RecordUpdated(uint256 indexed patientId, string newHash, address indexed updatedBy, uint256 timestamp)",
];

export const CONTRACT_ADDRESS =
  process.env.NEXT_PUBLIC_CONTRACT_ADDRESS ?? "";

// ── Build a read-only provider (public RPC, no key needed) ─────
export function getProvider() {
  return new JsonRpcProvider(AMOY_RPC, AMOY_CHAIN_ID);
}

// ── Build a signing wallet from the server-side private key ────
// PRIVATE_KEY must be in .env.local (server-only, never NEXT_PUBLIC_)
export function getServerWallet() {
  const key = process.env.PRIVATE_KEY;
  if (!key) {
    throw new Error(
      "PRIVATE_KEY is not set in .env.local. Add a Polygon Amoy wallet private key."
    );
  }
  return new Wallet(key, getProvider());
}

// ── Verify a hash against what is stored on-chain ──────────────
// Can be called client-side (uses public RPC, no key)
export async function verifyHashOnChain(
  patientId: number,
  hashToCheck: string
): Promise<boolean> {
  if (!CONTRACT_ADDRESS) return false;
  try {
    const contract = new Contract(
      CONTRACT_ADDRESS,
      MEDCHAIN_ABI,
      getProvider()
    );
    return await contract.verifyHash(patientId, hashToCheck);
  } catch {
    return false;
  }
}

// ── Get stored hash data for a patient ─────────────────────────
export async function getHashFromChain(patientId: number): Promise<{
  recordHash: string;
  storedBy: string;
  timestamp: number;
  exists: boolean;
} | null> {
  if (!CONTRACT_ADDRESS) return null;
  try {
    const contract = new Contract(
      CONTRACT_ADDRESS,
      MEDCHAIN_ABI,
      getProvider()
    );
    const [recordHash, storedBy, timestamp, exists] =
      await contract.getHash(patientId);
    return {
      recordHash,
      storedBy,
      timestamp: Number(timestamp),
      exists,
    };
  } catch {
    return null;
  }
}

