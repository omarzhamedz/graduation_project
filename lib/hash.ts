/**
 * Generates a SHA-256 hash of a patient block using the Web Crypto API.
 * Works in the browser (and Node.js 18+).
 *
 * The hash is computed over:
 *   - The patient data fields (name, age, diagnosis, doctor)
 *   - The previous block's hash (prev_hash)
 *
 * This creates a cryptographic chain: changing any record or its position
 * breaks all subsequent hashes.
 */
export async function hashPatientRecord(record: {
  name: string;
  age: number;
  diagnosis: string;
  doctor: string;
  prev_hash: string; // hash of the previous block ("0000...0" for genesis block)
}): Promise<string> {
  // Canonical JSON — sorted keys, trimmed strings, no extra whitespace
  const payload = JSON.stringify({
    age: record.age,
    diagnosis: record.diagnosis.trim(),
    doctor: record.doctor.trim(),
    name: record.name.trim(),
    prev_hash: record.prev_hash,
  });

  const encoder = new TextEncoder();
  const data = encoder.encode(payload);

  const hashBuffer = await crypto.subtle.digest("SHA-256", data);

  // Convert ArrayBuffer → hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return hashHex;
}

/**
 * The genesis prev_hash — used for the very first block in the chain.
 * A fixed string of 64 zeros (like Bitcoin's genesis block).
 */
export const GENESIS_PREV_HASH = "0".repeat(64);

/**
 * Hashes a pharmacy bill record.
 */
export async function hashBillRecord(record: {
  patient_id: number;
  pharmacy_id: number | null;
  items: string;
  amount: number;
  bill_date: string;
  prev_hash: string;
}): Promise<string> {
  const payload = JSON.stringify({
    amount: record.amount,
    bill_date: record.bill_date,
    items: record.items.trim(),
    patient_id: record.patient_id,
    pharmacy_id: record.pharmacy_id,
    prev_hash: record.prev_hash,
  });
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Hashes a lab report record.
 */
export async function hashReportRecord(record: {
  patient_id: number;
  lab_id: number | null;
  report_type: string;
  values: string;
  report_date: string;
  prev_hash: string;
}): Promise<string> {
  const payload = JSON.stringify({
    lab_id: record.lab_id,
    patient_id: record.patient_id,
    prev_hash: record.prev_hash,
    report_date: record.report_date,
    report_type: record.report_type.trim(),
    values: record.values.trim(),
  });
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
