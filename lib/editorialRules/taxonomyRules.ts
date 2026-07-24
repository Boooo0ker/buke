import type { EditorialRuleLevel } from "@/lib/types/article";

export type TaxonomyRule = {
  id: string;
  pattern: RegExp;
  level: EditorialRuleLevel;
  reason: string;
  rewrite: string;
};

export const taxonomyRules: TaxonomyRule[] = [
  {
    id: "custom_architecture_written_as_common_category",
    pattern: /(PPU|真武|自研并行处理架构).*?(行业通用|通用分类|成熟架构|三大架构|三种架构)/i,
    level: "block",
    reason: "企业自定义或场景化架构不能写成行业通用技术分类。",
    rewrite:
      "企业自研架构应作为具体案例处理，并说明其面向的业务场景、软件栈和部署边界。"
  },
  {
    id: "npu_tpu_ppu_parallel_taxonomy",
    pattern: /NPU.*?TPU.*?PPU.*?(并列|分别是|三种|三大|成熟架构|ASIC)/i,
    level: "block",
    reason: "PPU 不宜与 NPU、TPU 并列为行业成熟 ASIC 架构。",
    rewrite:
      "国内专用 AI 加速器路线并非单一形态，而是形成多种分支：神经网络加速器路线、TPU/GPTPU 探索，以及云厂商面向自有业务的定制化并行处理架构。"
  },
  {
    id: "confirmed_product_from_uncertain_model",
    pattern: /(思元\s*690|昇腾\s*950).*?(确定|已成|已经|主力|商用|量产|落地)/i,
    level: "manual_review",
    reason: "后续产品型号不能在缺少强来源时写成确定落地事实。",
    rewrite:
      "后续产品型号和集群规划应降级为待跟踪变量，并放入信息边界或后续观察段落。"
  }
];
