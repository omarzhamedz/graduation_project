import PatientsTable from "@/app/components/PatientsTable";

export default function PatientsPage() {
  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-800">Patients</h1>
        <p className="text-slate-500 mt-1">
          Manage and view all patient records.
        </p>
      </div>

      <PatientsTable />
    </div>
  );
}
