import { NextRequest, NextResponse } from "next/server";
import { Contract } from "ethers";
import {
  MEDCHAIN_ABI,
  CONTRACT_ADDRESS,
  getServerWallet,
} from "@/lib/ethereum";

export async function POST(req: NextRequest) {
  try {
    const { patientId, recordHash } = await req.json();

    // ── Validate inputs ──────────────────────────────────────
    if (!patientId || !recordHash) {
      return NextResponse.json(
        { error: "patientId and recordHash are required" },
        { status: 400 }
      );
    }

    if (!CONTRACT_ADDRESS) {
      return NextResponse.json(
        {
          error:
            "Contract not deployed yet. Add NEXT_PUBLIC_CONTRACT_ADDRESS to .env.local",
        },
        { status: 500 }
      );
    }

    // ── Get server wallet (signs with PRIVATE_KEY from .env.local) ──
    const wallet = getServerWallet();
    const contract = new Contract(CONTRACT_ADDRESS, MEDCHAIN_ABI, wallet);

    // ── Send transaction to Polygon Amoy ─────────────────────
    const tx = await contract.storeHash(patientId, recordHash);

    // Wait for 1 block confirmation
    const receipt = await tx.wait(1);

    return NextResponse.json({
      success: true,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[store-hash] Error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
