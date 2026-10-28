import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  Linking,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { notify } from "../../utils/notify";
import { colors, radii } from "../../styles/colors";
import type { Prescription } from "../../services/api";
import {
  mediaAbsoluteUrl,
  updateBooking,
  type VisitOutcome,
} from "../../services/bookingApi";
import {
  isMissedVisit,
  isVisitLocked,
  displayOutcome,
  visitStatus,
  PATIENT_CANCEL_OPTION,
} from "../../utils/visitOutcome";
import { useSession } from "../../context/SessionContext";

export type AppointmentTimelineItem = {
  id: string;
  bookingId: number;
  date: string;
  dateLabel: string;
  slot: string;
  mode: string;
  status: string;
  doctorName: string;
  symptoms: string;
  isUpcoming: boolean;
  outcome: string;
  outcomeNote: string;
  outcomeMarkedBy: string;
  doctorNote: string;
  doctorMediaUrl: string;
  doctorMediaName: string;
  remarks: Prescription[];
};

type Props = {
  items: AppointmentTimelineItem[];
  onUpdated: () => void;
};

const statusColors = (kind: string) => {
  switch (kind) {
    case "consulted":
      return { bg: colors.successSoft, text: colors.successDark };
    case "cancelled":
      return { bg: colors.dangerSoft, text: colors.dangerDark };
    case "upcoming":
      return { bg: colors.successSoft, text: colors.successDark };
    default:
      return { bg: colors.primarySoft, text: colors.primary };
  }
};

const openUrl = async (url: string) => {
  try {
    const ok = await Linking.canOpenURL(url);
    if (ok) await Linking.openURL(url);
    else notify("Error", "Cannot open this file on your device.");
  } catch (e: any) {
    notify("Error", e?.message || "Could not open file");
  }
};

