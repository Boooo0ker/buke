import type { TopicCategory, TopicScanConfig } from "@/lib/types/topicPool";
import { timeRangeToHours } from "@/lib/utils/dateParsing";

export const defaultTopicCategories: TopicCategory[] = [
  "ai_chip",
  "memory_hbm",
  "advanced_packaging",
  "foundry",
  "equipment_materials",
  "eda_ip",
  "automotive_chip",
  "fundraising_listing",
  "earnings_orders",
  "policy_supply_chain"
];

/**
 * 每个分类的 Google News 搜索词。
 * 第一组：核心词（广覆盖）；第二组：新闻动作词（精准新闻）。
 * 搜索时会组合使用以优先返回即时新闻。
 */
const categoryQueries: Record<TopicCategory, string[]> = {
  ai_chip: [
    "AI芯片 发布 推出 量产",
    "GPU NPU 算力 半导体 宣布"
  ],
  memory_hbm: [
    "HBM HBM4 DRAM 量产 发布",
    "存储芯片 涨价 扩产 半导体"
  ],
  advanced_packaging: [
    "Chiplet CoWoS 先进封装 量产 扩产",
    "3D封装 混合键合 半导体 突破"
  ],
  foundry: [
    "晶圆代工 制程 量产 扩产 宣布",
    "台积电 三星 中芯国际 财报 营收"
  ],
  equipment_materials: [
    "光刻机 刻蚀 设备 半导体 突破 交付",
    "半导体材料 硅片 光刻胶 涨价 扩产"
  ],
  eda_ip: [
    "EDA 芯片设计 IP 发布 收购",
    "设计工具 半导体 IP 授权 合作"
  ],
  automotive_chip: [
    "汽车芯片 MCU SiC 量产 订单",
    "自动驾驶芯片 车规 发布 签约"
  ],
  fundraising_listing: [
    "半导体 融资 上市 IPO 宣布",
    "芯片 投资 收购 半导体 公告"
  ],
  earnings_orders: [
    "半导体 财报 营收 订单 发布",
    "芯片 业绩 指引 产能 宣布"
  ],
  policy_supply_chain: [
    "半导体 出口管制 限制 制裁 发布",
    "芯片 国产替代 供应链 政策 公告"
  ],
  other: ["半导体 宣布 发布 量产 财报"]
};

export function createDefaultTopicScanConfig(
  input: Partial<TopicScanConfig> = {}
): TopicScanConfig {
  const timeWindowHours =
    input.timeWindowHours ??
    (input.timeRange
      ? (timeRangeToHours(input.timeRange) as 24 | 48 | 72 | 168 | 720)
      : 168);

  return {
    timeWindowHours,
    timeRange: input.timeRange,
    startTime: input.startTime,
    endTime: input.endTime,
    categories: input.categories?.length
      ? input.categories
      : defaultTopicCategories,
    maxResultsPerCategory: input.maxResultsPerCategory ?? 5,
    includeOfficialPriority: input.includeOfficialPriority ?? true,
    includeAuthoritativeMedia: input.includeAuthoritativeMedia ?? true,
    searchProvider: "public_news"
  };
}

/**
 * 可信新闻信源（会额外生成定向搜索词，确保这些来源的新闻被覆盖）。
 * Google News RSS 中有稳定产出的中文半导体/科技新闻源。
 */
const TRUSTED_NEWS_SOURCES = [
  // 财经快讯
  "财联社",
  "第一财经",
  "证券时报",
  "界面新闻",
  "每日经济新闻",
  "21世纪经济报道",
  "科创板日报",
  // 权威媒体
  "新华社",
  "央视新闻",
  "人民网",
  "财新",
  "澎湃新闻",
  // 科技/半导体媒体
  "集微网",
  "电子工程专辑",
  "IT之家",
  "36氪"
];

/**
 * 为 Google News RSS 生成搜索词列表。
 * 每个分类取第一条查询 + 额外为可信信源生成定向搜索词。
 */
export function buildTopicQueryPlan(config: TopicScanConfig): string[] {
  const queries: string[] = [];

  // 1. 分类广覆盖搜索词
  for (const category of config.categories) {
    const terms = categoryQueries[category];
    if (terms && terms[0]) {
      queries.push(terms[0]);
    }
  }

  // 2. 可信信源定向搜索：全量信源 × 半导体 宽泛关键词
  const sourceQueries = TRUSTED_NEWS_SOURCES.map(
    (source) => `${source} 半导体`
  );
  queries.push(...sourceQueries);

  if (queries.length === 0) {
    queries.push("半导体 最新");
  }

  return [...new Set(queries)];
}
