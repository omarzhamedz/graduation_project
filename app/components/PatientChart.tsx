"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const data = [
  { month: "Jan", patients: 30 },
  { month: "Feb", patients: 45 },
  { month: "Mar", patients: 60 },
  { month: "Apr", patients: 50 },
  { month: "May", patients: 80 },
];

export default function PatientChart() {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 mt-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-slate-800">
          Patient Records Growth
        </h2>
        <p className="text-sm text-slate-400">Monthly patient registrations</p>
      </div>

      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data}>
          <XAxis dataKey="month" />
          <YAxis />
          <Tooltip />
          <Line type="monotone" dataKey="patients" stroke="#2563eb" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
