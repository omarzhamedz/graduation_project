"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { hashBillRecord, GENESIS_PREV_HASH } from "@/lib/hash";

const POLYGONSCAN = "https://amoy.polygonscan.com/tx/";

interface Patient {
  id: number;
  name: string;
}
interface Pharmacy {
  id: number;
  name: string;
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
  created_at: string;
  patients?: { name: string } | null;
  pharmacies?: { name: string } | null;
}

const EMPTY = {
  patient_id: "",
  pharmacy_id: "",
  items: "",
  amount: "",
  bill_date: new Date().toISOString().split("T")[0],
};

export default function BillsPage() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [pharmacies, setPharmacies] = useState<Pharmacy[]>([]);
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
    const [billsRes, patientsRes, pharmsRes] = await Promise.all([
      supabase
        .from("bills")
        .select("*, patients(name), pharmacies(name)")
        .order("created_at", { ascending: false }),
      supabase.from("patients").select("id, name").order("name"),
      supabase.from("pharmacies").select("id, name").order("name"),
    ]);
    setBills(billsRes.data ?? []);
    setPatients(patientsRes.data ?? []);
    setPharmacies(pharmsRes.data ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!form.patient_id || !form.items.trim() || !form.amount) {
      setError("Patient, items and amount are required.");
      return;
    }
    setSaving(true);
    setError("");

    try {
      // Get prev hash
      const { data: lastBill } = await supabase
        .from("bills")
        .select("record_hash")
        .order("created_at", { ascending: false })
        .limit(1)
        .single();
      const prevHash = lastBill?.record_hash ?? GENESIS_PREV_HASH;

      const billData = {
        patient_id: Number(form.patient_id),
        pharmacy_id: form.pharmacy_id ? Number(form.pharmacy_id) : null,
        items: form.items.trim(),
        amount: parseFloat(form.amount),
        bill_date: form.bill_date,
        prev_hash: prevHash,
      };

      // Insert first to get ID
      const { data: inserted, error: insertErr } = await supabase
        .from("bills")
        .insert({ ...billData, record_hash: null, tx_hash: null })
        .select()
        .single();

      if (insertErr || !inserted)
        throw new Error(insertErr?.message ?? "Insert failed");

      // Compute hash
      const recordHash = await hashBillRecord({ ...billData });

      // Store on-chain
      setBlockchainStatus((s) => ({
        ...s,
        [inserted.id]: "Submitting to blockchain…",
      }));
      let txHash: string | null = null;
      try {
        const res = await fetch("/api/store-bill-hash", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ billId: inserted.id, recordHash }),
        });
        const json = await res.json();
        txHash = json.txHash ?? null;
      } catch {
        // blockchain failed, still save the hash
      }

      // Update with hash + tx_hash
      await supabase
        .from("bills")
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
      setError(err instanceof Error ? err.message : "Failed to save bill.");
    }
    setSaving(false);
  }

  async function handleDelete(id: number) {
    if (!confirm("Delete this bill?")) return;
    await supabase.from("bills").delete().eq("id", id);
    load();
  }

  const filtered = bills.filter((b) => {
    const patMatch = !filterPatient || String(b.patient_id) === filterPatient;
    const dateMatch = !filterDate || b.bill_date === filterDate;
    return patMatch && dateMatch;
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Bills</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Issue and manage pharmacy bills
          </p>
        </div>
        <button
          onClick={() => {
            setForm(EMPTY);
            setError("");
            setShowModal(true);
          }}
          className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-sm transition-colors"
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
          New Bill
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-5">
        <select
          value={filterPatient}
          onChange={(e) => setFilterPatient(e.target.value)}
          className="border border-slate-200 bg-white focus:border-emerald-500 outline-none px-3 py-2 rounded-lg text-sm"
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
          className="border border-slate-200 bg-white focus:border-emerald-500 outline-none px-3 py-2 rounded-lg text-sm"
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
                <th className="px-5 py-3 font-medium">Pharmacy</th>
                <th className="px-5 py-3 font-medium">Items</th>
                <th className="px-5 py-3 font-medium">Amount</th>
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
                    No bills found.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr
                    key={b.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-5 py-3 text-slate-400">{b.id}</td>
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {b.patients?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {b.pharmacies?.name ?? "—"}
                    </td>
                    <td className="px-5 py-3 text-slate-600 max-w-xs truncate">
                      {b.items}
                    </td>
                    <td className="px-5 py-3 text-slate-800 font-medium">
                      ${Number(b.amount).toFixed(2)}
                    </td>
                    <td className="px-5 py-3 text-slate-500">{b.bill_date}</td>
                    <td className="px-5 py-3">
                      {blockchainStatus[b.id] ? (
                        <span className="text-xs text-slate-500">
                          {blockchainStatus[b.id]}
                        </span>
                      ) : b.tx_hash ? (
                        <a
                          href={POLYGONSCAN + b.tx_hash}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded-lg hover:bg-emerald-100 transition-colors"
                        >
                          ✓ On-chain ↗
                        </a>
                      ) : b.record_hash ? (
                        <span className="text-xs bg-yellow-50 text-yellow-700 border border-yellow-200 px-2 py-1 rounded-lg">
                          Hash only
                        </span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => handleDelete(b.id)}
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

      {/* Add Bill Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-semibold text-slate-800 mb-5">
              New Bill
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
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none px-4 py-2.5 rounded-lg text-sm"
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
                  Pharmacy
                </label>
                <select
                  value={form.pharmacy_id}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, pharmacy_id: e.target.value }))
                  }
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                >
                  <option value="">Select pharmacy…</option>
                  {pharmacies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-medium text-slate-700">
                  Items / Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={form.items}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, items: e.target.value }))
                  }
                  rows={3}
                  className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none px-4 py-2.5 rounded-lg text-sm resize-none"
                  placeholder="Medication A x2, Medication B x1…"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Amount ($) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.amount}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, amount: e.target.value }))
                    }
                    className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                    placeholder="0.00"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-medium text-slate-700">
                    Date
                  </label>
                  <input
                    type="date"
                    value={form.bill_date}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, bill_date: e.target.value }))
                    }
                    className="border border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-500 outline-none px-4 py-2.5 rounded-lg text-sm"
                  />
                </div>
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
                  className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Issue Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
