import { promises as fs } from "fs";
import path from "path";
import type {
  ArticleTask,
  KnowledgeVaultContext,
  KnowledgeVaultPageMatch,
  MaterialAssessment
} from "@/lib/types/article";

const MAX_FILES_TO_READ = 120;
const MAX_MATCHES = 8;
const MAX_EXCERPT_LENGTH = 900;
const KNOWLEDGE_VAULT_DIR = "knowledge-vault";

const priorityFiles = [
  "02_wiki/indexes/半导体产业总索引.md",
  "02_wiki/indexes/AI芯片索引.md",
  "02_wiki/indexes/HBM与存储索引.md",
  "02_wiki/indexes/先进封装索引.md",
  "02_wiki/indexes/晶圆制造索引.md",
  "02_wiki/indexes/设备材料索引.md",
  "02_wiki/indexes/EDA与IP索引.md",
  "02_wiki/indexes/汽车芯片索引.md",
  "02_wiki/indexes/政策与供应链索引.md"
];

const domainTerms = [
  "AI芯片",
  "AI 芯片",
  "HBM",
  "存储",
  "先进封装",
  "Chiplet",
  "CoWoS",
  "晶圆制造",
  "设备",
  "材料",
  "EDA",
  "IP",
  "汽车芯片",
  "功率半导体",
  "SiC",
  "出口管制",
  "供应链",
  "半导体"
];

export async function retrieveKnowledgeVaultContext(
  task: ArticleTask
): Promise<KnowledgeVaultContext | undefined> {
  const vaultPath = path.join(process.cwd(), KNOWLEDGE_VAULT_DIR);

  try {
    const stat = await fs.stat(vaultPath);
    if (!stat.isDirectory()) {
      return undefined;
    }
  } catch {
    return undefined;
  }

  const queryTerms = buildQueryTerms(task.rawMaterial, task.materialAssessment);
  const files = await listMarkdownFiles(vaultPath);
  const rankedFiles = rankCandidateFiles(files);
  const pages = await Promise.all(
    rankedFiles.slice(0, MAX_FILES_TO_READ).map(async (filePath) => {
      const content = await fs.readFile(path.join(vaultPath, filePath), "utf8");
      return scorePage(filePath, content, queryTerms);
    })
  );

  const matchedPages = pages
    .filter((page): page is KnowledgeVaultPageMatch => page !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_MATCHES);

  if (!matchedPages.length) {
    return {
      enabled: true,
      vaultPath,
      retrievedAt: new Date().toISOString(),
      queryTerms,
      matchedPages: [],
      backgroundBrief: "未在 Obsidian 知识库中找到与当前素材强相关的页面。",
      suggestedResearchGaps: [
        "请补充当前事件的一手来源或权威报道，再进入正式写作。"
      ],
      factBoundary:
        "知识库仅作为长期行业背景，不得作为当前文章事实证据；当前事实仍必须由本任务来源文本支持。"
    };
  }

  return {
    enabled: true,
    vaultPath,
    retrievedAt: new Date().toISOString(),
    queryTerms,
    matchedPages,
    backgroundBrief: buildBackgroundBrief(matchedPages),
    suggestedResearchGaps: buildResearchGaps(queryTerms, matchedPages),
    factBoundary:
      "Obsidian 知识库只提供行业背景、术语解释、历史脉络和研究导航。它不能进入 SourceDocuments，不能替代 FactLedger，也不能作为 DataChecker 的核验证据。涉及当前时间、订单、产能、客户、价格、财务、政策影响和产品参数的事实，必须由当前任务来源文本证明。"
  };
}

function buildQueryTerms(
  rawMaterial: string,
  materialAssessment?: MaterialAssessment
) {
  const terms = new Set<string>();

  for (const item of materialAssessment?.companiesMentioned ?? []) {
    addTerm(terms, item);
  }
  for (const item of materialAssessment?.productsOrTechnologies ?? []) {
    addTerm(terms, item);
  }

  for (const term of domainTerms) {
    if (rawMaterial.toLowerCase().includes(term.toLowerCase())) {
      addTerm(terms, term);
    }
  }

  for (const token of rawMaterial.match(/[A-Za-z][A-Za-z0-9.+-]{1,20}/g) ?? []) {
    addTerm(terms, token);
  }

  return Array.from(terms).slice(0, 24);
}

