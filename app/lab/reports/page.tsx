"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { hashReportRecord, GENESIS_PREV_HASH } from "@/lib/hash";

const POLYGONSCAN = "https://amoy.polygonscan.com/tx/";

interface Patient {
  id: number;
  name: string;
}
interface Lab {
  id: number;
  name: string;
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
  created_at: string;
  patients?: { name: string } | null;
  labs?: { name: string } | null;
}

const EMPTY = {
  patient_id: "",
  lab_id: "",
  report_type: "",
  values: "",
  report_date: new Date().toISOString().split("T")[0],
};

const REPORT_TYPES = [
  "Blood Test (CBC)",
  "Blood Chemistry Panel",
  "Urinalysis",
  "X-Ray",
  "MRI",
  "CT Scan",
  "ECG",
  "Liver Function Test",
  "Kidney Function Test",
  "Thyroid Panel",
  "Other",
];

export default function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [labs, setLabs] = useState<Lab[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [filterPatient, setFilterPatient] = useState("");
  const [filterDate, setFilterDate] = useState("");
  const [blockchainStatus, setBlockchainStatus] = useState<
    Record<number, string>
  >({});

  async function load() {
    setLoading(true);
    const [reportsRes, patientsRes, labsRes] = await Promise.all([
      supabase
        .from("reports")
        .select("*, patients(name), labs(name)")
        .order("created_at", { ascending: false }),
      supabase.from("patients").select("id, name").order("name"),
      supabase.from("labs").select("id, name").order("name"),
    ]);
    setReports(reportsRes.data ?? []);
    setPatients(patientsRes.data ?? []);
    setLabs(labsRes.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!form.patient_id || !form.report_type.trim() || !form.values.trim()) {
      setError("Patient, report type and values are required.");
      return;
    }
    setSaving(true);
    setError("");

    try {
      const { data: lastReport } = await supabase
        .from("reports")
        .select("record_hash")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      const prevHash = lastReport?.record_hash ?? GENESIS_PREV_HASH;

      const reportData = {
        patient_id: Number(form.patient_id),
        lab_id: form.lab_id ? Number(form.lab_id) : null,
        report_type: form.report_type.trim(),
        values: form.values.trim(),
        report_date: form.report_date,
        prev_hash: prevHash,
      };

      const { data: inserted, error: insertErr } = await supabase
        .from("reports")
        .insert({ ...reportData, record_hash: null, tx_hash: null })
        .select()
        .single();

      if (insertErr || !inserted)
        throw new Error(insertErr?.message ?? "Insert failed");

      const recordHash = await hashReportRecord({ ...reportData });

      setBlockchainStatus((s) => ({
        ...s,
        [inserted.id]: "Submitting to blockchain…",
      }));
      let txHash: string | null = null;
      try {
        const res = await fetch("/api/store-report-hash", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reportId: inserted.id, recordHash }),
        });
        const json = await res.json();
        txHash = json.txHash ?? null;
      } catch {
        // blockchain failed silently
      }

      await supabase
        .from("reports")
        .update({ record_hash: recordHash, tx_hash: txHash })
        .eq("id", inserted.id);
      setBlockchainStatus((s) => ({
        ...s,
        [inserted.id]: txHash ? "✓ On-chain" : "Hash saved (no tx)",
      }));
      setShowModal(false);
      setForm(EMPTY);
      load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save report.");
    }
    setSaving(false);
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this report?")) return;
    await supabase.from("reports").delete().eq("id", id);
    load();
  }

  const filtered = reports.filter((r) => {
    const patMatch = !filterPatient || String(r.patient_id) === filterPatient;
    const dateMatch = !filterDate || r.report_date === filterDate;
    return patMatch && dateMatch;
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Lab Reports</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Issue and manage lab reports
          </p>
        </div>
        <button
          onClick={() => {
            setForm(EMPTY);
            setError("");
            setShowModal(true);
          }}
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm transition-colors"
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
          New Report
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <select
          value={filterPatient}
          onChange={(e) => setFilterPatient(e.target.value)}
          className="border border-slate-200 bg-white focus:border-violet-500 outline-none px-3 py-2 rounded-lg text-sm"
        >
          <option value="">All Patients</option>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="border border-slate-200 bg-white focus:border-violet-500 outline-none px-3 py-2 rounded-lg text-sm"
        />
        {(filterPatient || filterDate) && (
          <button
            onClick={() => {
              setFilterPatient("");
              setFilterDate("");
            }}
            className="text-sm text-slate-500 hover:text-slate-700 px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 bg-slate-50 text-xs uppercase tracking-wide">
                <th className="px-5 py-3 font-medium">#</th>
                <th className="px-5 py-3 font-medium">Patient</th>
                <th className="px-5 py-3 font-medium">Lab</th>
                <th className="px-5 py-3 font-medium">Type</th>
                <th className="px-5 py-3 font-medium">Values</th>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-5 py-3 font-medium">Blockchain</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-center text-slate-400"
                  >
                    Loading…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-5 py-8 text-center text-slate-400"
                  >
                    No reports found.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-5 py-3 text-slate-400">{r.id}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {r.patients?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {r.labs?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3">
                      <span className="bg-violet-50 text-violet-700 text-xs px-2 py-1 rounded-lg border border-violet-100 font-medium">
                        {r.report_type}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600 max-w-xs truncate">
                      {r.values}
                    </td>
                    <td className="px-5 py-3 text-slate-500">
                      {r.report_date}
                    </td>
                    <td className="px-5 py-3">
                      {blockchainStatus[r.id] ? (
                        <span className="text-xs text-slate-500">
                          {blockchainStatus[r.id]}
                        </span>
                      ) : r.tx_hash ? (
                        <a
                          href={POLYGONSCAN + r.tx_hash}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs bg-violet-50 text-violet-700 border border-violet-200 px-2 py-1 rounded-lg hover:bg-violet-100 transition-colors"
                        >
                          ✓ On-chain ↗
                        </a>
                      ) : r.record_hash ? (
                        <span className="text-xs bg-yellow-50 text-yellow-700 border border-yellow-200 px-2 py-1 rounded-lg">
                          Hash only
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleDelete(r.id)}
                        className="text-red-500 hover:text-red-700 font-medium text-xs px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Report Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-slate-800 mb-5">
              New Lab Report
            </h2>
            {error && (
              <p className="text-red-500 text-sm mb-3 bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                {error}
              </p>
            )}
            <form onSubmit={handleAdd} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Patient <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.patient_id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, patient_id: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-violet-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                >
                  <option value="">Select patient…</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Lab
                </label>
                <select
                  value={form.lab_id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, lab_id: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-violet-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                >
                  <option value="">Select lab…</option>
                  {labs.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Report Type <span className="text-red-500">*</span>
                </label>
                <select
                  value={form.report_type}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, report_type: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-violet-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                >
                  <option value="">Select type…</option>
                  {REPORT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Values / Results <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={form.values}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, values: e.target.value }))
                  }
                  rows={4}
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-violet-500 outline-none px-4 py-2.5 rounded-lg text-sm resize-none"
                  placeholder="WBC: 7.2, RBC: 4.8, Hgb: 14.2…"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Date
                </label>
                <input
                  type="date"
                  value={form.report_date}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, report_date: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-violet-500 outline-none px-4 py-2.5 rounded-lg text-sm"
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
                  className="flex-1 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
