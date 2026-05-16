"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { hashPatientRecord, GENESIS_PREV_HASH } from "@/lib/hash";

type Block = {
  id: number;
  name: string;
  age: number;
  diagnosis: string;
  doctor: string;
  record_hash: string;
  prev_hash: string;
  tx_hash: string | null;
};

type BlockStatus = "valid" | "broken" | "pending";

export default function BlockchainPage() {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Chain verification
  const [verifying, setVerifying] = useState(false);
  const [blockStatuses, setBlockStatuses] = useState<
    Record<number, BlockStatus>
  >({});
  const [chainValid, setChainValid] = useState<boolean | null>(null);

  useEffect(() => {
    fetchBlocks();
  }, []);

  async function fetchBlocks() {
    setLoading(true);
    const { data, error } = await supabase
      .from("patients")
      .select(
        "id, name, age, diagnosis, doctor, record_hash, prev_hash, tx_hash",
      )
      .order("id", { ascending: true });

    if (error) {
      setFetchError(error.message);
    } else {
      setBlocks(data || []);
    }
    setLoading(false);
  }

  // ── Verify the entire chain ────────────────────────────
  async function verifyChain() {
    setVerifying(true);
    setChainValid(null);
    setBlockStatuses({});

    const statuses: Record<number, BlockStatus> = {};
    let valid = true;

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];

      // Expected prev_hash: genesis for first block, previous block's hash otherwise
      const expectedPrevHash =
        i === 0 ? GENESIS_PREV_HASH : blocks[i - 1].record_hash;

      // Re-compute this block's hash from scratch
      const computedHash = await hashPatientRecord({
        name: block.name,
        age: block.age,
        diagnosis: block.diagnosis,
        doctor: block.doctor,
        prev_hash: expectedPrevHash,
      });

      const prevHashOk = block.prev_hash === expectedPrevHash;
      const hashOk = block.record_hash === computedHash;

      if (prevHashOk && hashOk) {
        statuses[block.id] = "valid";
      } else {
        statuses[block.id] = "broken";
        valid = false;
      }

      // Update UI block by block so the user sees it fill in
      setBlockStatuses({ ...statuses });
    }

    setChainValid(valid);
    setVerifying(false);
  }

  function shortHash(hash: string) {
    if (!hash) return "—";
    return hash.slice(0, 10) + "..." + hash.slice(-6);
  }

  return (
    <div>
      {/* ── Header ───────────────────────────────────────── */}
      <div className="mb-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold text-slate-800">Blockchain Logs</h1>
          <p className="text-slate-500 mt-1">
            Every patient record is a block chained to the previous one via
            SHA-256 hashes.
          </p>
        </div>

        <button
          onClick={verifyChain}
          disabled={verifying || loading || blocks.length === 0}
          className="inline-flex items-center gap-2 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-semibold px-5 py-2.5 rounded-xl shadow-sm transition-colors"
        >
          {verifying ? (
            <>
              <svg
                className="w-4 h-4 animate-spin"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                />
              </svg>
              Verifying Chain...
            </>
          ) : (
            <>
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
              Verify Entire Chain
            </>
          )}
        </button>
      </div>

      {/* ── Chain result banner ───────────────────────────── */}
      {chainValid === true && (
        <div className="mb-6 flex items-center gap-3 bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-4 rounded-xl">
          <svg
            className="w-6 h-6 text-emerald-500 flex-shrink-0"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
          <div>
            <p className="font-semibold">Chain is Valid ✅</p>
            <p className="text-sm text-emerald-700">
              All {blocks.length} blocks are intact and correctly linked.
            </p>
          </div>
        </div>
      )}

      {chainValid === false && (
        <div className="mb-6 flex items-center gap-3 bg-red-50 border border-red-200 text-red-800 px-5 py-4 rounded-xl">
          <svg
            className="w-6 h-6 text-red-500 flex-shrink-0"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
              clipRule="evenodd"
            />
          </svg>
          <div>
            <p className="font-semibold">Chain is Broken ❌</p>
            <p className="text-sm text-red-700">
              One or more blocks have been tampered with. Check the red blocks
              below.
            </p>
          </div>
        </div>
      )}

      {/* ── Loading / Error / Empty ───────────────────────── */}
      {loading && (
        <div className="flex items-center justify-center py-20 gap-3 text-slate-400">
          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
            />
          </svg>
          <span className="text-sm">Loading blockchain...</span>
        </div>
      )}

      {fetchError && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-6">
          {fetchError}
        </div>
      )}

      {!loading && !fetchError && blocks.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400">
          <svg
            className="w-12 h-12 mb-3 text-slate-300"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M13 10V3L4 14h7v7l9-11h-7z"
            />
          </svg>
          <p className="font-medium text-sm">No blocks yet</p>
          <p className="text-xs mt-1">
            Add a patient record to start the chain.
          </p>
        </div>
      )}

      {/* ── Block chain ───────────────────────────────────── */}
      {!loading && blocks.length > 0 && (
        <div className="flex flex-col gap-4">
          {blocks.map((block, index) => {
            const status = blockStatuses[block.id];
            const borderColor =
              status === "valid"
                ? "border-emerald-400"
                : status === "broken"
                  ? "border-red-400"
                  : "border-slate-200";
            const bgColor =
              status === "valid"
                ? "bg-emerald-50/40"
                : status === "broken"
                  ? "bg-red-50/40"
                  : "bg-white";

            return (
              <div key={block.id}>
                {/* Chain connector arrow (except first block) */}
                {index > 0 && (
                  <div className="flex justify-center my-1">
                    <div className="flex flex-col items-center">
                      <div className="w-0.5 h-4 bg-slate-300" />
                      <svg
                        className="w-4 h-4 text-slate-400"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z"
                          clipRule="evenodd"
                        />
                      </svg>
                    </div>
                  </div>
                )}

                {/* Block card */}
                <div
                  className={`rounded-2xl border-2 ${borderColor} ${bgColor} p-5 shadow-sm transition-all duration-300`}
                >
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    {/* Block index badge */}
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-800 text-white flex items-center justify-center font-bold text-sm flex-shrink-0">
                        #{index + 1}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800">
                          {block.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {block.diagnosis} · Age {block.age} · {block.doctor}
                        </p>
                      </div>
                    </div>

                    {/* Status badge */}
                    {status === "valid" && (
                      <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 text-xs font-semibold px-3 py-1.5 rounded-full">
                        <svg
                          className="w-3 h-3"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                            clipRule="evenodd"
                          />
                        </svg>
                        Valid Block
                      </span>
                    )}
                    {status === "broken" && (
                      <span className="inline-flex items-center gap-1 bg-red-100 text-red-700 text-xs font-semibold px-3 py-1.5 rounded-full">
                        <svg
                          className="w-3 h-3"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                            clipRule="evenodd"
                          />
                        </svg>
                        Tampered!
                      </span>
                    )}
                  </div>

                  {/* Hash details */}
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white/70 rounded-lg px-4 py-3 border border-slate-100">
                      <p className="text-xs font-medium text-slate-400 mb-1 uppercase tracking-wide">
                        Prev Hash
                      </p>
                      <p className="text-xs font-mono text-slate-600 break-all">
                        {index === 0 ? (
                          <span className="text-slate-400 italic">
                            Genesis (000...000)
                          </span>
                        ) : (
                          shortHash(block.prev_hash)
                        )}
                      </p>
                    </div>
                    <div className="bg-white/70 rounded-lg px-4 py-3 border border-slate-100">
                      <p className="text-xs font-medium text-slate-400 mb-1 uppercase tracking-wide">
                        Block Hash
                      </p>
                      <p className="text-xs font-mono text-slate-800 font-semibold break-all">
                        {shortHash(block.record_hash)}
                      </p>
                    </div>
                  </div>

                  {/* Full hash expandable */}
                  <details className="mt-3">
                    <summary className="text-xs text-slate-400 cursor-pointer hover:text-slate-600 select-none">
                      Show full hashes
                    </summary>
                    <div className="mt-2 space-y-2">
                      <div className="bg-slate-50 rounded-lg px-3 py-2">
                        <p className="text-xs text-slate-400 mb-0.5">
                          Prev Hash
                        </p>
                        <p className="text-xs font-mono text-slate-600 break-all">
                          {block.prev_hash || GENESIS_PREV_HASH}
                        </p>
                      </div>
                      <div className="bg-slate-50 rounded-lg px-3 py-2">
                        <p className="text-xs text-slate-400 mb-0.5">
                          Block Hash
                        </p>
                        <p className="text-xs font-mono text-slate-800 break-all">
                          {block.record_hash}
                        </p>
                      </div>
                    </div>
                  </details>

                  {/* Polygonscan link */}
                  {block.tx_hash ? (
                    <a
                      href={`https://amoy.polygonscan.com/tx/${block.tx_hash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 text-xs text-violet-600 hover:text-violet-800 font-medium"
                    >
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                        />
                      </svg>
                      View on Polygon Amoy Explorer
                    </a>
                  ) : (
                    <p className="mt-3 text-xs text-slate-400 italic">
                      No on-chain tx — added before blockchain integration
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
