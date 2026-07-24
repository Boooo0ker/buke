import { planArticleWithMiniMax } from "@/lib/llm/minimaxEditor";
import type {
  ArticleTask,
  EditorialBrief
} from "@/lib/types/article";

export type EditorResult = {
  summary: string;
  output: string;
  selectedAngle: string;
  targetAudience: string;
  contentPositioning: string;
  proposedTitles: string[];
  outline: string;
  editorialBrief?: EditorialBrief;
  model?: string;
  isRealEditor: boolean;
};

export async function runEditor(task: ArticleTask): Promise<EditorResult> {
  return runMiniMaxEditor(task);
}

async function runMiniMaxEditor(task: ArticleTask): Promise<EditorResult> {
  if (!task.materialAssessment) {
    throw new Error("缺少情报员素材整理结果，无法进入总编策划。");
  }

  const result = await planArticleWithMiniMax({
    rawMaterial: task.rawMaterial,
    materialAssessment: task.materialAssessment,
    factLedger: task.factLedger,
    knowledgeVaultContext: task.knowledgeVaultContext
  });
  const brief = result.editorialBrief;
  const outline = brief.suggestedOutline.join("\n");
  const output = [
    "MiniMax 真实选题策划",
    `是否建议写：${brief.recommendedToWrite ? "是" : "否"}`,
    `原因：${brief.reason}`,
    `文章模式：${brief.articleMode ?? "signal_observation"}`,
    `信心等级：${brief.confidenceLevel ?? "medium"}`,
    `发布标签：${brief.publishLabel ?? "产业观察"}`,
    `推荐角度：${brief.selectedAngle}`,
    `目标读者：${brief.targetAudience}`,
    `内容定位：${brief.contentPositioning}`,
    `核心问题：${brief.coreQuestion}`,
    "",
    task.knowledgeVaultContext
      ? [
          "Obsidian 知识库背景：",
          `已读取 ${task.knowledgeVaultContext.matchedPages.length} 个相关页面`,
          ...task.knowledgeVaultContext.matchedPages.map(
            (page) => `- ${page.title}｜${page.path}`
          ),
          `边界：${task.knowledgeVaultContext.factBoundary}`
        ].join("\n")
      : "Obsidian 知识库背景：未读取到相关页面",
    "",
    "可写观点：",
    ...brief.supportedClaims.map((claim) => `- ${claim}`),
    "禁止扩大解读的观点：",
    ...brief.claimsToAvoid.map((claim) => `- ${claim}`),
    "待补充资料：",
    ...(brief.additionalResearchNeeded.length
      ? brief.additionalResearchNeeded.map((item) => `- ${item}`)
      : ["- 暂无"]),
    "标题方向：",
    ...brief.proposedTitles.map((title, index) => `${index + 1}. ${title}`),
    "建议提纲：",
    ...brief.suggestedOutline.map((item, index) => `${index + 1}. ${item}`),
    `写作语气：${brief.writingTone}`
  ].join("\n");

  return {
    selectedAngle: brief.selectedAngle,
    targetAudience: brief.targetAudience,
    contentPositioning: brief.contentPositioning,
    proposedTitles: brief.proposedTitles,
    outline,
    editorialBrief: brief,
    model: result.model,
    isRealEditor: true,
    summary: `MiniMax 总编已完成选题策划，模型：${result.model}`,
    output
  };
}
