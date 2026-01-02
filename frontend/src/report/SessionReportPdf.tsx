/**
 * Session Report PDF Template
 *
 * A light-themed, branded PDF document for exporting session interaction history.
 * Uses @react-pdf/renderer for programmatic PDF generation.
 */

import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Image,
  StyleSheet,
  Link,
} from "@react-pdf/renderer";
import type { SessionSnapshotV1, FilePreview } from "../types/sessionExport";
import { formatDuration, formatFileSize } from "../utils/sessionExport";

// -----------------------------------------------------------------------------
// Using built-in PDF fonts for reliability (no network loading required)
// Available: Courier, Helvetica, Times-Roman (and bold/italic variants)
// -----------------------------------------------------------------------------

// -----------------------------------------------------------------------------
// Color Palette
// -----------------------------------------------------------------------------

const colors = {
  // Primary brand colors
  primary: "#8B5CF6", // Purple-500 (matching Welcome page)
  primaryLight: "#DDD6FE", // Purple-200
  primaryDark: "#7C3AED", // Purple-600
  emerald: "#10B981", // Emerald-500
  blue: "#3B82F6", // Blue-500

  // Dark theme colors (for cover page)
  dark: "#0a0f1a",
  darkCard: "#1e293b",
  darkBorder: "rgba(255,255,255,0.1)",

  // Light theme colors (for content pages)
  white: "#FFFFFF",
  gray50: "#F9FAFB",
  gray100: "#F3F4F6",
  gray200: "#E5E7EB",
  gray300: "#D1D5DB",
  gray400: "#9CA3AF",
  gray500: "#6B7280",
  gray600: "#4B5563",
  gray700: "#374151",
  gray800: "#1F2937",
  gray900: "#111827",

  // Semantic colors
  user: "#3B82F6", // Blue-500
  userBg: "#EFF6FF", // Blue-50
  assistant: "#8B5CF6", // Purple-500
  assistantBg: "#F5F3FF", // Purple-50
  system: "#6B7280", // Gray-500
  systemBg: "#F9FAFB", // Gray-50
  thinking: "#8B5CF6", // Purple-500
  thinkingBg: "#F5F3FF", // Purple-50
  warning: "#F59E0B", // Amber-500
  warningBg: "#FFFBEB", // Amber-50
  error: "#EF4444", // Red-500
  errorBg: "#FEF2F2", // Red-50
};

// -----------------------------------------------------------------------------
// Styles
// -----------------------------------------------------------------------------

