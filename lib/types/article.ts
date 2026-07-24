export type AgentId =
  | "scout"
  | "factLedger"
  | "editor"
  | "writer"
  | "ruleGuard"
  | "draftInspector"
  | "draftInspectorReview"
  | "dataChecker"
  | "riskRewriter"
  | "traffic"
  | "judge";

export type AgentStatus =
  | "idle"
  | "running"
  | "completed"
  | "failed"
  | "rejected";

export type SourceConfidence = "high" | "medium" | "low";

export type SourceRecord = {
  id: string;
  title: string;
  publisher: string;
  publishedAt: string;
  url: string;
  confidence: SourceConfidence;
  verified: boolean;
  isCoreData: boolean;
  note: string;
};

export type QualityScore = {
  titleScore: number;
  structureScore: number;
  dataScore: number;
  readabilityScore: number;
  lengthScore: number;
  totalScore: number;
  passed: boolean;
  reasons: string[];
  revisionSuggestions: string[];
};

export type AgentRunRecord = {
  agentId: AgentId;
  status: AgentStatus;
  executionProvider: GenerationProvider;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  summary: string;
  output: string;
  errorMessage: string | null;
};

export type ArticleTaskStatus =
  | "draft"
  | "running"
  | "passed"
  | "rejected"
  | "manual_review"
  | "blocked"
  | "failed";

export type WorkflowMode =
  | "mock"
  | "writer_only"
  | "minimax_core"
  | "minimax_verified_draft";

export type VerificationStatus =
  | "unverified"
  | "material_supported"
  | "requires_external_verification";

export type MaterialFact = {
  id: string;
  claim: string;
  evidenceQuote: string;
  category:
    | "company"
    | "product"
    | "technology"
    | "market"
    | "finance"
    | "time"
    | "event"
    | "other";
  verificationStatus: VerificationStatus;
  canBeUsedInArticle: boolean;
  note: string;
};

export type MaterialSource = {
  id: string;
  sourceName: string;
  sourceType:
    | "user_material"
    | "named_media"
    | "company_announcement"
    | "unknown";
  publishedAt?: string;
  url?: string;
  explicitlyProvided: boolean;
  verificationStatus: VerificationStatus;
  note: string;
};

export type MaterialAssessment = {
  summary: string;
  keyEvent: string;
  companiesMentioned: string[];
  productsOrTechnologies: string[];
  facts: MaterialFact[];
  sources: MaterialSource[];
  missingInformation: string[];
  riskWarnings: string[];
  enoughForArticlePlanning: boolean;
};

export type EditorialBrief = {
  recommendedToWrite: boolean;
  reason: string;
  articleMode?: ArticleMode;
  confidenceLevel?: ConfidenceLevel;
  publishLabel?: string;
  selectedAngle: string;
  targetAudience: string;
  contentPositioning: string;
  coreQuestion: string;
  supportedClaims: string[];
  claimsToAvoid: string[];
  additionalResearchNeeded: string[];
  proposedTitles: string[];
  suggestedOutline: string[];
  writingTone: string;
};

export type ArticleMode =
  | "verified_news"
  | "signal_observation"
  | "industry_analysis"
  | "tech_explainer"
  | "company_profile"
  | "sales_lead_brief";

export type ConfidenceLevel = "high" | "medium" | "low";

export type FactLedgerClaimStatus =
  | "supported"
  | "partially_supported"
  | "unsupported"
  | "inference"
  | "conflicting";

export type FactLedgerClaim = {
  id: string;
  claim: string;
  sourceGrade: "A" | "B" | "C" | "D" | "unknown";
  sourceType: SourceDocumentType | "model_inference" | "unknown";
  sourceDocumentId?: string;
  evidence: string;
  status: FactLedgerClaimStatus;
  allowedWording: string;
  forbiddenWording: string;
  riskLevel: "low" | "medium" | "high";
};

export type FactLedgerReport = {
  generatedAt: string;
  summary: string;
  claims: FactLedgerClaim[];
  usableClaimIds: string[];
  unsupportedClaimIds: string[];
  informationBoundary: string[];
};

export type TechTaxonomyIssue = {
  id: string;
  term: string;
  issue: string;
  category:
    | "technology_classification"
    | "product_model"
    | "architecture_name"
    | "performance_data"
    | "vendor_term"
    | "other";
  riskLevel: "low" | "medium" | "high";
  evidence?: string;
  recommendation: string;
};

export type TechTaxonomyReport = {
  checkedAt: string;
  overallRiskLevel: "low" | "medium" | "high";
  issues: TechTaxonomyIssue[];
  manualReviewRequired: boolean;
  summary: string;
};

export type EditorialRuleLevel = "block" | "manual_review" | "rewrite";

