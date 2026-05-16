"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  hashBillRecord,
  hashReportRecord,
  hashPatientRecord,
  GENESIS_PREV_HASH,
} from "@/lib/hash";

const POLYGONSCAN = "https://amoy.polygonscan.com/tx/";

interface Patient {
  id: number;
  name: string;
  age: number;
  diagnosis: string;
  doctor: string;
  record_hash: string | null;
  prev_hash: string | null;
  tx_hash: string | null;
  created_at: string;
}

interface Bill {
  id: number;
  patient_id: number;
  pharmacy_id: number | null;
  items: string;
  amount: number;
  bill_date: string;
  record_hash: string | null;
  prev_hash: string | null;
  tx_hash: string | null;
  pharmacies?: { name: string } | null;
}

interface Report {
  id: number;
  patient_id: number;
  lab_id: number | null;
  report_type: string;
  values: string;
  report_date: string;
  record_hash: string | null;
  prev_hash: string | null;
  tx_hash: string | null;
  labs?: { name: string } | null;
}

type VerifyStatus = "idle" | "loading" | "intact" | "tampered";
interface BillVerify {
  [id: number]: { status: VerifyStatus; localMatch?: boolean };
}
interface ReportVerify {
  [id: number]: { status: VerifyStatus; localMatch?: boolean };
}

const EMPTY_FORM = { name: "", age: "", diagnosis: "", doctor: "" };

