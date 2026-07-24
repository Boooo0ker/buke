import type { ArticleMode, EditorialBrief } from "@/lib/types/article";

export type ContextCardType =
  | "industry_background"
  | "technology_background"
  | "company_background"
  | "market_background"
  | "historical_background"
  | "competitive_background";

export type ContextCard = {
  title: string;
  type: ContextCardType;
  content: string;
  relevanceScore: number;
};

export type ContextExpansionSkillInput = {
  rawMaterial: string;
  selectedAngle: string;
  contentPositioning: string;
  articleMode?: ArticleMode;
  editorialBrief?: EditorialBrief;
};

export type ContextExpansionSkillResult = {
  enabled: true;
  mainObjects: {
    companies: string[];
    technologies: string[];
    products: string[];
    industries: string[];
    markets: string[];
    regions: string[];
    timeSignals: string[];
  };
  knowledgeMap: {
    technologyChain: string[];
    companyChain: string[];
    industryChain: string[];
    historicalChain: string[];
    geopoliticalChain: string[];
  };
  readerQuestions: {
    what: string;
    why: string;
    impact: string;
    trend: string;
  };
  contextCards: ContextCard[];
  editorThinking: string[];
  insightLayerPrompt: string[];
  instruction: string;
};

type TermGroup = {
  terms: string[];
  expansions?: {
    technologyChain?: string[];
    companyChain?: string[];
    industryChain?: string[];
    historicalChain?: string[];
    geopoliticalChain?: string[];
  };
};

const COMPANIES = [
  "英伟达",
  "NVIDIA",
  "台积电",
  "TSMC",
  "三星",
  "Samsung",
  "SK海力士",
  "SK hynix",
  "美光",
  "Micron",
  "英特尔",
  "Intel",
  "AMD",
  "博通",
  "Broadcom",
  "高通",
  "Qualcomm",
  "联发科",
  "MediaTek",
  "阿斯麦",
  "ASML",
  "中芯国际",
  "SMIC",
  "长江存储",
  "长鑫存储",
  "华为",
  "海思"
];

const TECHNOLOGY_GROUPS: TermGroup[] = [
  {
    terms: ["HBM", "HBM2", "HBM3", "HBM3E", "HBM4", "高带宽存储"],
    expansions: {
      technologyChain: ["HBM2", "HBM3", "HBM3E", "HBM4", "CoWoS", "先进封装", "GPU"],
      companyChain: ["三星", "SK海力士", "美光", "英伟达", "台积电"],
      industryChain: ["存储", "AI服务器", "GPU", "数据中心", "先进封装"],
      historicalChain: ["AI加速器带动HBM需求上行", "高端存储从容量竞争转向带宽与封装协同竞争"],
      geopoliticalChain: ["美国出口限制", "中国替代路线", "日韩存储供应链", "中国台湾封装产能"]
    }
  },
  {
    terms: ["DDR4", "DDR5", "DRAM", "内存"],
    expansions: {
      technologyChain: ["DDR4", "DDR5", "LPDDR", "DRAM制程", "存储控制器"],
      companyChain: ["三星", "SK海力士", "美光", "长鑫存储"],
      industryChain: ["PC", "服务器", "消费电子", "存储模组", "渠道库存"],
      historicalChain: ["2021缺货周期", "2023下行周期", "当前补库存与产品切换周期"],
      geopoliticalChain: ["日韩存储供应链", "中国大陆存储替代", "终端需求区域分化"]
    }
  },
  {
    terms: ["先进封装", "CoWoS", "Chiplet", "2.5D", "3D封装", "封装"],
    expansions: {
      technologyChain: ["CoWoS", "Chiplet", "Interposer", "先进基板", "HBM", "GPU"],
      companyChain: ["台积电", "日月光", "Amkor", "英伟达", "AMD"],
      industryChain: ["晶圆制造", "封测", "AI服务器", "高性能计算", "ABF载板"],
      historicalChain: ["先进制程红利外溢到封装环节", "AI芯片把封装产能推向系统瓶颈"],
      geopoliticalChain: ["美国限制", "中国替代", "中国台湾供应链", "日韩材料设备"]
    }
  },
  {
    terms: ["EDA", "电子设计自动化"],
    expansions: {
      technologyChain: ["芯片设计", "验证", "仿真", "版图", "IP", "先进制程"],
      companyChain: ["Synopsys", "Cadence", "西门子EDA", "华大九天", "概伦电子"],
      industryChain: ["IC设计", "晶圆制造", "IP授权", "设计服务"],
      historicalChain: ["先进制程推高设计复杂度", "国产EDA从点工具走向流程覆盖"],
      geopoliticalChain: ["美国出口管制", "中国EDA替代", "先进制程生态限制"]
    }
  },
  {
    terms: ["AI服务器", "数据中心", "GPU服务器", "AI集群"],
    expansions: {
      technologyChain: ["GPU", "HBM", "高速互连", "液冷", "电源", "先进封装"],
      companyChain: ["英伟达", "AMD", "博通", "台积电", "鸿海", "纬创"],
      industryChain: ["云厂商", "服务器ODM", "数据中心", "电力与散热", "网络芯片"],
      historicalChain: ["通用服务器向AI加速服务器迁移", "算力投资改变上游产能规划"],
      geopoliticalChain: ["美国出口限制", "中国算力替代", "全球云厂商资本开支"]
    }
  }
];