const styles = StyleSheet.create({
  // Page styles
  page: {
    fontFamily: "Helvetica",
    fontSize: 10,
    color: colors.gray800,
    backgroundColor: colors.white,
    paddingTop: 60,
    paddingBottom: 60,
    paddingHorizontal: 50,
  },
  coverPage: {
    fontFamily: "Helvetica",
    fontSize: 10,
    color: colors.white,
    backgroundColor: colors.dark,
    padding: 0,
  },

  // Cover page styles (dark themed)
  coverContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 50,
  },
  coverAccentBar: {
    width: "100%",
    height: 4,
    position: "absolute",
    top: 0,
    left: 0,
  },
  coverBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.03)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
    marginBottom: 24,
  },
  coverBadgeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.emerald,
    marginRight: 8,
  },
  coverBadgeText: {
    fontSize: 9,
    color: colors.gray400,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  coverLogo: {
    width: 80,
    height: 80,
    marginBottom: 30,
  },
  coverTitle: {
    fontSize: 36,
    fontWeight: 300,
    color: colors.white,
    marginBottom: 8,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  coverTitleAccent: {
    fontSize: 36,
    fontWeight: 500,
    textAlign: "center",
    marginBottom: 16,
  },
  coverSubtitle: {
    fontSize: 14,
    color: colors.gray400,
    marginBottom: 40,
    textAlign: "center",
    maxWidth: 400,
    lineHeight: 1.5,
  },
  coverMeta: {
    marginTop: 20,
    alignItems: "center",
    padding: 20,
    backgroundColor: "rgba(255,255,255,0.02)",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.05)",
  },
  coverMetaItem: {
    fontSize: 10,
    color: colors.gray400,
    marginBottom: 6,
  },
  coverMetaLabel: {
    fontSize: 9,
    color: colors.gray500,
    letterSpacing: 0.5,
  },
  coverMetaValue: {
    fontSize: 10,
    color: colors.gray300,
  },
  coverResearchBox: {
    position: "absolute",
    bottom: 100,
    left: 50,
    right: 50,
    padding: 16,
    backgroundColor: "rgba(139, 92, 246, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(139, 92, 246, 0.2)",
    borderRadius: 8,
  },
  coverResearchTitle: {
    fontSize: 9,
    color: colors.primary,
    letterSpacing: 1,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  coverResearchText: {
    fontSize: 8,
    color: colors.gray400,
    lineHeight: 1.6,
    textAlign: "center",
  },
  coverFooter: {
    position: "absolute",
    bottom: 30,
    left: 50,
    right: 50,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.05)",
  },
  coverFooterLeft: {
    flexDirection: "column",
  },
  coverFooterRight: {
    flexDirection: "row",
    alignItems: "center",
  },
  coverInstitution: {
    fontSize: 8,
    color: colors.gray500,
  },
  coverCopyright: {
    fontSize: 7,
    color: colors.gray600,
    marginTop: 2,
  },
  coverStatusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.emerald,
    marginRight: 6,
  },
  coverStatusText: {
    fontSize: 8,
    color: colors.gray500,
  },

  // Header & Footer
  header: {
    position: "absolute",
    top: 20,
    left: 50,
    right: 50,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
    paddingBottom: 10,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.primary,
    marginRight: 6,
  },
  headerTitle: {
    fontSize: 8,
    color: colors.gray500,
    letterSpacing: 0.5,
  },
  headerRight: {
    fontSize: 7,
    color: colors.gray400,
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 50,
    right: 50,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.gray200,
    paddingTop: 10,
  },
  footerLeft: {
    maxWidth: "75%",
  },
  footerInstitution: {
    fontSize: 7,
    color: colors.gray500,
    marginBottom: 2,
  },
  footerDisclaimer: {
    fontSize: 6,
    color: colors.gray400,
    lineHeight: 1.4,
  },
  pageNumber: {
    fontSize: 8,
    color: colors.gray500,
  },

  // Section styles
  section: {
    marginBottom: 25,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 700,
    color: colors.gray900,
    marginBottom: 15,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: colors.primary,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: 600,
    color: colors.gray700,
    marginBottom: 10,
    marginTop: 15,
  },

  // Summary stats
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginBottom: 20,
  },
  statCard: {
    width: "48%",
    marginRight: "2%",
    marginBottom: 10,
    padding: 12,
    backgroundColor: colors.gray50,
    borderRadius: 4,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  statLabel: {
    fontSize: 9,
    color: colors.gray500,
    marginBottom: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 18,
    fontWeight: 700,
    color: colors.gray900,
  },
  statUnit: {
    fontSize: 10,
    fontWeight: 400,
    color: colors.gray500,
  },

  // Message styles
  messageContainer: {
    marginBottom: 12,
    padding: 10,
    borderRadius: 4,
  },
  messageUser: {
    backgroundColor: colors.userBg,
    borderLeftWidth: 3,
    borderLeftColor: colors.user,
  },
  messageAssistant: {
    backgroundColor: colors.assistantBg,
    borderLeftWidth: 3,
    borderLeftColor: colors.assistant,
  },
  messageSystem: {
    backgroundColor: colors.systemBg,
    borderLeftWidth: 3,
    borderLeftColor: colors.system,
  },
  messageHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  messageSender: {
    fontSize: 9,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  messageTimestamp: {
    fontSize: 8,
    color: colors.gray400,
  },
  messageContent: {
    fontSize: 10,
    lineHeight: 1.5,
    color: colors.gray700,
  },

  // Thinking styles
  thinkingContainer: {
    marginBottom: 12,
    padding: 10,
    backgroundColor: colors.thinkingBg,
    borderRadius: 4,
    borderLeftWidth: 3,
    borderLeftColor: colors.thinking,
  },
  thinkingHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  thinkingLabel: {
    fontSize: 9,
    fontWeight: 600,
    color: colors.thinking,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  thinkingContent: {
    fontSize: 9,
    lineHeight: 1.5,
    color: colors.gray600,
    fontFamily: "Courier",
  },

  // Log styles
  logContainer: {
    marginBottom: 8,
    padding: 8,
    backgroundColor: colors.gray50,
    borderRadius: 4,
  },
  logHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  logAgent: {
    fontSize: 9,
    fontWeight: 600,
    color: colors.gray700,
  },
  logAction: {
    fontSize: 8,
    color: colors.gray500,
    backgroundColor: colors.gray200,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 2,
  },
  logSummary: {
    fontSize: 9,
    color: colors.gray600,
    lineHeight: 1.4,
  },

  // File preview styles
  fileGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  fileCard: {
    width: "48%",
    marginRight: "2%",
    marginBottom: 12,
    padding: 10,
    backgroundColor: colors.gray50,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  fileHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  fileName: {
    fontSize: 10,
    fontWeight: 600,
    color: colors.gray800,
    maxWidth: "80%",
  },
  fileMeta: {
    fontSize: 8,
    color: colors.gray500,
  },
  filePreviewImage: {
    width: "100%",
    maxHeight: 150,
    objectFit: "contain",
    marginTop: 8,
    borderRadius: 2,
  },
  filePreviewText: {
    marginTop: 8,
    padding: 8,
    backgroundColor: colors.white,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  filePreviewTextContent: {
    fontSize: 7,
    fontFamily: "Courier",
    color: colors.gray600,
    lineHeight: 1.3,
  },

  // Graph section
  graphContainer: {
    marginBottom: 15,
  },
  graphImage: {
    width: "100%",
    maxHeight: 400,
    objectFit: "contain",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.gray200,
  },
  graphStats: {
    flexDirection: "row",
    marginTop: 10,
  },
  graphStatItem: {
    marginRight: 20,
    flexDirection: "row",
    alignItems: "center",
  },
  graphStatLabel: {
    fontSize: 9,
    color: colors.gray500,
    marginRight: 4,
  },
  graphStatValue: {
    fontSize: 10,
    fontWeight: 600,
    color: colors.gray700,
  },

  // Table styles
  table: {
    marginBottom: 15,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: colors.gray100,
    borderBottomWidth: 1,
    borderBottomColor: colors.gray300,
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  tableHeaderCell: {
    fontSize: 9,
    fontWeight: 600,
    color: colors.gray700,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.gray200,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  tableCell: {
    fontSize: 9,
    color: colors.gray600,
  },

  // Misc
  divider: {
    height: 1,
    backgroundColor: colors.gray200,
    marginVertical: 15,
  },
  emptyState: {
    padding: 20,
    backgroundColor: colors.gray50,
    borderRadius: 4,
    alignItems: "center",
  },
  emptyStateText: {
    fontSize: 10,
    color: colors.gray500,
    fontStyle: "italic",
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 2,
    marginRight: 6,
  },
  badgeText: {
    fontSize: 8,
    fontWeight: 500,
  },
});

// -----------------------------------------------------------------------------
// Component Props
// -----------------------------------------------------------------------------

interface SessionReportPdfProps {
  snapshot: SessionSnapshotV1;
}

// -----------------------------------------------------------------------------
// Helper Components
// -----------------------------------------------------------------------------

const PageHeader: React.FC<{ title: string }> = ({ title }) => (
  <View style={styles.header} fixed>
    <View style={styles.headerLeft}>
      <View style={styles.headerDot} />
      <Text style={styles.headerTitle}>{title}</Text>
    </View>
    <Text style={styles.headerRight}>Aalto University · IDBM Research</Text>
  </View>
);

const PageFooter: React.FC = () => (
  <View style={styles.footer} fixed>
    <View style={styles.footerLeft}>
      <Text style={styles.footerInstitution}>
        Aalto University School of Business · International Design Business Management
      </Text>
      <Text style={styles.footerDisclaimer}>
        Research output - Not for commercial use. Results should be independently verified.
      </Text>
    </View>
    <Text
      style={styles.pageNumber}
      render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
    />
  </View>
);

const StatCard: React.FC<{ label: string; value: string | number; unit?: string }> = ({
  label,
  value,
  unit,
}) => (
  <View style={styles.statCard}>
    <Text style={styles.statLabel}>{label}</Text>
    <Text style={styles.statValue}>
      {value}
      {unit && <Text style={styles.statUnit}> {unit}</Text>}
    </Text>
  </View>
);

const MessageBubble: React.FC<{
  sender: string;
  content: string;
  timestamp: number;
}> = ({ sender, content, timestamp }) => {
  const containerStyle = [
    styles.messageContainer,
    sender === "user"
      ? styles.messageUser
      : sender === "assistant"
      ? styles.messageAssistant
      : styles.messageSystem,
  ];

  const senderColor =
    sender === "user" ? colors.user : sender === "assistant" ? colors.assistant : colors.system;

  return (
    <View style={containerStyle} wrap={false}>
      <View style={styles.messageHeader}>
        <Text style={[styles.messageSender, { color: senderColor }]}>{sender}</Text>
        <Text style={styles.messageTimestamp}>
          {new Date(timestamp).toLocaleTimeString()}
        </Text>
      </View>
      <Text style={styles.messageContent}>{truncateText(content, 2000)}</Text>
    </View>
  );
};

const ThinkingBlock: React.FC<{
  content: string;
  timestamp: number;
}> = ({ content, timestamp }) => (
  <View style={styles.thinkingContainer} wrap={false}>
    <View style={styles.thinkingHeader}>
      <Text style={styles.thinkingLabel}>AI Reasoning</Text>
      <Text style={[styles.messageTimestamp, { marginLeft: 10 }]}>
        {new Date(timestamp).toLocaleTimeString()}
      </Text>
    </View>
    <Text style={styles.thinkingContent}>{truncateText(content, 3000)}</Text>
  </View>
);

const LogEntry: React.FC<{
  agent: string;
  action: string;
  summary: string;
  timestamp: number;
}> = ({ agent, action, summary, timestamp }) => (
  <View style={styles.logContainer} wrap={false}>
    <View style={styles.logHeader}>
      <Text style={styles.logAgent}>{agent}</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text style={styles.logAction}>{action}</Text>
        <Text style={{ fontSize: 7, color: colors.gray400 }}>
          {new Date(timestamp).toLocaleTimeString()}
        </Text>
      </View>
    </View>
    <Text style={styles.logSummary}>{truncateText(summary, 500)}</Text>
  </View>
);

const FilePreviewCard: React.FC<{ preview: FilePreview }> = ({ preview }) => (
  <View style={styles.fileCard} wrap={false}>
    <View style={styles.fileHeader}>
      <Text style={styles.fileName}>{truncateText(preview.filename, 30)}</Text>
      <Text style={styles.fileMeta}>{formatFileSize(preview.sizeBytes)}</Text>
    </View>
    <Text style={styles.fileMeta}>{preview.mimeType}</Text>

    {preview.previewType === "image" && preview.imageDataUrl && (
      <Image style={styles.filePreviewImage} src={preview.imageDataUrl} />
    )}

    {(preview.previewType === "text" || preview.previewType === "csv") &&
      preview.textExcerpt && (
        <View style={styles.filePreviewText}>
          <Text style={styles.filePreviewTextContent}>
            {truncateText(preview.textExcerpt, 500)}
            {preview.totalLines && preview.excerptLines && preview.totalLines > preview.excerptLines && (
              `\n\n... (${preview.totalLines - preview.excerptLines} more lines)`
            )}
          </Text>
        </View>
      )}
  </View>
);

// -----------------------------------------------------------------------------
// Utility Functions
// -----------------------------------------------------------------------------

function truncateText(text: string, maxLength: number): string {
  if (!text) return "";
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength) + "...";
}

function getStageName(stage: number): string {
  const names: Record<number, string> = {
    1: "Stage 1: Basic Analysis",
    2: "Stage 2: Single Agent + Tools",
    3: "Stage 3: Multi-Agent Collaboration",
    4: "Stage 4: Advanced Pipeline",
    5: "Stage 5: Full Autonomy",
  };
  return names[stage] || `Stage ${stage}`;
}

// -----------------------------------------------------------------------------
// Main Document Component
// -----------------------------------------------------------------------------

export const SessionReportPdf: React.FC<SessionReportPdfProps> = ({ snapshot }) => {
  const { meta, storeState, backendArtifacts, graphSnapshot, renderables, branding } = snapshot;
  const { telemetry, messages, thinkingHistory, logs } = storeState;

  // Calculate stats
  const totalDuration = telemetry.stageRuns.reduce(
    (sum, run) => sum + (run.durationMs || 0),
    0
  );
  const completedStages = telemetry.stageRuns.filter((r) => r.completedAt).length;
  const userMessages = messages.filter((m) => m.sender === "user").length;
  const assistantMessages = messages.filter((m) => m.sender === "assistant").length;

  return (
    <Document
      title={meta.title || "Session Report"}
      author={branding.projectName}
      subject="AI Analysis Session Report"
      creator={branding.projectName}
    >
      {/* Cover Page - Dark Themed */}
      <Page size="A4" style={styles.coverPage}>
        {/* Gradient accent bar at top */}
        <View style={[styles.coverAccentBar, { backgroundColor: colors.primary }]} />
        
        <View style={styles.coverContainer}>
          {/* Research badge */}
          <View style={styles.coverBadge}>
            <View style={styles.coverBadgeDot} />
            <Text style={styles.coverBadgeText}>Research Platform</Text>
          </View>

          {/* Main title */}
          <Text style={styles.coverTitle}>AI Workforce of the</Text>
          <Text style={[styles.coverTitleAccent, { color: colors.primary }]}>Future</Text>
          
          <Text style={styles.coverSubtitle}>
            {meta.title || "Analysis Session Report"}
          </Text>

          {/* Session metadata */}
          <View style={styles.coverMeta}>
            <View style={{ flexDirection: "row", marginBottom: 8 }}>
              <Text style={styles.coverMetaLabel}>SESSION  </Text>
              <Text style={styles.coverMetaValue}>{meta.sessionId.slice(0, 8)}...</Text>
            </View>
            <View style={{ flexDirection: "row", marginBottom: 8 }}>
              <Text style={styles.coverMetaLabel}>STAGE  </Text>
              <Text style={styles.coverMetaValue}>{getStageName(storeState.stage)}</Text>
            </View>
            {storeState.activeDatasetName && (
              <View style={{ flexDirection: "row" }}>
                <Text style={styles.coverMetaLabel}>DATASET  </Text>
                <Text style={styles.coverMetaValue}>{storeState.activeDatasetName}</Text>
              </View>
            )}
          </View>
        </View>

        {/* Research notice box */}
        <View style={styles.coverResearchBox}>
          <Text style={styles.coverResearchTitle}>Academic Research</Text>
          <Text style={styles.coverResearchText}>
            This report is generated as part of Master's thesis research at Aalto University 
            exploring GraphRAG-enhanced multi-agent AI systems for qualitative organizational analysis. 
            Results are for research purposes only.
          </Text>
        </View>

        {/* Footer */}
        <View style={styles.coverFooter}>
          <View style={styles.coverFooterLeft}>
            <Text style={styles.coverInstitution}>Aalto University School of Business · IDBM Programme</Text>
            <Text style={styles.coverCopyright}>{branding.copyrightText}</Text>
          </View>
          <View style={styles.coverFooterRight}>
            <View style={styles.coverStatusDot} />
            <Text style={styles.coverStatusText}>Research in Progress</Text>
          </View>
        </View>
      </Page>

      {/* Summary Page */}
      <Page size="A4" style={styles.page}>
        <PageHeader title={meta.title || "Session Report"} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Session Summary</Text>

          <View style={styles.statsGrid}>
            <StatCard label="Total Duration" value={formatDuration(totalDuration)} />
            <StatCard label="Stage Runs" value={completedStages} />
            <StatCard label="User Messages" value={userMessages} />
            <StatCard label="Assistant Responses" value={assistantMessages} />
            <StatCard label="Tool Calls" value={telemetry.totalToolCalls} />
            <StatCard label="API Calls" value={telemetry.totalApiCalls} />
            <StatCard label="Thinking Sessions" value={thinkingHistory.length} />
            <StatCard label="Files Generated" value={backendArtifacts.generatedFiles.length} />
          </View>

          {backendArtifacts.dataset.fullText && (
            <>
              <Text style={styles.sectionSubtitle}>Dataset Information</Text>
              <View style={styles.statsGrid}>
                <StatCard
                  label="Dataset Size"
                  value={formatFileSize(backendArtifacts.dataset.sizeBytes)}
                />
                {backendArtifacts.dataset.rowCount && (
                  <StatCard label="Rows" value={backendArtifacts.dataset.rowCount} />
                )}
                {backendArtifacts.dataset.columnCount && (
                  <StatCard label="Columns" value={backendArtifacts.dataset.columnCount} />
                )}
              </View>
              {backendArtifacts.dataset.columns && (
                <Text style={{ fontSize: 9, color: colors.gray600, marginTop: 5 }}>
                  Columns: {backendArtifacts.dataset.columns.slice(0, 10).join(", ")}
                  {backendArtifacts.dataset.columns.length > 10 && "..."}
                </Text>
              )}
            </>
          )}

          {telemetry.stageRuns.length > 0 && (
            <>
              <Text style={styles.sectionSubtitle}>Stage Run History</Text>
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.tableHeaderCell, { width: "15%" }]}>Stage</Text>
                  <Text style={[styles.tableHeaderCell, { width: "35%" }]}>Started</Text>
                  <Text style={[styles.tableHeaderCell, { width: "35%" }]}>Completed</Text>
                  <Text style={[styles.tableHeaderCell, { width: "15%" }]}>Duration</Text>
                </View>
                {telemetry.stageRuns.map((run, idx) => (
                  <View key={idx} style={styles.tableRow}>
                    <Text style={[styles.tableCell, { width: "15%" }]}>{run.stage}</Text>
                    <Text style={[styles.tableCell, { width: "35%" }]}>
                      {new Date(run.startedAt).toLocaleString()}
                    </Text>
                    <Text style={[styles.tableCell, { width: "35%" }]}>
                      {run.completedAt ? new Date(run.completedAt).toLocaleString() : "-"}
                    </Text>
                    <Text style={[styles.tableCell, { width: "15%" }]}>
                      {run.durationMs ? formatDuration(run.durationMs) : "-"}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>

        <PageFooter />
      </Page>

      {/* Chat Timeline */}
      {messages.length > 0 && (
        <Page size="A4" style={styles.page}>
          <PageHeader title={meta.title || "Session Report"} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Chat Timeline</Text>
            {messages.map((msg, idx) => (
              <MessageBubble
                key={msg.id || idx}
                sender={msg.sender}
                content={msg.content}
                timestamp={msg.timestamp}
              />
            ))}
          </View>

          <PageFooter />
        </Page>
      )}

      {/* Thinking History */}
      {thinkingHistory.length > 0 && (
        <Page size="A4" style={styles.page}>
          <PageHeader title={meta.title || "Session Report"} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>AI Reasoning History</Text>
            <Text
              style={{
                fontSize: 9,
                color: colors.gray500,
                marginBottom: 15,
                fontStyle: "italic",
              }}
            >
              This section contains the AI model's internal reasoning and thinking process
              during the analysis session.
            </Text>
            {thinkingHistory.map((item, idx) => (
              <ThinkingBlock
                key={item.id || idx}
                content={item.content}
                timestamp={item.timestamp}
              />
            ))}
          </View>

          <PageFooter />
        </Page>
      )}

      {/* Agent Activity Logs */}
      {logs.length > 0 && (
        <Page size="A4" style={styles.page}>
          <PageHeader title={meta.title || "Session Report"} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Agent Activity Logs</Text>
            {logs.slice(0, 100).map((log, idx) => (
              <LogEntry
                key={log.id || idx}
                agent={log.agent}
                action={log.action}
                summary={log.summary}
                timestamp={log.timestamp}
              />
            ))}
            {logs.length > 100 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>
                  ... and {logs.length - 100} more log entries (truncated for PDF)
                </Text>
              </View>
            )}
          </View>

          <PageFooter />
        </Page>
      )}

      {/* Generated Files */}
      {renderables.filePreviews.length > 0 && (
        <Page size="A4" style={styles.page}>
          <PageHeader title={meta.title || "Session Report"} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Generated Files</Text>
            <Text
              style={{
                fontSize: 9,
                color: colors.gray500,
                marginBottom: 15,
              }}
            >
              {renderables.filePreviews.length} file(s) generated during this session
            </Text>
            <View style={styles.fileGrid}>
              {renderables.filePreviews.map((preview, idx) => (
                <FilePreviewCard key={preview.localId || idx} preview={preview} />
              ))}
            </View>
          </View>

          <PageFooter />
        </Page>
      )}

      {/* Knowledge Graph */}
      {(renderables.graphImageDataUrl || graphSnapshot.nodeCount > 0) && (
        <Page size="A4" style={styles.page}>
          <PageHeader title={meta.title || "Session Report"} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Knowledge Graph</Text>

            {graphSnapshot.error ? (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>
                  Graph unavailable: {graphSnapshot.error}
                </Text>
              </View>
            ) : (
              <View style={styles.graphContainer}>
                {renderables.graphImageDataUrl && (
                  <Image style={styles.graphImage} src={renderables.graphImageDataUrl} />
                )}

                <View style={styles.graphStats}>
                  <View style={styles.graphStatItem}>
                    <Text style={styles.graphStatLabel}>Nodes:</Text>
                    <Text style={styles.graphStatValue}>{graphSnapshot.nodeCount}</Text>
                  </View>
                  <View style={styles.graphStatItem}>
                    <Text style={styles.graphStatLabel}>Relationships:</Text>
                    <Text style={styles.graphStatValue}>
                      {graphSnapshot.relationshipCount}
                    </Text>
                  </View>
                  {graphSnapshot.isPartial && (
                    <View style={styles.graphStatItem}>
                      <Text style={[styles.graphStatLabel, { color: colors.warning }]}>
                        (Partial snapshot)
                      </Text>
                    </View>
                  )}
                </View>

                {/* Node listing if no image */}
                {!renderables.graphImageDataUrl && graphSnapshot.nodes.length > 0 && (
                  <>
                    <Text style={styles.sectionSubtitle}>Nodes</Text>
                    <View style={styles.table}>
                      <View style={styles.tableHeader}>
                        <Text style={[styles.tableHeaderCell, { width: "40%" }]}>
                          Caption
                        </Text>
                        <Text style={[styles.tableHeaderCell, { width: "30%" }]}>
                          Labels
                        </Text>
                        <Text style={[styles.tableHeaderCell, { width: "30%" }]}>ID</Text>
                      </View>
                      {graphSnapshot.nodes.slice(0, 20).map((node, idx) => (
                        <View key={node.id || idx} style={styles.tableRow}>
                          <Text style={[styles.tableCell, { width: "40%" }]}>
                            {truncateText(node.caption, 30)}
                          </Text>
                          <Text style={[styles.tableCell, { width: "30%" }]}>
                            {node.labels.join(", ")}
                          </Text>
                          <Text style={[styles.tableCell, { width: "30%" }]}>
                            {truncateText(node.id, 20)}
                          </Text>
                        </View>
                      ))}
                    </View>
                    {graphSnapshot.nodes.length > 20 && (
                      <Text
                        style={{
                          fontSize: 8,
                          color: colors.gray400,
                          marginTop: 5,
                          textAlign: "center",
                        }}
                      >
                        ... and {graphSnapshot.nodes.length - 20} more nodes
                      </Text>
                    )}
                  </>
                )}
              </View>
            )}
          </View>

          <PageFooter />
        </Page>
      )}

      {/* Appendix - Research Notice & Disclaimer */}
      <Page size="A4" style={styles.page}>
        <PageHeader title={meta.title || "Session Report"} />

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Research Notice & Disclaimer</Text>

          {/* Academic Research Notice */}
          <View style={{ marginBottom: 20, padding: 16, backgroundColor: colors.primaryLight, borderRadius: 4 }}>
            <Text style={{ fontSize: 10, fontWeight: 600, color: colors.primaryDark, marginBottom: 8 }}>
              Academic Research Project
            </Text>
            <Text style={{ fontSize: 9, lineHeight: 1.6, color: colors.gray700 }}>
              This platform is developed as part of a Master's thesis at Aalto University School of Business, 
              exploring the integration of GraphRAG and multi-agent AI systems for qualitative organizational 
              research. The research investigates comparative capabilities across different AI autonomy levels.
            </Text>
          </View>

          {/* Thesis Information */}
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.sectionSubtitle}>Thesis Information</Text>
            <View style={{ paddingLeft: 10 }}>
              <Text style={{ fontSize: 9, color: colors.gray600, marginBottom: 4 }}>
                <Text style={{ fontWeight: 600 }}>Title: </Text>
                Enhancing Qualitative Organizational Analysis through Integrated GraphRAG and Multi-Agent AI Systems
              </Text>
              <Text style={{ fontSize: 9, color: colors.gray600, marginBottom: 4 }}>
                <Text style={{ fontWeight: 600 }}>Author: </Text>Ali Amaan
              </Text>
              <Text style={{ fontSize: 9, color: colors.gray600, marginBottom: 4 }}>
                <Text style={{ fontWeight: 600 }}>Programme: </Text>
                International Design Business Management (IDBM)
              </Text>
              <Text style={{ fontSize: 9, color: colors.gray600, marginBottom: 4 }}>
                <Text style={{ fontWeight: 600 }}>Institution: </Text>
                Aalto University School of Business
              </Text>
            </View>
          </View>

          {/* Research Disclaimer */}
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.sectionSubtitle}>Research Disclaimer</Text>
            <Text style={{ fontSize: 9, lineHeight: 1.6, color: colors.gray600 }}>
              This platform is designed for experimental and educational purposes to explore the comparative 
              capabilities of different AI autonomy levels. Results and outputs are intended for research 
              analysis only and should not be used as the sole basis for organizational decision-making. 
              All findings should be independently verified before application. All data processing follows 
              ethical research guidelines established by Aalto University.
            </Text>
          </View>

          {/* About This Report */}
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.sectionSubtitle}>About This Report</Text>
            <Text style={{ fontSize: 9, lineHeight: 1.6, color: colors.gray600 }}>
              This document was automatically generated from an AI-powered analysis session. It contains 
              a complete record of interactions, including user queries, AI responses, reasoning traces, 
              and generated artifacts. The report is intended for research documentation and academic review.
            </Text>
          </View>

          {/* Data Privacy */}
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.sectionSubtitle}>Data Privacy & Handling</Text>
            <Text style={{ fontSize: 9, lineHeight: 1.6, color: colors.gray600 }}>
              This report may contain data from the analyzed dataset. Handle this document according to 
              your organization's data protection policies and applicable regulations (e.g., GDPR). 
              Do not share publicly if the source data contains personal or confidential information.
            </Text>
          </View>

          <View style={styles.divider} />

          {/* Footer with keywords */}
          <View style={{ alignItems: "center", marginTop: 20 }}>
            <Text style={{ fontSize: 10, fontWeight: 600, color: colors.gray700, marginBottom: 8 }}>
              {branding.projectName}
            </Text>
            <Text style={{ fontSize: 8, color: colors.gray500, textAlign: "center", marginBottom: 12 }}>
              GraphRAG · Multi-Agent Systems · Knowledge Graph · Qualitative Analysis · Agentic AI
            </Text>
            <Text style={{ fontSize: 7, color: colors.gray400, textAlign: "center" }}>
              Aalto University School of Business · Department of Management Studies
            </Text>
            <Text style={{ fontSize: 7, color: colors.gray400, marginTop: 4, textAlign: "center" }}>
              {branding.copyrightText}
            </Text>
          </View>
        </View>

        <PageFooter />
      </Page>
    </Document>
  );
};

export default SessionReportPdf;

