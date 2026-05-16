"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

interface Stats {
  patients: number;
  pharmacies: number;
  labs: number;
  bills: number;
  reports: number;
}

export default function HospitalDashboard() {
  const [stats, setStats] = useState<Stats>({
    patients: 0,
    pharmacies: 0,
    labs: 0,
    bills: 0,
    reports: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const [p, ph, l, b, r] = await Promise.all([
        supabase.from("patients").select("id", { count: "exact", head: true }),
        supabase
          .from("pharmacies")
          .select("id", { count: "exact", head: true }),
        supabase.from("labs").select("id", { count: "exact", head: true }),
        supabase.from("bills").select("id", { count: "exact", head: true }),
        supabase.from("reports").select("id", { count: "exact", head: true }),
      ]);
      setStats({
        patients: p.count ?? 0,
        pharmacies: ph.count ?? 0,
        labs: l.count ?? 0,
        bills: b.count ?? 0,
        reports: r.count ?? 0,
      });
      setLoading(false);
    }
    load();
  }, []);

  const cards = [
    {
      label: "Total Patients",
      value: stats.patients,
      color: "bg-blue-500",
      icon: (
        <svg
          className="w-7 h-7 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6 5.87V17a4 4 0 00-1-2.68M15 7a4 4 0 11-8 0 4 4 0 018 0z"
          />
        </svg>
      ),
    },
    {
      label: "Pharmacies",
      value: stats.pharmacies,
      color: "bg-emerald-500",
      icon: (
        <svg
          className="w-7 h-7 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0H5m14 0h2M5 21H3M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 8v-4a1 1 0 011-1h2a1 1 0 011 1v4m-4 0h4"
          />
        </svg>
      ),
    },
    {
      label: "Labs",
      value: stats.labs,
      color: "bg-violet-500",
      icon: (
        <svg
          className="w-7 h-7 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082"
          />
        </svg>
      ),
    },
    {
      label: "Bills Issued",
      value: stats.bills,
      color: "bg-amber-500",
      icon: (
        <svg
          className="w-7 h-7 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      ),
    },
    {
      label: "Lab Reports",
      value: stats.reports,
      color: "bg-rose-500",
      icon: (
        <svg
          className="w-7 h-7 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
          />
        </svg>
      ),
    },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-800 mb-1">Dashboard</h1>
      <p className="text-slate-500 text-sm mb-6">
        Overview of the hospital system
      </p>

      {loading ? (
        <div className="text-slate-400 text-sm">Loading statistics…</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          {cards.map((card) => (
            <div
              key={card.label}
              className="bg-white rounded-2xl shadow-sm border border-slate-100 flex items-center gap-4 p-5"
            >
              <div
                className={`w-14 h-14 rounded-xl ${card.color} flex items-center justify-center flex-shrink-0`}
              >
                {card.icon}
              </div>
              <div>
                <div className="text-3xl font-bold text-slate-800">
                  {card.value}
                </div>
                <div className="text-sm text-slate-500 mt-0.5">
                  {card.label}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