const PRODUCTS = [
  "GPU",
  "CPU",
  "AI芯片",
  "存储芯片",
  "光刻机",
  "晶圆",
  "服务器",
  "交换芯片",
  "先进制程"
];

const INDUSTRIES = [
  "半导体",
  "存储",
  "晶圆制造",
  "封测",
  "IC设计",
  "消费电子",
  "汽车电子",
  "数据中心",
  "云计算",
  "人工智能"
];

const MARKETS = ["中国市场", "全球市场", "AI市场", "服务器市场", "存储市场", "PC市场", "手机市场"];
const REGIONS = ["中国", "美国", "日本", "韩国", "中国台湾", "欧洲", "东南亚"];

export function runContextExpansionSkill(
  input: ContextExpansionSkillInput
): ContextExpansionSkillResult {
  const corpus = [
    input.rawMaterial,
    input.selectedAngle,
    input.contentPositioning,
    input.editorialBrief?.coreQuestion ?? "",
    input.editorialBrief?.selectedAngle ?? ""
  ].join("\n");

  const companies = findTerms(corpus, COMPANIES);
  const technologies = unique(
    TECHNOLOGY_GROUPS.flatMap((group) => findTerms(corpus, group.terms))
  );
  const products = findTerms(corpus, PRODUCTS);
  const industries = findTerms(corpus, INDUSTRIES);
  const markets = findTerms(corpus, MARKETS);
  const regions = findTerms(corpus, REGIONS);
  const timeSignals = extractTimeSignals(corpus);

  const matchedGroups = TECHNOLOGY_GROUPS.filter((group) =>
    group.terms.some((term) => containsTerm(corpus, term))
  );
  const knowledgeMap = {
    technologyChain: collectExpansions(matchedGroups, "technologyChain"),
    companyChain: unique([...collectExpansions(matchedGroups, "companyChain"), ...companies]),
    industryChain: unique([...collectExpansions(matchedGroups, "industryChain"), ...industries]),
    historicalChain: collectExpansions(matchedGroups, "historicalChain"),
    geopoliticalChain: collectExpansions(matchedGroups, "geopoliticalChain")
  };

  const mainSubject =
    technologies[0] ??
    products[0] ??
    companies[0] ??
    industries[0] ??
    input.editorialBrief?.coreQuestion ??
    "当前事件";
  const articleProfile = getArticleProfile(input);
  const desiredCardCount = getDesiredCardCount(articleProfile);
  const contextCards = buildContextCards({
    mainSubject,
    articleProfile,
    companies,
    technologies,
    products,
    industries,
    markets,
    regions,
    knowledgeMap,
    desiredCardCount
  });

  const readerQuestions = {
    what: `这条事件真正改变的是 ${mainSubject} 所在链条中的哪一个环节，而不只是表面动作。`,
    why: `为什么相关企业选择在当前时间点行动，背后可能对应供需、技术迭代、竞争或政策变量。`,
    impact: "需要说明受影响的上游、下游、竞争对手、客户与资本开支方向，避免只复述事件本身。",
    trend: "需要把事件放进产业周期里判断：它是短期扰动、补库存信号、技术路线切换，还是竞争格局变化。"
  };

  const editorThinking = [
    "如果我是芯师爷编辑，最先要解释这件事为什么现在发生。",
    "最值得展开的是事件背后的产业链位置、供需矛盾和竞争格局变化。",
    "最容易被忽略的是技术、产能、封装、客户需求和地缘限制之间的相互牵引。"
  ];

  const insightLayerPrompt = [
    `围绕 ${mainSubject} 提炼3条洞察，每条都必须从事件推导到产业变化。`,
    "洞察不要复述事实，不写空泛判断，要指出竞争层级、瓶颈迁移、产能规划或周期位置的变化。",
    "如果事实不足，洞察应降级为趋势观察，并在信息边界中提示。"
  ];

  return {
    enabled: true,
    mainObjects: {
      companies,
      technologies,
      products,
      industries,
      markets,
      regions,
      timeSignals
    },
    knowledgeMap,
    readerQuestions,
    contextCards,
    editorThinking,
    insightLayerPrompt,
    instruction: buildInstruction(articleProfile, contextCards.length)
  };
}

