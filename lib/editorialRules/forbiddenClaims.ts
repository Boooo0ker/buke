import type { EditorialRuleLevel } from "@/lib/types/article";

export type ForbiddenClaimRule = {
  id: string;
  pattern: RegExp;
  level: EditorialRuleLevel;
  reason: string;
  rewrite: string;
  targetSection: "title" | "lead" | "body" | "conclusion" | "main_narrative" | "any";
};

export const forbiddenClaims: ForbiddenClaimRule[] = [
  {
    id: "npu_tpu_ppu_mature_asic_architectures",
    pattern: /NPU[、,\s]*TPU[、,\s]*PPU.*?(三种|三大|成熟|ASIC|架构)|NPU.*?TPU.*?PPU.*?(三种|三大|成熟|ASIC|架构)/i,
    level: "block",
    reason: "PPU 不是行业通用成熟分类，不应与 NPU、TPU 并列为三大 ASIC 架构。",
    rewrite:
      "国内专用 AI 加速器路线形成多种分支，阿里真武系列更适合写作云厂商自研定制化并行处理架构案例。",
    targetSection: "main_narrative"
  },
  {
    id: "cambricon_siyuan_690_confirmed_iteration",
    pattern: /思元\s*690.*?(持续迭代|产品线|已经|落地|商用|量产)/i,
    level: "manual_review",
    reason: "思元 690 缺少足够明确的官方确认时，不宜作为已落地产品事实进入正文主叙事。",
    rewrite:
      "寒武纪以思元 590 等云端智能芯片为代表，并持续推进后续产品迭代；思元 690 等信息更适合作为研报预测或后续跟踪线索。",
    targetSection: "main_narrative"
  },
  {
    id: "ascend_950_current_main_product",
    pattern: /昇腾\s*950.*?(主力产品|当前主力|已经|大规模商用|商用|落地)/i,
    level: "manual_review",
    reason: "昇腾 950 应区分当前产品事实与后续规划，不宜直接写成当前主力或已商用事实。",
    rewrite:
      "华为昇腾系列已成为国产 AI 算力替代的重要路线之一，后续集群和产品规划仍需结合官方披露与落地进度持续跟踪。",
    targetSection: "main_narrative"
  },
  {
    id: "enflame_tpu_mass_production",
    pattern: /中昊芯英.*?TPU.*?(规模化量产|大规模量产|量产|已经商用|批量落地)/i,
    level: "manual_review",
    reason: "中昊芯英 TPU/GPTPU 的量产和客户进展需以官方口径或 A/B 级来源为准。",
    rewrite:
      "中昊芯英等企业正在探索 TPU/GPTPU 方向，量产和客户进展需以官方口径为准。",
    targetSection: "main_narrative"
  },
  {
    id: "domestic_asic_outperforms_h20_without_conditions",
    pattern: /(国产|国内).*?(ASIC|专用加速器|AI\s*芯片).*?(高出|领先|提升|超过).*?(50%|150%|[0-9]+%)|H20.*?(高出|领先|提升|超过).*?(50%|150%|[0-9]+%)/i,
    level: "block",
    reason: "性能数据缺少测试模型、精度、并发、软件栈版本等条件时，不能外推为全面领先。",
    rewrite:
      "部分市场材料称国产专用加速器在特定推理任务中具备对标 H20 能力，但相关数据仍需核验，不宜外推为全面领先。",
    targetSection: "main_narrative"
  }
];

export function buildForbiddenClaimsPromptBlock() {
  return [
    "编辑规则硬闸门：以下表述不得进入正文主叙事。",
    ...forbiddenClaims.map(
      (rule, index) =>
        `${index + 1}. 禁止项：${rule.reason}；安全写法：${rule.rewrite}`
    )
  ].join("\n");
}
