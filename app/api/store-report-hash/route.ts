import { NextRequest, NextResponse } from "next/server";
import { getServerWallet } from "@/lib/ethereum";
import { ethers } from "ethers";

const MEDCHAIN_ABI = [
  "function storeHash(uint256 patientId, bytes32 dataHash) external",
  "function updateHash(uint256 patientId, bytes32 dataHash) external",
  "function getHash(uint256 patientId) external view returns (bytes32)",
  "function verifyHash(uint256 patientId, bytes32 dataHash) external view returns (bool)",
];

export async function POST(req: NextRequest) {
  try {
    const { reportId, recordHash } = await req.json();
    if (!reportId || !recordHash) {
      return NextResponse.json(
        { error: "Missing reportId or recordHash" },
        { status: 400 },
      );
    }

    const wallet = getServerWallet();
    const contract = new ethers.Contract(
      process.env.NEXT_PUBLIC_CONTRACT_ADDRESS!,
      MEDCHAIN_ABI,
      wallet,
    );

    const hashBytes = "0x" + recordHash;
    let tx;
    try {
      const existing = await contract.getHash(reportId + 2_000_000);
      if (existing !== ethers.ZeroHash) {
        tx = await contract.updateHash(reportId + 2_000_000, hashBytes);
      } else {
        tx = await contract.storeHash(reportId + 2_000_000, hashBytes);
      }
    } catch {
      tx = await contract.storeHash(reportId + 2_000_000, hashBytes);
    }

    const receipt = await tx.wait();
    return NextResponse.json({
      success: true,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