function buildInstruction(articleProfile: string, contextCardCount: number) {
  return [
    "Context Expansion Skill 已启用：它不是联网搜索，也不是事实补充器，而是行业上下文组织器。",
    "核心原则：用户给的是事件，文章输出必须是事件 + 背景 + 影响 + 趋势 + 洞察。",
    `本次文章类型倾向：${articleProfile}；写作前已构建 ${contextCardCount} 张 ContextCards。`,
    "写作时只允许把 ContextCards 用作解释框架、产业链关系、历史周期和读者理解路径；不得把它们写成当前新闻事实、订单事实、产能事实、价格事实或官方确认。",
    "不要堆资料，不要百科化，不要机械介绍公司历史，不要长篇技术定义，不要为了扩展而扩展。",
    "每一处扩展都必须服务主线：为什么现在发生、解决什么问题、影响谁、和上一轮周期或上一代技术有什么差异、竞争格局如何变化。",
    "正文必须自然覆盖事件、背景、影响、趋势，并生成3条 Insight Layer。"
  ].join("\n");
}

function buildContextCards(input: {
  mainSubject: string;
  articleProfile: string;
  companies: string[];
  technologies: string[];
  products: string[];
  industries: string[];
  markets: string[];
  regions: string[];
  knowledgeMap: ContextExpansionSkillResult["knowledgeMap"];
  desiredCardCount: number;
}) {
  const cards: ContextCard[] = [];
  const subject = input.mainSubject;

  cards.push({
    title: `${subject}的产业位置`,
    type: "industry_background",
    content: `把事件放到${listOrFallback(input.knowledgeMap.industryChain, "相关产业链")}中解释，重点说明它连接的上游供给、下游需求和系统瓶颈。`,
    relevanceScore: scoreFor("industry_background", input.articleProfile)
  });

  if (input.knowledgeMap.technologyChain.length || input.technologies.length) {
    cards.push({
      title: `${subject}的技术链条`,
      type: "technology_background",
      content: `围绕${listOrFallback(input.knowledgeMap.technologyChain, input.technologies.join("、") || subject)}展开，但只解释与本次事件有关的代际差异、配套环节和约束条件。`,
      relevanceScore: scoreFor("technology_background", input.articleProfile)
    });
  }

  if (input.companies.length || input.knowledgeMap.companyChain.length) {
    cards.push({
      title: "相关企业链条",
      type: "company_background",
      content: `关注${listOrFallback(input.knowledgeMap.companyChain, input.companies.join("、"))}在供应、竞争、客户或生态中的位置，不机械介绍公司历史。`,
      relevanceScore: scoreFor("company_background", input.articleProfile)
    });
  }

  cards.push({
    title: "市场影响路径",
    type: "market_background",
    content: `优先解释事件会沿着哪些市场传导：${listOrFallback(input.markets, "终端需求、资本开支、库存周期、价格预期和产能利用率")}。`,
    relevanceScore: scoreFor("market_background", input.articleProfile)
  });

  if (input.knowledgeMap.historicalChain.length) {
    cards.push({
      title: "历史周期位置",
      type: "historical_background",
      content: `可对照${input.knowledgeMap.historicalChain.join("、")}，判断当前事件更像周期反转、结构升级还是短期扰动。`,
      relevanceScore: scoreFor("historical_background", input.articleProfile)
    });
  }

  cards.push({
    title: "竞争格局变化",
    type: "competitive_background",
    content: "不要只写单家公司动作，要说明这件事可能把竞争从价格、产能或单点性能，推向封装、生态、客户绑定或供应链稳定性。",
    relevanceScore: scoreFor("competitive_background", input.articleProfile)
  });

  if (input.knowledgeMap.geopoliticalChain.length || input.regions.length) {
    cards.push({
      title: "地缘与供应链变量",
      type: "competitive_background",
      content: `涉及${listOrFallback(input.knowledgeMap.geopoliticalChain, input.regions.join("、"))}时，只写与供应链安全、替代路径或出口限制直接相关的部分。`,
      relevanceScore: scoreFor("competitive_background", input.articleProfile) - 3
    });
  }

  return cards
    .sort((a, b) => b.relevanceScore - a.relevanceScore)
    .slice(0, input.desiredCardCount);
}

