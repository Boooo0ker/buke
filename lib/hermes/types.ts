export type HermesConnectionStatus =
  | "disabled"
  | "checking"
  | "connected"
  | "unavailable"
  | "error";

export type HermesSyncType =
  | "editor_feedback"
  | "excellent_example"
  | "style_rule";

export type HermesSyncStatus =
  | "not_synced"
  | "syncing"
  | "synced"
  | "failed";

export interface HermesStyleContextRequest {
  taskId?: string;
  articleType: string;
  topic: string;
  selectedAngle?: string;
  styleTags: string[];
  purpose: "editor_planning" | "writer_generation" | "revision_editing";
}

export interface HermesStyleContext {
  toneRules: string[];
  preferredPatterns: string[];
  avoidPatterns: string[];
  titleGuidance: string[];
  structuralGuidance: string[];
  relevantEditorialLessons: string[];
  suggestedStyleTags: string[];
  explicitFactBoundary: string;
  retrievedAt: string;
  provider: "hermes";
}

export interface HermesFeedbackPayload {
  taskId: string;
  versionId: string;
  articleTitle: string;
  articleType: string;
  topicTags: string[];
  styleTags: string[];
  editorFeedback: string[];
  adoptionReason: string;
  selectedExcerpt?: string;
  syncType: HermesSyncType;
}

export interface HermesSyncResult {
  status: "synced" | "failed";
  summary: string;
  storedLessons: string[];
  createdOrUpdatedSkill?: string;
  syncedAt: string;
}

export interface HermesConnectionResult {
  enabled: boolean;
  status: HermesConnectionStatus;
  baseUrl: string;
  model: string;
  supportsResponses: boolean;
  supportsSessionKey: boolean;
  message: string;
}