export type ArticleRuleGuardDecision =
  | "pass"
  | "rewrite_required"
  | "manual_review"
  | "rejected";

export type ArticleRuleViolation = {
  id: string;
  ruleId: string;
  ruleType: "forbidden_claim" | "taxonomy" | "structure";
  level: EditorialRuleLevel;
  targetSection: "title" | "lead" | "body" | "conclusion" | "main_narrative" | "any";
  matchedText: string;
  startIndex: number;
  endIndex: number;
  context: string;
  reason: string;
  rewrite: string;
};

export type ArticleRuleGuardReport = {
  checkedAt: string;
  decision: ArticleRuleGuardDecision;
  violations: ArticleRuleViolation[];
  rewrittenSuggestions: string[];
  summary: string;
};

export type DraftInspectionDecision =
  | "pass"
  | "rewrite_required"
  | "manual_review"
  | "rejected";

export type DraftInspectionIssueType =
  | "taxonomy_error"
  | "unverified_product_status"
  | "unsupported_data"
  | "overclaim"
  | "source_boundary"
  | "style_quality"
  | "structure_repetition"
  | "hedging_overuse"
  | "ai_like_expression";

export type DraftInspectionIssue = {
  type: DraftInspectionIssueType;
  severity: "low" | "medium" | "high";
  span: string;
  reason: string;
  fixInstruction: string;
  shouldMoveToInfoBoundary: boolean;
};

export type DraftInspectionReport = {
  inspectedAt: string;
  inspectedVersion: "first_draft" | "revised_draft";
  overallDecision: DraftInspectionDecision;
  score: number;
  issues: DraftInspectionIssue[];
};

export type ParagraphRiskLevel =
  | "supported"
  | "partially_supported"
  | "unsupported"
  | "inference";

export type ParagraphRiskMark = {
  id: string;
  paragraphIndex: number;
  paragraphPreview: string;
  riskLevel: ParagraphRiskLevel;
  relatedClaimIds: string[];
  relatedSourceIds: string[];
  relatedClaims?: {
    claim: string;
    sourceGrade: "A" | "B" | "C" | "D" | "unknown";
    riskLevel: "low" | "medium" | "high";
  }[];
  recommendedAction?: "keep" | "downgrade" | "move_to_boundary" | "delete";
  suggestion: string;
};

export type RiskRewriteReport = {
  rewrittenAt: string;
  changed: boolean;
  riskRewrittenArticleVersion?: string;
  summary: string;
  revisedTitle?: string;
  revisedContent: string;
  factualWarnings: string[];
  paragraphRisks: ParagraphRiskMark[];
  movedToBoundary: string[];
  changes?: {
    original: string;
    revised: string;
    reason: string;
  }[];
  remainingRisks?: string[];
};

export type SourceDocumentType =
  | "company_announcement"
  | "media_report"
  | "financial_report"
  | "interview_transcript"
  | "user_material"
  | "other";

export type ExternalVerificationStatus =
  | "not_performed"
  | "manually_confirmed"
  | "externally_verified"
  | "externally_retrieved_pending_review";

export type SourceDocument = {
  id: string;
  title: string;
  sourceType: SourceDocumentType;
  publisher: string;
  publishedAt?: string;
  url?: string;
  content: string;
  externallyFetched: boolean;
  externalVerificationStatus: ExternalVerificationStatus;
  note: string;
  origin?: SourceOrigin;
  researchSessionId?: string;
  externalSourceCandidateId?: string;
  reliabilityTier?: SourceReliabilityTier;
  retrievedAt?: string;
  adoptedByUser?: boolean;
  adoptionNote?: string;
  materialTrustLevel?: MaterialTrustLevel;
};

export type MaterialTrustLevel =
  | "reference_only"
  | "raw_lead"
  | "user_verified"
  | "primary_excerpt";

export type ClaimCategory =
  | "event"
  | "company"
  | "product"
  | "technology"
  | "performance_data"
  | "time"
  | "commercialization"
  | "customer"
  | "finance"
  | "market"
  | "industry_analysis"
  | "other";

export type ClaimVerificationStatus =
  | "supported_by_source_text"
  | "supported_but_requires_external_verification"
  | "unsupported_by_source_text"
  | "not_a_factual_claim"
  | "blocked_as_overstated"
  | "blocked_by_48h_rule";

