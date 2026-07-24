export type SourceChannelTier = "primary" | "authoritative" | "industry";

export type SourceChannel = {
  id: string;
  label: string;
  tier: SourceChannelTier;
  domains: string[];
  queryTerms: string[];
};

const priorityAuthoritativeChineseDomains = [
  "cctv.com",
  "xinhuanet.com",
  "news.cn",
  "stcn.com",
  "cls.cn",
  "yicai.com",
  "caixin.com"
];

export const sourceChannels: SourceChannel[] = [
  {
    id: "cn_priority_authoritative_media",
    label: "中文权威媒体优先源",
    tier: "authoritative",
    domains: priorityAuthoritativeChineseDomains,
    queryTerms: ["央视网", "新华社", "证券时报", "财联社", "第一财经", "财新"]
  },
  {
    id: "cn_exchange_filings",
    label: "A 股 / 港股公告与交易所披露",
    tier: "primary",
    domains: ["sse.com.cn", "szse.cn", "cninfo.com.cn", "hkexnews.hk", "hkex.com.hk"],
    queryTerms: ["公告", "披露", "招股书", "定期报告", "业绩说明"]
  },
  {
    id: "us_exchange_filings",
    label: "美股 SEC / 交易所披露",
    tier: "primary",
    domains: ["sec.gov", "nasdaq.com", "nyse.com"],
    queryTerms: ["10-K", "10-Q", "8-K", "prospectus", "press release"]
  },
  {
    id: "cn_regulators_policy",
    label: "中国监管与产业政策",
    tier: "primary",
    domains: [
      "gov.cn",
      "miit.gov.cn",
      "ndrc.gov.cn",
      "mofcom.gov.cn",
      "csrc.gov.cn",
      "samr.gov.cn"
    ],
    queryTerms: ["政策", "通知", "征求意见", "产业规划", "监管"]
  },
  {
    id: "global_policy_controls",
    label: "海外监管 / 出口管制",
    tier: "primary",
    domains: [
      "bis.doc.gov",
      "commerce.gov",
      "whitehouse.gov",
      "federalregister.gov",
      "ec.europa.eu",
      "consilium.europa.eu"
    ],
    queryTerms: ["export control", "restriction", "sanction", "semiconductor policy"]
  },
  {
    id: "company_ir",
    label: "公司官网 / IR / 新闻稿",
    tier: "primary",
    domains: [
      "nvidia.com",
      "amd.com",
      "intel.com",
      "tsmc.com",
      "samsung.com",
      "skhynix.com",
      "micron.com",
      "asml.com",
      "appliedmaterials.com",
      "lamresearch.com",
      "kla.com",
      "synopsys.com",
      "cadence.com",
      "smics.com",
      "huawei.com",
      "cambricon.com"
    ],
    queryTerms: ["investor relations", "press release", "newsroom", "公告", "投资者关系"]
  },
  {
    id: "industry_institutions",
    label: "产业协会 / 研究机构",
    tier: "authoritative",
    domains: [
      "semi.org",
      "semiconductors.org",
      "trendforce.com",
      "techinsights.com",
      "yolegroup.com",
      "counterpointresearch.com",
      "gartner.com",
      "idc.com"
    ],
    queryTerms: ["report", "forecast", "market share", "capacity", "shipment"]
  },
  {
    id: "global_business_media",
    label: "国际权威财经与科技媒体",
    tier: "authoritative",
    domains: [
      "reuters.com",
      "bloomberg.com",
      "wsj.com",
      "ft.com",
      "nikkei.com",
      "cnbc.com",
      "theinformation.com"
    ],
    queryTerms: ["exclusive", "reported", "sources", "semiconductor", "chip"]
  },
  {
    id: "cn_business_media",
    label: "中文财经与产业媒体",
    tier: "authoritative",
    domains: [
      "cctv.com",
      "caixin.com",
      "yicai.com",
      "21jingji.com",
      "stcn.com",
      "cls.cn",
      "thepaper.cn",
      "jiemian.com",
      "xinhuanet.com",
      "news.cn"
    ],
    queryTerms: ["记者", "独家", "财报", "订单", "产业链"]
  },
  {
    id: "semiconductor_trade_media",
    label: "半导体专业媒体",
    tier: "industry",
    domains: [
      "digitimes.com",
      "eetimes.com",
      "eetimes.eu",
      "eet-china.com",
      "semiengineering.com",
      "tomshardware.com",
      "anandtech.com",
      "ijiwei.com",
      "laoyaoba.com"
    ],
    queryTerms: ["semiconductor", "wafer", "foundry", "HBM", "先进封装", "晶圆"]
  }
];

export function getPrimarySourceDomains(): string[] {
  return sourceChannels
    .filter((channel) => channel.tier === "primary")
    .flatMap((channel) => channel.domains);
}

export function getAuthoritativeSourceDomains(): string[] {
  return sourceChannels
    .filter((channel) => channel.tier !== "primary")
    .flatMap((channel) => channel.domains);
}

export function getResearchSourceDomains(category: string): string[] {
  if (category === "missing_financial_source") {
    return uniqueDomains(domainsFromChannels([
      "cn_priority_authoritative_media",
      "cn_exchange_filings",
      "us_exchange_filings",
      "company_ir",
      "global_business_media"
    ]));
  }

  if (category === "missing_company_confirmation") {
    return uniqueDomains(domainsFromChannels([
      "cn_priority_authoritative_media",
      "company_ir",
      "cn_exchange_filings",
      "us_exchange_filings"
    ]));
  }

  if (category === "missing_publish_time") {
    return uniqueDomains(domainsFromChannels([
      "cn_priority_authoritative_media",
      "global_business_media",
      "cn_business_media",
      "semiconductor_trade_media"
    ]));
  }

  return uniqueDomains(domainsFromChannels([
    "cn_priority_authoritative_media",
    "company_ir",
    "cn_exchange_filings",
    "us_exchange_filings",
    "cn_regulators_policy",
    "industry_institutions",
    "global_business_media",
    "cn_business_media"
  ]));
}

export function buildChannelQueries(baseQuery: string, maxChannels = 5): string[] {
  return sourceChannels.slice(0, maxChannels).map((channel) => {
    const siteFilter = channel.domains
      .slice(0, 4)
      .map((domain) => `site:${domain}`)
      .join(" OR ");
    return `${baseQuery} ${channel.queryTerms.slice(0, 2).join(" ")} (${siteFilter})`;
  });
}

function domainsFromChannels(ids: string[]): string[] {
  const selected = new Set(ids);
  return sourceChannels
    .filter((channel) => selected.has(channel.id))
    .flatMap((channel) => channel.domains);
}

function uniqueDomains(domains: string[]): string[] {
  return Array.from(new Set(domains));
}
