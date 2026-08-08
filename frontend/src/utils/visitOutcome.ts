/** Shared visit-outcome helpers for patient + doctor UIs. */

export const MISSED_OUTCOMES = [
  "doctor_unavailable",
  "patient_no_show",
  "not_consulted",
] as const;

export type MissedOutcome = (typeof MISSED_OUTCOMES)[number];

/** Missed / cancelled visit marks. */
export const isMissedVisit = (outcome?: string | null) =>
  !!outcome && (MISSED_OUTCOMES as readonly string[]).includes(outcome);

/** Doctor already added a clinical note or attachment. */
export const hasDoctorUpdate = (opts: {
  doctorNote?: string | null;
  doctorMediaUrl?: string | null;
}) => !!(opts.doctorNote?.trim() || opts.doctorMediaUrl?.trim());

/**
 * Locked once cancelled, or once consulted (note/upload/completed).
 * No further cancel / note / upload actions.
 */
export const isVisitLocked = (opts: {
  outcome?: string | null;
  doctorNote?: string | null;
  doctorMediaUrl?: string | null;
  isUpcoming?: boolean;
}) => {
  if (isMissedVisit(opts.outcome)) return true;
  if (hasDoctorUpdate(opts)) return true;
  if (opts.outcome === "completed") return true;
  return false;
};

/** Effective outcome for banners — consulted wins via evidence on any date. */
export const displayOutcome = (opts: {
  outcome?: string | null;
  doctorNote?: string | null;
  doctorMediaUrl?: string | null;
  isUpcoming?: boolean;
}) => {
  if (isMissedVisit(opts.outcome)) return opts.outcome || "";
  if (hasDoctorUpdate(opts) || opts.outcome === "completed") return "completed";
  return opts.outcome || "";
};

export const cancelLabel = (opts: {
  outcome?: string | null;
  markedBy?: string | null;
}) => {
  const by = (opts.markedBy || "").toLowerCase();
  if (by === "patient" || opts.outcome === "patient_no_show") {
    return "Cancelled by patient";
  }
  if (by === "doctor" || opts.outcome === "doctor_unavailable") {
    return "Cancelled by doctor";
  }
  if (isMissedVisit(opts.outcome)) return "Cancelled";
  return "";
};

/** Primary status chip: Cancelled by … | Consulted | Upcoming | Past */
export const visitStatus = (opts: {
  outcome?: string | null;
  doctorNote?: string | null;
  doctorMediaUrl?: string | null;
  markedBy?: string | null;
  isUpcoming?: boolean;
}): { kind: "cancelled" | "consulted" | "upcoming" | "past"; label: string } => {
  const effective = displayOutcome(opts);
  if (isMissedVisit(effective)) {
    return {
      kind: "cancelled",
      label: cancelLabel({ outcome: effective, markedBy: opts.markedBy }),
    };
  }
  if (effective === "completed") {
    return { kind: "consulted", label: "Consulted" };
  }
  if (opts.isUpcoming) {
    return { kind: "upcoming", label: "Upcoming" };
  }
  return { kind: "past", label: "Past" };
};

export const outcomeLabel = (outcome: string, markedBy?: string | null) => {
  switch (outcome) {
    case "completed":
      return "Consulted";
    case "doctor_unavailable":
    case "patient_no_show":
    case "not_consulted":
      return cancelLabel({ outcome, markedBy });
    default:
      return "";
  }
};

export const PATIENT_CANCEL_OPTION = {
  value: "patient_no_show" as const,
  label: "Cancel",
};

export const DOCTOR_CANCEL_OPTION = {
  value: "doctor_unavailable" as const,
  label: "Cancel",
};

export const notifyUser = (title: string, body: string) => {
  if (typeof window !== "undefined") {
    window.alert(`${title}\n\n${body}`);
    return;
  }
};