export type ClaimVerification = {
  id: string;
  claim: string;
  category: ClaimCategory;
  importance: "core" | "supporting" | "analysis";
  sourceDocumentId?: string;
  evidenceQuote?: string;
  verificationStatus: ClaimVerificationStatus;
  sourceOrigin:
    | "official_source"
    | "user_source_document"
    | "user_raw_material"
    | "web_source"
    | "model_generated"
    | "unknown";
  sourceMatched: boolean;
  matchedEvidence?: string;
  userVerified?: boolean;
  materialTrustLevel?: MaterialTrustLevel;
  sourceGrade: "A" | "B" | "C" | "D" | "unknown";
  attributionType:
    | "official_policy"
    | "company_disclosure"
    | "exchange_filing"
    | "industry_statistics"
    | "media_report"
    | "institution_estimate"
    | "public_information"
    | "current_available_information"
    | "unattributable";
  publicAttribution?: string;
  decision:
    | "keep_exact"
    | "keep_with_public_attribution"
    | "downgrade_to_qualitative"
    | "move_to_info_boundary"
    | "delete";
  safeWording: string;
  reason: string;
  isWithin48Hours?: boolean;
  canRemainInDraft: boolean;
  canBeUsedAsCoreData: boolean;
  riskLevel: "low" | "medium" | "high";
  issue: string;
  revisionSuggestion: string;
};

export type FreshnessCheckConfig = {
  enabled: boolean;
  windowHours: number;
  enabledByUser: boolean;
  reason?: string;
};

export type FreshnessCheckResult =
  | "not_enabled"
  | "passed"
  | "failed"
  | "missing_published_at"
  | "not_applicable";

export type DataCheckReport = {
  checkedAt: string;
  checkerType: "minimax_source_text_check";
  verificationScope: string;
  externalVerificationPerformed: false;
  freshnessCheckEnabled: boolean;
  freshnessWindowHours?: number;
  freshnessCheckResult: FreshnessCheckResult;
  extractedClaims: ClaimVerification[];
  supportedClaimsCount: number;
  riskyClaimsCount: number;
  blockedClaimsCount: number;
  staleCoreDataCount: number;
  overallRiskLevel: "low" | "medium" | "high";
  sourceTextCheckPassed: boolean;
  requiresManualVerification: boolean;
  publicationRecommendation:
    | "continue_editorial_review"
    | "revise_before_review"
    | "blocked_until_sources_added";
  summary: string;
  mandatoryRevisions: string[];
  manualVerificationChecklist: string[];
};

export type PublicationReadiness =
  | "not_checked"
  | "source_text_checked"
  | "requires_manual_verification"
  | "blocked_by_data_risk";

export type FeedbackStatus =
  | "none"
  | "accepted"
  | "rejected"
  | "edited"
  | "excellent_example";

export type KnowledgeBaseStatus =
  | "not_saved"
  | "pending_review"
  | "approved_for_knowledge_base";

export type PerformanceMetrics = {
  views?: number;
  shares?: number;
  videoPlays?: number;
  conversionNotes?: string;
};

export type HermesStyleContext = {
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
};

export type KnowledgeVaultPageMatch = {
  path: string;
  title: string;
  excerpt: string;
  score: number;
};

export type KnowledgeVaultContext = {
  enabled: boolean;
  vaultPath: string;
  retrievedAt: string;
  queryTerms: string[];
  matchedPages: KnowledgeVaultPageMatch[];
  backgroundBrief: string;
  suggestedResearchGaps: string[];
  factBoundary: string;
};

export type ArticleTask = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: ArticleTaskStatus;
  contentType: "deep_article";
  rawMaterial: string;
  workflowMode: WorkflowMode;
  writerMode: WriterMode;
  generationMode: GenerationMode;
  generationProvider: GenerationProvider;
  generationModel?: string;
  articleLengthLimit?: number;
  draftTitle: string;
  isRealScout: boolean;
  isRealEditor: boolean;
  selectedAngle: string;
  articleMode?: ArticleMode;
  confidenceLevel?: ConfidenceLevel;
  publishLabel?: string;
  targetAudience: string;
  contentPositioning: string;
  proposedTitles: string[];
  outline: string;
  draftContent: string;
  factualWarnings: string[];
  isRealDraft: boolean;
  sourceDocuments: SourceDocument[];
  factLedger?: FactLedgerReport;
  ruleGuardReport?: ArticleRuleGuardReport;
  draftInspectionReport?: DraftInspectionReport;
  dataCheckReport?: DataCheckReport;
  techTaxonomyReport?: TechTaxonomyReport;
  riskRewriteReport?: RiskRewriteReport;
  firstDraftVersionId?: string;
  qualityCheckedVersionId?: string;
  isRealDataChecker: boolean;
  publicationReadiness: PublicationReadiness;
  freshnessCheckConfig: FreshnessCheckConfig;
  materialAssessment?: MaterialAssessment;
  editorialBrief?: EditorialBrief;
  blockedReason?: string;
  requiresManualVerification: boolean;
  sources: SourceRecord[];
  qualityScore: QualityScore | null;
  revisionCount: number;
  currentVersion: number;
  feedbackStatus: FeedbackStatus;
  editorFeedback: string[];
  finalApprovedContent?: string;
  styleTags: string[];
  knowledgeTags: string[];
  performanceMetrics: PerformanceMetrics;
  knowledgeBaseStatus: KnowledgeBaseStatus;
  hermesStyleEnabled: boolean;
  hermesStyleContext?: HermesStyleContext;
  hermesLastRetrievedAt?: string;
  knowledgeVaultContext?: KnowledgeVaultContext;
  agentRuns: AgentRunRecord[];
  researchConfig: ResearchConfig;
  researchStatus: ResearchStatus;
  researchSessions?: ResearchSessionSummary[];
  adoptedExternalSourceCount: number;
};