export default function HospitalPatientsPage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // CRUD modal
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Expanded row
  const [expanded, setExpanded] = useState<number | null>(null);
  const [bills, setBills] = useState<Bill[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [billVerify, setBillVerify] = useState<BillVerify>({});
  const [reportVerify, setReportVerify] = useState<ReportVerify>({});

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("patients")
      .select("*")
      .order("created_at", { ascending: false });
    setPatients(data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setShowModal(true);
  }

  function openEdit(p: Patient, e: React.MouseEvent) {
    e.stopPropagation();
    setEditing(p);
    setForm({
      name: p.name,
      age: String(p.age),
      diagnosis: p.diagnosis,
      doctor: p.doctor,
    });
    setFormError("");
    setShowModal(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (
      !form.name.trim() ||
      !form.age ||
      !form.diagnosis.trim() ||
      !form.doctor.trim()
    ) {
      setFormError("All fields are required.");
      return;
    }
    const age = parseInt(form.age);
    if (isNaN(age) || age < 0 || age > 150) {
      setFormError("Enter a valid age.");
      return;
    }
    setSaving(true);
    setFormError("");

    if (editing) {
      const prevHash = editing.prev_hash ?? GENESIS_PREV_HASH;
      const recordHash = await hashPatientRecord({
        name: form.name.trim(),
        age,
        diagnosis: form.diagnosis.trim(),
        doctor: form.doctor.trim(),
        prev_hash: prevHash,
      });
      await supabase
        .from("patients")
        .update({
          name: form.name.trim(),
          age,
          diagnosis: form.diagnosis.trim(),
          doctor: form.doctor.trim(),
          record_hash: recordHash,
        })
        .eq("id", editing.id);
    } else {
      const { data: last } = await supabase
        .from("patients")
        .select("record_hash")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      const prevHash = last?.record_hash ?? GENESIS_PREV_HASH;
      const recordHash = await hashPatientRecord({
        name: form.name.trim(),
        age,
        diagnosis: form.diagnosis.trim(),
        doctor: form.doctor.trim(),
        prev_hash: prevHash,
      });
      const { data: inserted } = await supabase
        .from("patients")
        .insert({
          name: form.name.trim(),
          age,
          diagnosis: form.diagnosis.trim(),
          doctor: form.doctor.trim(),
          record_hash: recordHash,
          prev_hash: prevHash,
        })
        .select()
        .single();
      if (inserted) {
        try {
          const res = await fetch("/api/store-hash", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ patientId: inserted.id, recordHash }),
          });
          const json = await res.json();
          if (json.txHash)
            await supabase
              .from("patients")
              .update({ tx_hash: json.txHash })
              .eq("id", inserted.id);
        } catch {
          /* blockchain unavailable — hash still saved locally */
        }
      }
    }
    setSaving(false);
    setShowModal(false);
    load();
  }

  async function handleDelete(id: number, e: React.MouseEvent) {
    e.stopPropagation();
    if (!confirm("Delete this patient and all their records?")) return;
    await supabase.from("patients").delete().eq("id", id);
    if (expanded === id) setExpanded(null);
    load();
  }

  async function openPatient(id: number) {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    setDetailLoading(true);
    setBillVerify({});
    setReportVerify({});
    const [billsRes, reportsRes] = await Promise.all([
      supabase
        .from("bills")
        .select("*, pharmacies(name)")
        .eq("patient_id", id)
        .order("bill_date"),
      supabase
        .from("reports")
        .select("*, labs(name)")
        .eq("patient_id", id)
        .order("report_date"),
    ]);
    setBills(billsRes.data ?? []);
    setReports(reportsRes.data ?? []);
    setDetailLoading(false);
  }

  async function verifyBill(b: Bill) {
    setBillVerify((v) => ({ ...v, [b.id]: { status: "loading" } }));
    if (!b.record_hash) {
      setBillVerify((v) => ({ ...v, [b.id]: { status: "idle" } }));
      return;
    }
    const recomputed = await hashBillRecord({
      patient_id: b.patient_id,
      pharmacy_id: b.pharmacy_id,
      items: b.items,
      amount: b.amount,
      bill_date: b.bill_date,
      prev_hash: b.prev_hash ?? "0".repeat(64),
    });
    const localMatch = recomputed === b.record_hash;
    setBillVerify((v) => ({
      ...v,
      [b.id]: { status: localMatch ? "intact" : "tampered", localMatch },
    }));
  }

  async function verifyReport(r: Report) {
    setReportVerify((v) => ({ ...v, [r.id]: { status: "loading" } }));
    if (!r.record_hash) {
      setReportVerify((v) => ({ ...v, [r.id]: { status: "idle" } }));
      return;
    }
    const recomputed = await hashReportRecord({
      patient_id: r.patient_id,
      lab_id: r.lab_id,
      report_type: r.report_type,
      values: r.values,
      report_date: r.report_date,
      prev_hash: r.prev_hash ?? "0".repeat(64),
    });
    const localMatch = recomputed === r.record_hash;
    setReportVerify((v) => ({
      ...v,
      [r.id]: { status: localMatch ? "intact" : "tampered", localMatch },
    }));
  }

  const filtered = patients.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.diagnosis.toLowerCase().includes(search.toLowerCase()) ||
      p.doctor.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Patients</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Manage patient records, bills and lab reports
          </p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm transition-colors"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4.5v15m7.5-7.5h-15"
            />
          </svg>
          Add Patient
        </button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden mb-4">
        <div className="p-4 border-b border-slate-100">
          <input
            type="text"
            placeholder="Search by name, diagnosis or doctor…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full max-w-sm border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none px-4 py-2 rounded-lg text-sm transition-all"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 bg-slate-50 text-xs uppercase tracking-wide">
                <th className="px-5 py-3 font-medium">#</th>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Age</th>
                <th className="px-5 py-3 font-medium">Diagnosis</th>
                <th className="px-5 py-3 font-medium">Doctor</th>
                <th className="px-5 py-3 font-medium">Blockchain</th>
                <th className="px-5 py-3 font-medium text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-slate-400"
                  >
                    Loading…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-8 text-center text-slate-400"
                  >
                    No patients found.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <>
                    <tr
                      key={p.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-5 py-3 text-slate-400">{p.id}</td>
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {p.name}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{p.age}</td>
                      <td className="px-5 py-3 text-slate-600">
                        {p.diagnosis}
                      </td>
                      <td className="px-5 py-3 text-slate-600">{p.doctor}</td>
                      <td className="px-5 py-3">
                        {p.tx_hash ? (
                          <a
                            href={POLYGONSCAN + p.tx_hash}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2 py-1 rounded-lg hover:bg-blue-100 transition-colors"
                          >
                            ✓ On-chain ↗
                          </a>
                        ) : p.record_hash ? (
                          <span className="text-xs bg-yellow-50 text-yellow-700 border border-yellow-200 px-2 py-1 rounded-lg">
                            Hash only
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => openEdit(p, e)}
                            className="text-blue-600 hover:text-blue-800 font-medium text-xs px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={(e) => handleDelete(p.id, e)}
                            className="text-red-500 hover:text-red-700 font-medium text-xs px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                          >
                            Delete
                          </button>
                          <button
                            onClick={() => openPatient(p.id)}
                            className="text-slate-500 hover:text-slate-700 font-medium text-xs px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
                          >
                            {expanded === p.id ? "Hide ▲" : "View ▼"}
                          </button>
                        </div>
                      </td>
                    </tr>

                    {expanded === p.id && (
                      <tr key={`detail-${p.id}`}>
                        <td colSpan={7} className="bg-slate-50 px-6 py-5">
                          {detailLoading ? (
                            <p className="text-slate-400 text-sm">
                              Loading records…
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                              {/* Bills */}
                              <div>
                                <h3 className="text-sm font-semibold text-emerald-700 mb-3 flex items-center gap-2">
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
                                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                    />
                                  </svg>
                                  Bills ({bills.length})
                                </h3>
                                {bills.length === 0 ? (
                                  <p className="text-slate-400 text-xs">
                                    No bills issued.
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {bills.map((b) => {
                                      const vs = billVerify[b.id];
                                      return (
                                        <div
                                          key={b.id}
                                          className="bg-white rounded-xl border border-slate-200 p-3"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div>
                                              <div className="text-xs font-semibold text-slate-700">
                                                {b.pharmacies?.name ?? "—"} · $
                                                {Number(b.amount).toFixed(2)}
                                              </div>
                                              <div className="text-xs text-slate-500 mt-0.5">
                                                {b.items}
                                              </div>
                                              <div className="text-xs text-slate-400 mt-1">
                                                {b.bill_date}
                                              </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                                              {b.tx_hash && (
                                                <a
                                                  href={POLYGONSCAN + b.tx_hash}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="text-xs text-emerald-600 hover:underline"
                                                >
                                                  On-chain ↗
                                                </a>
                                              )}
                                              <button
                                                onClick={() => verifyBill(b)}
                                                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg transition-colors"
                                              >
                                                {vs?.status === "loading"
                                                  ? "Checking…"
                                                  : "Verify"}
                                              </button>
                                              {vs &&
                                                vs.status !== "loading" &&
                                                vs.status !== "idle" && (
                                                  <span
                                                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${vs.status === "intact" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}
                                                  >
                                                    {vs.status === "intact"
                                                      ? "Intact ✓"
                                                      : "Tampered! ✗"}
                                                  </span>
                                                )}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Reports */}
                              <div>
                                <h3 className="text-sm font-semibold text-violet-700 mb-3 flex items-center gap-2">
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
                                      d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082"
                                    />
                                  </svg>
                                  Lab Reports ({reports.length})
                                </h3>
                                {reports.length === 0 ? (
                                  <p className="text-slate-400 text-xs">
                                    No lab reports.
                                  </p>
                                ) : (
                                  <div className="space-y-2">
                                    {reports.map((r) => {
                                      const vs = reportVerify[r.id];
                                      return (
                                        <div
                                          key={r.id}
                                          className="bg-white rounded-xl border border-slate-200 p-3"
                                        >
                                          <div className="flex items-start justify-between gap-2">
                                            <div>
                                              <div className="text-xs font-semibold text-slate-700">
                                                {r.report_type} ·{" "}
                                                {r.labs?.name ?? "—"}
                                              </div>
                                              <div className="text-xs text-slate-500 mt-0.5">
                                                {r.values}
                                              </div>
                                              <div className="text-xs text-slate-400 mt-1">
                                                {r.report_date}
                                              </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                                              {r.tx_hash && (
                                                <a
                                                  href={POLYGONSCAN + r.tx_hash}
                                                  target="_blank"
                                                  rel="noopener noreferrer"
                                                  className="text-xs text-violet-600 hover:underline"
                                                >
                                                  On-chain ↗
                                                </a>
                                              )}
                                              <button
                                                onClick={() => verifyReport(r)}
                                                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 rounded-lg transition-colors"
                                              >
                                                {vs?.status === "loading"
                                                  ? "Checking…"
                                                  : "Verify"}
                                              </button>
                                              {vs &&
                                                vs.status !== "loading" &&
                                                vs.status !== "idle" && (
                                                  <span
                                                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${vs.status === "intact" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}
                                                  >
                                                    {vs.status === "intact"
                                                      ? "Intact ✓"
                                                      : "Tampered! ✗"}
                                                  </span>
                                                )}
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Patient Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-5">
              {editing ? "Edit Patient" : "Add New Patient"}
            </h2>
            {formError && (
              <p className="text-red-500 text-sm mb-3 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                {formError}
              </p>
            )}
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  placeholder="John Doe"
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Age <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min="0"
                  max="150"
                  value={form.age}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, age: e.target.value }))
                  }
                  placeholder="35"
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Diagnosis <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.diagnosis}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, diagnosis: e.target.value }))
                  }
                  placeholder="Hypertension"
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Doctor <span className="text-red-500">*</span>
                </label>
                <input
                  value={form.doctor}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, doctor: e.target.value }))
                  }
                  placeholder="Dr. Smith"
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                />
              </div>
              <div className="flex gap-3 mt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {saving
                    ? "Saving…"
                    : editing
                      ? "Save Changes"
                      : "Add Patient"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