function addTerm(terms: Set<string>, value: string) {
  const term = value.trim();
  if (term.length >= 2) {
    terms.add(term);
  }
}

async function listMarkdownFiles(root: string) {
  const result: string[] = [];

  async function walk(current: string) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith(".")) {
        continue;
      }
      const fullPath = path.join(current, entry.name);
      const relativePath = path.relative(root, fullPath);
      if (entry.isDirectory()) {
        if (relativePath === "templates" || relativePath === "99_attachments") {
          continue;
        }
        await walk(fullPath);
        continue;
      }
      if (entry.isFile() && entry.name.endsWith(".md")) {
        result.push(relativePath);
      }
    }
  }

  await walk(root);
  return result;
}

function rankCandidateFiles(files: string[]) {
  return files.sort((a, b) => filePriority(b) - filePriority(a));
}

function filePriority(filePath: string) {
  if (priorityFiles.includes(filePath)) {
    return 100;
  }
  if (filePath.includes("/indexes/")) {
    return 80;
  }
  if (filePath.startsWith("02_wiki/")) {
    return 60;
  }
  if (filePath.startsWith("03_briefs/")) {
    return 45;
  }
  if (filePath.startsWith("01_sources/")) {
    return 25;
  }
  return 10;
}

function scorePage(
  filePath: string,
  content: string,
  queryTerms: string[]
): KnowledgeVaultPageMatch | null {
  const normalized = content.toLowerCase();
  const title = extractTitle(filePath, content);
  let score = filePriority(filePath);
  let hitCount = 0;

  for (const term of queryTerms) {
    const lowerTerm = term.toLowerCase();
    if (filePath.toLowerCase().includes(lowerTerm)) {
      score += 25;
      hitCount += 1;
    }
    const occurrences = normalized.split(lowerTerm).length - 1;
    if (occurrences > 0) {
      score += Math.min(occurrences, 6) * 12;
      hitCount += occurrences;
    }
  }

  if (!queryTerms.length && filePath.includes("/indexes/")) {
    hitCount = 1;
  }

  if (hitCount === 0 && !priorityFiles.includes(filePath)) {
    return null;
  }

  return {
    path: filePath,
    title,
    excerpt: buildExcerpt(content, queryTerms),
    score
  };
}

function extractTitle(filePath: string, content: string) {
  const heading = content.match(/^#\s+(.+)$/m)?.[1]?.trim();
  return heading || path.basename(filePath, ".md");
}

function buildExcerpt(content: string, queryTerms: string[]) {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => !item.startsWith("# "));

  const scored = paragraphs
    .map((paragraph) => ({
      paragraph,
      score: queryTerms.reduce((sum, term) => {
        return sum + (paragraph.toLowerCase().includes(term.toLowerCase()) ? 1 : 0);
      }, 0)
    }))
    .sort((a, b) => b.score - a.score);

  const selected = (scored[0]?.paragraph || paragraphs[0] || content)
    .replace(/\s+/g, " ")
    .trim();
  return selected.length > MAX_EXCERPT_LENGTH
    ? `${selected.slice(0, MAX_EXCERPT_LENGTH)}...`
    : selected;
}

function buildBackgroundBrief(matches: KnowledgeVaultPageMatch[]) {
  return [
    "以下内容来自 Obsidian 产业知识库，只能作为行业背景和研究导航：",
    ...matches.slice(0, 5).map((match) => {
      return `- ${match.title}（${match.path}）：${match.excerpt}`;
    })
  ].join("\n");
}

function buildResearchGaps(
  queryTerms: string[],
  matches: KnowledgeVaultPageMatch[]
) {
  const gaps = [
    "核对当前事件是否有公司公告、交易所文件、财报、产品文档或政府/标准组织原文。",
    "核对当前文章涉及的时间、订单、客户、价格、产能、市场份额和技术参数是否有当前来源支持。",
    "如果知识库页面只提供历史背景，请在正文中避免写成最新进展。"
  ];

  if (!matches.some((match) => match.path.startsWith("01_sources/"))) {
    gaps.push("知识库召回结果以索引或 Wiki 页面为主，仍需补充当前任务的一手来源。");
  }

  if (queryTerms.length) {
    gaps.push(`本次知识库检索关键词：${queryTerms.join("、")}。`);
  }

  return gaps;
}
