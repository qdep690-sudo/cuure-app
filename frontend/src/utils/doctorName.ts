/** Ensures a doctor's display name always carries the "Dr." prefix, without duplicating it. */
export function formatDoctorName(rawName: string | null | undefined): string {
  const name = String(rawName ?? "").trim();
  if (!name) return "Doctor";
  const stripped = name.replace(/^dr\.?\s+/i, "").trim();
  if (!stripped) return name;
  return `Dr. ${stripped}`;
}
