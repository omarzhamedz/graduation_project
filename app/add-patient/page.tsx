"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { hashPatientRecord, GENESIS_PREV_HASH } from "@/lib/hash";

export default function AddPatient() {
  const [form, setForm] = useState({
    name: "",
    age: "",
    diagnosis: "",
    doctor: "",
  });
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState("Saving...");
  const [success, setSuccess] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
    setSuccess(false);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setTxHash(null);

    if (!form.name || !form.age || !form.diagnosis || !form.doctor) {
      setError("Please fill in all fields.");
      return;
    }

    setLoading(true);
    setLoadingMsg("Hashing record...");

    // ── Step 1: Fetch the last block's hash to chain from ──
    const { data: lastBlock } = await supabase
      .from("patients")
      .select("record_hash")
      .order("id", { ascending: false })
      .limit(1)
      .single();

    const prev_hash = lastBlock?.record_hash ?? GENESIS_PREV_HASH;

    // ── Step 2: Hash this block's data + prev_hash ──
    const record_hash = await hashPatientRecord({
      name: form.name,
      age: Number(form.age),
      diagnosis: form.diagnosis,
      doctor: form.doctor,
      prev_hash,
    });

    // ── Step 3: Insert into Supabase ──
    setLoadingMsg("Saving to database...");
    const { data: insertedRows, error: supabaseError } = await supabase
      .from("patients")
      .insert([
        {
          name: form.name,
          age: Number(form.age),
          diagnosis: form.diagnosis,
          doctor: form.doctor,
          record_hash,
          prev_hash,
          verified: false,
        },
      ])
      .select("id")
      .single();

    if (supabaseError) {
      setError(supabaseError.message);
      setLoading(false);
      return;
    }

    const newPatientId: number = insertedRows.id;

    // ── Step 4: Store hash on Polygon Amoy via server API ──
    let ethTxHash: string | null = null;
    try {
      setLoadingMsg("Storing on Polygon blockchain...");
      const res = await fetch("/api/store-hash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: newPatientId,
          recordHash: record_hash,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Blockchain request failed");
      ethTxHash = data.txHash;

      // ── Step 5: Save the Ethereum tx_hash back to Supabase ──
      setLoadingMsg("Confirming on-chain transaction...");
      await supabase
        .from("patients")
        .update({ tx_hash: ethTxHash })
        .eq("id", newPatientId);

      setTxHash(ethTxHash);
    } catch (ethErr: unknown) {
      // Non-fatal: Supabase record is saved. Ethereum step failed.
      const msg = ethErr instanceof Error ? ethErr.message : String(ethErr);
      setError(`Saved to database, but Ethereum step failed: ${msg}`);
    }

    setLoading(false);
    setSuccess(true);
    setForm({ name: "", age: "", diagnosis: "", doctor: "" });
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-800">Add New Patient</h1>
        <p className="text-slate-500 mt-1">
          Fill in the details below to register a new patient record.
        </p>
      </div>

      <div className="max-w-xl bg-white rounded-2xl shadow-sm border border-slate-100 p-8">
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/* Success message */}
          {success && (
            <div className="flex flex-col gap-1 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-medium px-4 py-3 rounded-lg">
              <div className="flex items-center gap-2">
                <svg
                  className="w-4 h-4 flex-shrink-0"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                    clipRule="evenodd"
                  />
                </svg>
                Patient saved successfully!
              </div>
              {txHash && (
                <a
                  href={`https://amoy.polygonscan.com/tx/${txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-6 text-xs text-emerald-600 underline font-mono break-all hover:text-emerald-800"
                >
                  🔗 View on Polygonscan: {txHash.slice(0, 20)}...
                </a>
              )}
            </div>
          )}

          {/* Error message */}
          {error && (
            <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm font-medium px-4 py-3 rounded-lg">
              <svg
                className="w-4 h-4 flex-shrink-0"
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path
                  fillRule="evenodd"
                  d="M10 18a8 8 0 100-16 8 8 0 000 16zm-1-9a1 1 0 112 0v4a1 1 0 11-2 0V9zm1-4a1 1 0 100 2 1 1 0 000-2z"
                  clipRule="evenodd"
                />
              </svg>
              {error}
            </div>
          )}

          {/* Name */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-700">
              Full Name
            </label>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="e.g. Ahmed Ali"
              className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
            />
          </div>

          {/* Age */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-700">Age</label>
            <input
              type="number"
              name="age"
              value={form.age}
              onChange={handleChange}
              placeholder="e.g. 30"
              className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
            />
          </div>

          {/* Diagnosis */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-700">
              Diagnosis
            </label>
            <input
              type="text"
              name="diagnosis"
              value={form.diagnosis}
              onChange={handleChange}
              placeholder="e.g. Diabetes"
              className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
            />
          </div>

          {/* Doctor */}
          <div className="flex flex-col gap-1.5">
            <label className="text-sm font-medium text-slate-700">
              Assigned Doctor
            </label>
            <input
              type="text"
              name="doctor"
              value={form.doctor}
              onChange={handleChange}
              placeholder="e.g. Dr. Hassan"
              className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
            />
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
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
                {loadingMsg}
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
                    d="M12 4v16m8-8H4"
                  />
                </svg>
                Save Patient
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
