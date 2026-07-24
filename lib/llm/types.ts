import type {
  EditorialBrief,
  FactLedgerReport,
  GenerationMode,
  HermesStyleContext,
  KnowledgeVaultContext,
  MaterialAssessment,
  SourceRecord
} from "@/lib/types/article";
import type { LengthSkillResult } from "@/lib/skills/lengthSkill";
import type { ContextExpansionSkillResult } from "@/lib/skills/contextExpansionSkill";

export type WriterGenerationInput = {
  rawMaterial: string;
  selectedAngle: string;
  targetAudience: string;
  contentPositioning: string;
  proposedTitles: string[];
  sources: SourceRecord[];
  materialAssessment?: MaterialAssessment;
  editorialBrief?: EditorialBrief;
  factLedger?: FactLedgerReport;
  hermesStyleContext?: HermesStyleContext;
  knowledgeVaultContext?: KnowledgeVaultContext;
  lengthGuidance?: LengthSkillResult;
  contextExpansion?: ContextExpansionSkillResult;
  generationMode: GenerationMode;
};

export type WriterGenerationOutput = {
  title: string;
  lead: string;
  outline: string[];
  body: string;
  conclusion: string;
  insights: string[];
  writingNotes: string[];
  factualWarnings: string[];
  generatedBy: "minimax";
  model: string;
};
