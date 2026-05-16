"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { hashPatientRecord } from "@/lib/hash";
import { verifyHashOnChain } from "@/lib/ethereum";

type Patient = {
  id: number;
  name: string;
  age: number;
  diagnosis: string;
  doctor: string;
  verified: boolean;
  record_hash: string | null;
  prev_hash: string | null;
  tx_hash: string | null;
};

type VerifyResult = {
  status: "loading" | "ok" | "tampered" | "no_hash";
  localMatch: boolean | null; // SHA-256 recompute vs Supabase stored hash
  onChainMatch: boolean | null; // Supabase stored hash vs Polygon contract
};

export default function PatientsTable() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit modal state
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    age: "",
    diagnosis: "",
    doctor: "",
  });
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete state
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Verify state
  const [verifyStatus, setVerifyStatus] = useState<
    Record<number, VerifyResult>
  >({});

  useEffect(() => {
    fetchPatients();
  }, []);

  async function fetchPatients() {
    setLoading(true);
    const { data, error } = await supabase
      .from("patients")
      .select("*")
      .order("id", { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setPatients(data || []);
    }
    setLoading(false);
  }

  // ── DELETE ──────────────────────────────────────────────
  async function handleDelete(id: number) {
    setDeletingId(id);
    setDeleteError(null);
    const { error } = await supabase.from("patients").delete().eq("id", id);
    if (error) {
      setDeleteError(error.message);
    } else {
      setPatients((prev) => prev.filter((p) => p.id !== id));
    }
    setDeletingId(null);
  }

  // ── VERIFY ──────────────────────────────────────────────
  async function handleVerify(patient: Patient) {
    if (!patient.record_hash) return;

    // Show loading state
    setVerifyStatus((prev) => ({
      ...prev,
      [patient.id]: { status: "loading", localMatch: null, onChainMatch: null },
    }));

    // ── Check 1: Recompute hash locally and compare to Supabase ──
    const freshHash = await hashPatientRecord({
      name: patient.name,
      age: patient.age,
      diagnosis: patient.diagnosis,
      doctor: patient.doctor,
      prev_hash: patient.prev_hash ?? "0".repeat(64),
    });
    const localMatch = freshHash === patient.record_hash;

    // ── Check 2: Compare Supabase hash vs what's stored on Polygon ──
    let onChainMatch: boolean | null = null;
    if (patient.tx_hash) {
      // Only check on-chain if a tx_hash exists (was stored on blockchain)
      onChainMatch = await verifyHashOnChain(patient.id, patient.record_hash);
    }

    const allOk =
      localMatch && (onChainMatch === null || onChainMatch === true);

    setVerifyStatus((prev) => ({
      ...prev,
      [patient.id]: {
        status: allOk ? "ok" : "tampered",
        localMatch,
        onChainMatch,
      },
    }));

    // Persist verified flag to Supabase if newly verified
    if (allOk && !patient.verified) {
      await supabase
        .from("patients")
        .update({ verified: true })
        .eq("id", patient.id);
      setPatients((prev) =>
        prev.map((p) => (p.id === patient.id ? { ...p, verified: true } : p)),
      );
    }
  }

  // ── EDIT ────────────────────────────────────────────────
  function openEdit(patient: Patient) {
    setEditingPatient(patient);
    setEditForm({
      name: patient.name,
      age: String(patient.age),
      diagnosis: patient.diagnosis,
      doctor: patient.doctor,
    });
    setEditError(null);
  }

  function closeEdit() {
    setEditingPatient(null);
    setEditError(null);
  }

  async function handleEditSave() {
    if (!editingPatient) return;
    if (
      !editForm.name ||
      !editForm.age ||
      !editForm.diagnosis ||
      !editForm.doctor
    ) {
      setEditError("Please fill in all fields.");
      return;
    }
    setEditLoading(true);
    setEditError(null);

    const { error } = await supabase
      .from("patients")
      .update({
        name: editForm.name,
        age: Number(editForm.age),
        diagnosis: editForm.diagnosis,
        doctor: editForm.doctor,
      })
      .eq("id", editingPatient.id);

    setEditLoading(false);

    if (error) {
      setEditError(error.message);
    } else {
      setPatients((prev) =>
        prev.map((p) =>
          p.id === editingPatient.id
            ? {
                ...p,
                name: editForm.name,
                age: Number(editForm.age),
                diagnosis: editForm.diagnosis,
                doctor: editForm.doctor,
              }
            : p,
        ),
      );
      closeEdit();
    }
  }

  return (
    <>
      {/* ── EDIT MODAL ─────────────────────────────────── */}
      {editingPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-slate-800">
                Edit Patient
              </h2>
              <button
                onClick={closeEdit}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {editError && (
              <div className="mb-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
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
                {editError}
              </div>
            )}

            <div className="flex flex-col gap-4">
              {[
                {
                  label: "Full Name",
                  key: "name",
                  type: "text",
                  placeholder: "e.g. Ahmed Ali",
                },
                {
                  label: "Age",
                  key: "age",
                  type: "number",
                  placeholder: "e.g. 30",
                },
                {
                  label: "Diagnosis",
                  key: "diagnosis",
                  type: "text",
                  placeholder: "e.g. Diabetes",
                },
                {
                  label: "Assigned Doctor",
                  key: "doctor",
                  type: "text",
                  placeholder: "e.g. Dr. Hassan",
                },
              ].map((field) => (
                <div key={field.key} className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    {field.label}
                  </label>
                  <input
                    type={field.type}
                    value={editForm[field.key as keyof typeof editForm]}
                    onChange={(e) =>
                      setEditForm({ ...editForm, [field.key]: e.target.value })
                    }
                    placeholder={field.placeholder}
                    className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none px-4 py-2.5 rounded-lg text-sm transition-all"
                  />
                </div>
              ))}
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={closeEdit}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleEditSave}
                disabled={editLoading}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2"
              >
                {editLoading ? (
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
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── TABLE CARD ─────────────────────────────────── */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {/* Table Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-800">
            Patients List
          </h2>
          <span className="text-sm text-slate-400">
            {patients.length} records
          </span>
        </div>

        {/* Delete error banner */}
        {deleteError && (
          <div className="mx-6 mt-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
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
            {deleteError}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-16 text-slate-400 gap-3">
            <svg
              className="w-5 h-5 animate-spin"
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
            <span className="text-sm">Loading patients...</span>
          </div>
        )}

        {/* Fetch Error */}
        {error && (
          <div className="mx-6 my-4 flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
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

        {/* Empty state */}
        {!loading && !error && patients.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400">
            <svg
              className="w-10 h-10 mb-3 text-slate-300"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 20h5v-2a4 4 0 00-5-3.87M9 20H4v-2a4 4 0 015-3.87m6-4a4 4 0 11-8 0 4 4 0 018 0z"
              />
            </svg>
            <p className="text-sm font-medium">No patients found</p>
            <p className="text-xs mt-1">Add a patient to see them here.</p>
          </div>
        )}

        {/* Table */}
        {!loading && !error && patients.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider">
                  <th className="px-6 py-3 text-left font-medium">Patient</th>
                  <th className="px-6 py-3 text-left font-medium">Age</th>
                  <th className="px-6 py-3 text-left font-medium">Diagnosis</th>
                  <th className="px-6 py-3 text-left font-medium">Doctor</th>
                  <th className="px-6 py-3 text-left font-medium">
                    Blockchain
                  </th>
                  <th className="px-6 py-3 text-left font-medium">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-semibold text-xs flex-shrink-0">
                          {p.name.charAt(0)}
                        </div>
                        <span className="font-medium text-slate-800">
                          {p.name}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4 text-slate-600">{p.age}</td>

                    <td className="px-6 py-4">
                      <span className="inline-block bg-blue-50 text-blue-700 text-xs font-medium px-2.5 py-1 rounded-full">
                        {p.diagnosis}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-slate-600">{p.doctor}</td>

                    {/* ── Blockchain column ── */}
                    <td className="px-6 py-4">
                      <div className="flex flex-col gap-1">
                        {/* Verified badge */}
                        {p.verified ? (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-xs font-semibold px-2.5 py-1 rounded-full w-fit">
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
                            Verified
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-500 text-xs font-medium px-2.5 py-1 rounded-full w-fit">
                            Unverified
                          </span>
                        )}
                        {/* On-chain link */}
                        {p.tx_hash ? (
                          <a
                            href={`https://amoy.polygonscan.com/tx/${p.tx_hash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-violet-600 hover:text-violet-800 font-medium"
                          >
                            <svg
                              className="w-3 h-3"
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
                            On-chain ↗
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400 italic">
                            No tx
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Edit button */}
                        <button
                          onClick={() => openEdit(p)}
                          className="inline-flex items-center gap-1 bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                        >
                          <svg
                            className="w-3 h-3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 2.828L11.828 15.828a2 2 0 01-1.414.586H8v-2.414a2 2 0 01.586-1.414z"
                            />
                          </svg>
                          Edit
                        </button>

                        {/* Verify button — shown when not yet checked */}
                        {p.record_hash && !verifyStatus[p.id] && (
                          <button
                            onClick={() => handleVerify(p)}
                            className="inline-flex items-center gap-1 bg-violet-50 text-violet-700 hover:bg-violet-100 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                          >
                            <svg
                              className="w-3 h-3"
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
                            Verify
                          </button>
                        )}

                        {/* Verifying spinner */}
                        {verifyStatus[p.id]?.status === "loading" && (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <svg
                              className="w-3 h-3 animate-spin"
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
                            Checking...
                          </span>
                        )}

                        {/* Verify result: all ok */}
                        {verifyStatus[p.id]?.status === "ok" && (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg">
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
                              Intact ✓
                            </span>
                            <span className="text-xs text-slate-400">
                              Local ✓
                              {verifyStatus[p.id]?.onChainMatch !== null
                                ? " · Chain ✓"
                                : ""}
                            </span>
                          </div>
                        )}

                        {/* Verify result: tampered */}
                        {verifyStatus[p.id]?.status === "tampered" && (
                          <div className="flex flex-col gap-0.5">
                            <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 text-xs font-semibold px-2.5 py-1.5 rounded-lg">
                              <svg
                                className="w-3 h-3"
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path
                                  fillRule="evenodd"
                                  d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                                  clipRule="evenodd"
                                />
                              </svg>
                              Tampered! ✗
                            </span>
                            <span className="text-xs text-red-400">
                              Local {verifyStatus[p.id]?.localMatch ? "✓" : "✗"}
                              {verifyStatus[p.id]?.onChainMatch !== null
                                ? ` · Chain ${verifyStatus[p.id]?.onChainMatch ? "✓" : "✗"}`
                                : ""}
                            </span>
                          </div>
                        )}

                        {/* Delete button */}
                        <button
                          onClick={() => handleDelete(p.id)}
                          disabled={deletingId === p.id}
                          className="inline-flex items-center gap-1 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                        >
                          {deletingId === p.id ? (
                            <svg
                              className="w-3 h-3 animate-spin"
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
                          ) : (
                            <svg
                              className="w-3 h-3"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={2}
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M9 7h6m2 0a1 1 0 00-1-1h-4a1 1 0 00-1 1H5"
                              />
                            </svg>
                          )}
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