export type PassMode = "success" | "fail";

export type WriterMode = "mock" | "minimax";

export type GenerationMode = "test" | "formal";

export type GenerationProvider = "mock" | "minimax";

export type WorkflowEventName =
  | "agent_started"
  | "agent_completed"
  | "workflow_completed"
  | "workflow_failed"
  | "workflow_blocked";

export type WorkflowStreamEvent = {
  event: WorkflowEventName;
  agentId?: AgentId;
  task: ArticleTask;
  message?: string;
};

// Research types
export type ResearchTriggerMode =
  | "manual_only"
  | "when_insufficient";

export type SourceReliabilityTier =
  | "A_primary_official"
  | "B_authoritative_secondary"
  | "C_lead_only"
  | "D_rejected";

export type ResearchStatus =
  | "not_requested"
  | "searching"
  | "results_ready"
  | "sources_adopted"
  | "failed";

export type ResearchConfig = {
  enabled: boolean;
  triggerMode: ResearchTriggerMode;
  provider: "tavily";
  maxResults: number;
  allowPrimarySources: boolean;
  allowAuthoritativeSecondarySources: boolean;
  requireUserApprovalBeforeUse: boolean;
};

export const defaultResearchConfig: ResearchConfig = {
  enabled: false,
  triggerMode: "manual_only",
  provider: "tavily",
  maxResults: 8,
  allowPrimarySources: true,
  allowAuthoritativeSecondarySources: true,
  requireUserApprovalBeforeUse: true
};

export type ResearchGapCategory =
  | "missing_original_source"
  | "missing_publish_time"
  | "missing_product_parameter"
  | "missing_company_confirmation"
  | "missing_market_context"
  | "missing_comparison_basis"
  | "missing_financial_source"
  | "missing_customer_evidence"
  | "other";

export type ResearchGap = {
  id: string;
  category: ResearchGapCategory;
  description: string;
  importance: "core" | "supporting" | "optional";
  recommendedQuery: string;
  allowedSourceTiers: SourceReliabilityTier[];
  status: "open" | "searched" | "resolved" | "unresolved";
};

export type ExternalSourceType =
  | "company_announcement"
  | "exchange_filing"
  | "government_or_regulator"
  | "standard_body"
  | "financial_report"
  | "industry_institution"
  | "mainstream_media"
  | "professional_media"
  | "aggregator"
  | "unknown";

export type ExternalSourceCandidate = {
  id: string;
  researchSessionId: string;
  taskId: string;
  gapId?: string;
  title: string;
  publisher: string;
  url: string;
  publishedAt?: string;
  retrievedAt: string;
  domain: string;
  sourceType: ExternalSourceType;
  reliabilityTier: SourceReliabilityTier;
  reliabilityReason: string;
  rawContent: string;
  evidenceSnippets: string[];
  supportedGapIds: string[];
  recommendedForAdoption: boolean;
  adopted: boolean;
  adoptionReason?: string;
  externalRetrievalStatus:
    | "retrieved"
    | "content_unavailable"
    | "rejected_by_policy";
};

export type ResearchSessionSummary = {
  id: string;
  taskId: string;
  triggeredBy: string;
  status: ResearchStatus;
  provider: string;
  resultSummary?: string;
  errorMessage?: string;
  createdAt: string;
  updatedAt: string;
  candidateCount: number;
  adoptedCount: number;
};

export type SourceOrigin = "user_provided" | "web_research_adopted";

export type ExternalVerificationStatusExtended =
  | "not_performed"
  | "manually_confirmed"
  | "externally_verified"
  | "externally_retrieved_pending_review";

export type ResearchReview = {
  sessionId: string;
  summary: string;
  searchedGaps: ResearchGap[];
  candidates: ExternalSourceCandidate[];
  recommendedCandidateIds: string[];
  unresolvedGaps: ResearchGap[];
  conflictWarnings: string[];
  nextAction:
    | "select_sources_to_adopt"
    | "no_reliable_source_found"
    | "provide_more_manual_material";
};