export default function AppointmentsTimeline({ items, onUpdated }: Props) {
  const { session } = useSession();
  const [savingId, setSavingId] = useState<number | null>(null);

  const markOutcome = async (bookingId: number, outcome: VisitOutcome) => {
    setSavingId(bookingId);
    try {
      await updateBooking(bookingId, {
        outcome,
        marked_by: "patient",
        ...(session?.role === "patient" && session.phone ? { patient_phone: session.phone } : {}),
      }, { accessToken: session?.role === "patient" ? session.accessToken : undefined });
      onUpdated();
    } catch (e: any) {
      notify("Could not update", e?.message ?? "Try again");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.line} />

      {items.map((item, index) => {
        const status = visitStatus({
          outcome: item.outcome,
          doctorNote: item.doctorNote,
          doctorMediaUrl: item.doctorMediaUrl,
          markedBy: item.outcomeMarkedBy,
          isUpcoming: item.isUpcoming,
        });
        const effective = displayOutcome({
          outcome: item.outcome,
          doctorNote: item.doctorNote,
          doctorMediaUrl: item.doctorMediaUrl,
          isUpcoming: item.isUpcoming,
        });
        const mediaUrl = mediaAbsoluteUrl(item.doctorMediaUrl);
        const locked = isVisitLocked({
          outcome: item.outcome,
          doctorNote: item.doctorNote,
          doctorMediaUrl: item.doctorMediaUrl,
        });
        const missed = isMissedVisit(effective);
        const consulted = effective === "completed";
        const chip = statusColors(status.kind);

        return (
          <View key={item.id} style={styles.row}>
            <View
              style={[
                styles.dot,
                status.kind === "upcoming" ? styles.dotUpcoming : styles.dotPast,
              ]}
            />

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.date}>{item.dateLabel}</Text>
                  <Text style={styles.slot}>
                    {item.slot} · {item.mode}
                  </Text>
                </View>
                <View style={[styles.tag, { backgroundColor: chip.bg }]}>
                  <Text style={[styles.tagText, { color: chip.text }]}>
                    {status.label}
                  </Text>
                </View>
              </View>

              <Text style={styles.doctor}>{item.doctorName || "Doctor"}</Text>
              {!!item.symptoms && (
                <Text style={styles.symptoms}>{item.symptoms}</Text>
              )}

              {!locked && (
                <View style={styles.markSection}>
                  <TouchableOpacity
                    style={styles.cancelBtn}
                    disabled={savingId === item.bookingId}
                    onPress={() =>
                      markOutcome(item.bookingId, PATIENT_CANCEL_OPTION.value)
                    }
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  {savingId === item.bookingId && (
                    <ActivityIndicator
                      size="small"
                      color={colors.primary}
                      style={{ marginTop: 8 }}
                    />
                  )}
                </View>
              )}

              {missed && (
                <View style={styles.noReportsBox}>
                  <Ionicons name="document-outline" size={14} color={colors.gray} />
                  <Text style={styles.lockedText}>No reports found.</Text>
                </View>
              )}

              {consulted && (
                <>
                  {(!!item.doctorNote || !!item.doctorMediaUrl) && (
                    <View style={styles.doctorBlock}>
                      <View style={styles.remarksHeader}>
                        <Ionicons name="medkit-outline" size={14} color={colors.primary} />
                        <Text style={styles.remarksTitle}>Doctor update</Text>
                      </View>
                      {!!item.doctorNote && (
                        <Text style={styles.doctorNote}>{item.doctorNote}</Text>
                      )}
                      {!!item.doctorMediaUrl && (
                        <TouchableOpacity
                          style={styles.docChip}
                          onPress={() => openUrl(mediaUrl)}
                        >
                          <Ionicons name="attach-outline" size={14} color={colors.primary} />
                          <Text style={styles.docName} numberOfLines={1}>
                            {item.doctorMediaName || "Attachment"}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  <View style={styles.remarksSection}>
                    <View style={styles.remarksHeader}>
                      <Ionicons
                        name="document-text-outline"
                        size={14}
                        color={colors.primary}
                      />
                      <Text style={styles.remarksTitle}>
                        {item.remarks.length > 0
                          ? `Prescriptions & reports (${item.remarks.length})`
                          : "Prescriptions & reports"}
                      </Text>
                    </View>
                    {item.remarks.length === 0 ? (
                      <Text style={styles.emptyReports}>
                        No prescription files attached yet.
                      </Text>
                    ) : (
                      <View>
                        {item.remarks.map((rx) => {
                          const isRx = rx.title === "Prescription";
                          return (
                            <View key={rx.id} style={styles.remarkCard}>
                              <View style={styles.remarkTop}>
                                <Text style={styles.remarkDate}>{rx.date}</Text>
                                <View
                                  style={[
                                    styles.rxTag,
                                    isRx
                                      ? styles.rxTagPrescription
                                      : styles.rxTagReport,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.rxTagText,
                                      isRx
                                        ? styles.rxTagTextPrescription
                                        : styles.rxTagTextReport,
                                    ]}
                                  >
                                    {rx.title}
                                  </Text>
                                </View>
                              </View>
                              <Text style={styles.remarkDetail}>{rx.detail}</Text>
                              {(rx.documents?.length ?? 0) > 0 && (
                                <View style={styles.docList}>
                                  {rx.documents.map((doc) => (
                                    <TouchableOpacity
                                      key={doc.id}
                                      style={styles.docChip}
                                      onPress={() => openUrl(doc.file_url)}
                                      activeOpacity={0.7}
                                    >
                                      <Ionicons
                                        name="document-text-outline"
                                        size={13}
                                        color={colors.dangerDark}
                                      />
                                      <Text style={styles.docName} numberOfLines={1}>
                                        {doc.file_name}
                                      </Text>
                                    </TouchableOpacity>
                                  ))}
                                </View>
                              )}
                            </View>
                          );
                        })}
                      </View>
                    )}
                  </View>
                </>
              )}
            </View>

            {index === items.length - 1 && <View style={styles.lineEndSpacer} />}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 16, paddingLeft: 8 },
  line: {
    position: "absolute",
    left: 17,
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.border,
  },
  row: { flexDirection: "row", alignItems: "flex-start", marginBottom: 16 },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 3,
    backgroundColor: colors.white,
    marginTop: 18,
    zIndex: 1,
  },
  dotUpcoming: { borderColor: colors.success },
  dotPast: { borderColor: colors.primary },
  card: {
    flex: 1,
    marginLeft: 12,
    backgroundColor: colors.card,
    borderRadius: radii.md,
    padding: 14,
    shadowColor: colors.secondary,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 8,
  },
  date: { fontSize: 14, color: colors.text, fontWeight: "700" },
  slot: { marginTop: 2, fontSize: 13, color: colors.textMuted, fontWeight: "500" },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.pill },
  tagText: { fontSize: 12, fontWeight: "700" },
  doctor: { fontSize: 14, color: colors.text, fontWeight: "600" },
  symptoms: {
    marginTop: 6,
    fontSize: 13,
    lineHeight: 19,
    color: colors.textMuted,
  },
  markSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.lightGray,
  },
  cancelBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  cancelBtnText: { fontSize: 13, fontWeight: "700", color: colors.dangerDark },
  noReportsBox: {
    marginTop: 12,
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: colors.lightGray,
    borderRadius: 10,
    padding: 10,
  },
  emptyReports: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
  },
  lockedText: {
    flex: 1,
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
  },
  doctorBlock: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.lightGray,
  },
  doctorNote: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
    marginBottom: 8,
  },
  remarksSection: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.lightGray,
  },
  remarksHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 8,
  },
  remarksTitle: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.primary,
  },
  remarkCard: {
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  remarkTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  remarkDate: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  rxTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
  rxTagPrescription: { backgroundColor: colors.accentSoft },
  rxTagReport: { backgroundColor: colors.skySoft },
  rxTagText: { fontSize: 11, fontWeight: "700" },
  rxTagTextPrescription: { color: colors.accentDark },
  rxTagTextReport: { color: colors.sky },
  remarkDetail: { fontSize: 13, lineHeight: 18, color: colors.text },
  docList: { marginTop: 8, gap: 5 },
  docChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    marginBottom: 4,
  },
  docName: { flex: 1, fontSize: 12, color: colors.textMuted, fontWeight: "500" },
  lineEndSpacer: { height: 24 },
});
