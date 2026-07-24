import { forbiddenClaims } from "@/lib/editorialRules/forbiddenClaims";
import { taxonomyRules } from "@/lib/editorialRules/taxonomyRules";
import type {
  ArticleRuleGuardDecision,
  ArticleRuleGuardReport,
  ArticleRuleViolation,
  ArticleTask,
  EditorialRuleLevel
} from "@/lib/types/article";

export function runArticleRuleGuardCheck(task: ArticleTask): ArticleRuleGuardReport {
  const content = task.draftContent || "";
  const violations: ArticleRuleViolation[] = [
    ...matchForbiddenClaims(content),
    ...matchTaxonomyRules(content),
    ...matchStructureRules(content)
  ];
  const decision = decide(violations);

  return {
    checkedAt: new Date().toISOString(),
    decision,
    violations,
    rewrittenSuggestions: Array.from(
      new Set(violations.map((violation) => violation.rewrite).filter(Boolean))
    ),
    summary: buildSummary(decision, violations)
  };
}

function matchForbiddenClaims(content: string): ArticleRuleViolation[] {
  return forbiddenClaims.flatMap((rule) =>
    collectMatches(content, rule.pattern).map((match, index) => ({
      id: `${rule.id}-${index + 1}`,
      ruleId: rule.id,
      ruleType: "forbidden_claim",
      level: rule.level,
      targetSection: rule.targetSection,
      matchedText: match.text,
      startIndex: match.startIndex,
      endIndex: match.endIndex,
      context: getContext(content, match.startIndex, match.endIndex),
      reason: rule.reason,
      rewrite: rule.rewrite
    }))
  );
}

function matchTaxonomyRules(content: string): ArticleRuleViolation[] {
  return taxonomyRules.flatMap((rule) =>
    collectMatches(content, rule.pattern).map((match, index) => ({
      id: `${rule.id}-${index + 1}`,
      ruleId: rule.id,
      ruleType: "taxonomy",
      level: rule.level,
      targetSection: "main_narrative",
      matchedText: match.text,
      startIndex: match.startIndex,
      endIndex: match.endIndex,
      context: getContext(content, match.startIndex, match.endIndex),
      reason: rule.reason,
      rewrite: rule.rewrite
    }))
  );
}

function matchStructureRules(content: string): ArticleRuleViolation[] {
  if (!hasRepeatedConclusion(content)) {
    return [];
  }

  return [
    {
      id: "duplicated_conclusion-1",
      ruleId: "duplicated_conclusion",
      ruleType: "structure",
      level: "rewrite",
      targetSection: "conclusion",
      matchedText: "导语、正文判断或结论存在重复",
      startIndex: 0,
      endIndex: 0,
      context: "",
      reason: "结论不得重复导语或正文中已经出现的判断。",
      rewrite: "删除重复结论，保留一个集中、克制的“芯师爷判断”。"
    }
  ];
}

function collectMatches(content: string, pattern: RegExp) {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const regex = new RegExp(pattern.source, flags);
  const matches: { text: string; startIndex: number; endIndex: number }[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    const text = match[0];
    matches.push({
      text,
      startIndex: match.index,
      endIndex: match.index + text.length
    });
    if (!text) {
      regex.lastIndex += 1;
    }
  }

  return matches;
}

function getContext(content: string, startIndex: number, endIndex: number) {
  const start = Math.max(0, startIndex - 60);
  const end = Math.min(content.length, endIndex + 80);
  return content.slice(start, end).replace(/\s+/g, " ").trim();
}

function decide(violations: ArticleRuleViolation[]): ArticleRuleGuardDecision {
  if (violations.some((violation) => violation.level === "block")) {
    return "rejected";
  }
  if (violations.some((violation) => violation.level === "manual_review")) {
    return "manual_review";
  }
  if (violations.some((violation) => violation.level === "rewrite")) {
    return "rewrite_required";
  }
  return "pass";
}

function buildSummary(
  decision: ArticleRuleGuardDecision,
  violations: ArticleRuleViolation[]
) {
  if (!violations.length) {
    return "RuleGuard 未命中禁用事实、技术分类或结构重复硬规则。";
  }

  const counts = violations.reduce<Record<EditorialRuleLevel, number>>(
    (acc, violation) => {
      acc[violation.level] += 1;
      return acc;
    },
    { block: 0, manual_review: 0, rewrite: 0 }
  );

  return `RuleGuard 判定为 ${decision}，命中 block ${counts.block} 条、manual_review ${counts.manual_review} 条、rewrite ${counts.rewrite} 条。`;
}

function hasRepeatedConclusion(content: string) {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/^#+\s*/, "").trim())
    .filter((paragraph) => paragraph.length >= 24);
  const lead = paragraphs[1] ?? "";
  const conclusion =
    paragraphs.find((paragraph) => paragraph.startsWith("结论：")) ??
    paragraphs.at(-1) ??
    "";

  if (lead && conclusion && jaccardSimilarity(lead, conclusion) > 0.55) {
    return true;
  }

  const keys = new Set<string>();
  for (const sentence of content
    .split(/[。！？\n]/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 18)) {
    const key = sentence.slice(0, 24);
    if (keys.has(key)) {
      return true;
    }
    keys.add(key);
  }

  return false;
}

function jaccardSimilarity(left: string, right: string) {
  const leftTokens = new Set(tokenizeChineseText(left));
  const rightTokens = new Set(tokenizeChineseText(right));
  if (!leftTokens.size || !rightTokens.size) {
    return 0;
  }

  const intersection = [...leftTokens].filter((token) => rightTokens.has(token)).length;
  const union = new Set([...leftTokens, ...rightTokens]).size;
  return intersection / union;
}

function tokenizeChineseText(text: string) {
  return text
    .replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, "")
    .match(/[\u4e00-\u9fa5]{2}|[A-Za-z0-9]{2,}/g) ?? [];
}