function getArticleProfile(input: ContextExpansionSkillInput) {
  const text = `${input.contentPositioning} ${input.selectedAngle} ${input.articleMode ?? ""}`;
  if (/快讯|短讯|news/i.test(text)) return "flash";
  if (/技术|tech|原理|路线|架构|制程|封装/i.test(text)) return "technical";
  if (/企业|公司|厂商|profile/i.test(text)) return "company";
  if (/趋势|周期|格局|展望|trend/i.test(text)) return "trend";
  return "deep";
}

function getDesiredCardCount(articleProfile: string) {
  if (articleProfile === "flash") return 2;
  if (articleProfile === "deep") return 6;
  return 5;
}

function scoreFor(type: ContextCardType, articleProfile: string) {
  const baseScore = 78;
  if (articleProfile === "technical" && type === "technology_background") return 96;
  if (articleProfile === "company" && type === "company_background") return 96;
  if (articleProfile === "trend" && type === "industry_background") return 96;
  if (articleProfile === "flash") return type === "industry_background" ? 92 : 84;
  if (type === "competitive_background") return 90;
  if (type === "market_background") return 88;
  return baseScore;
}

function collectExpansions(
  groups: TermGroup[],
  key: keyof NonNullable<TermGroup["expansions"]>
) {
  return unique(groups.flatMap((group) => group.expansions?.[key] ?? []));
}

function findTerms(corpus: string, terms: string[]) {
  return unique(terms.filter((term) => containsTerm(corpus, term)));
}

function containsTerm(corpus: string, term: string) {
  return corpus.toLocaleLowerCase().includes(term.toLocaleLowerCase());
}

function extractTimeSignals(corpus: string) {
  const matches = corpus.match(/20\d{2}年|20\d{2}|上半年|下半年|本季度|当前|近期|去年|今年|明年/g);
  return unique(matches ?? []);
}

function listOrFallback(values: string[], fallback: string) {
  return values.length ? values.join("、") : fallback;
}

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)));
}
