import type { ArticleTask } from "@/lib/types/article";

export type TrafficResult = {
  summary: string;
  output: string;
  proposedTitles: string[];
};

export function runTraffic(task: ArticleTask): TrafficResult {
  const proposedTitles = [
    "半导体设备国产化，真正难的部分才刚开始",
    "晶圆厂开始换考卷：国产设备要证明的不只是替代",
    "国产设备进产线后，谁能留下来？"
  ];

  return {
    proposedTitles,
    summary: "已生成公众号、视频号和封面传播建议。",
    output: [
      "推荐标题 3 个：",
      ...proposedTitles.map((title, index) => `${index + 1}. ${title}`),
      "视频号改写标题 3 个：",
      "1. 国产半导体设备，进入最硬的一关",
      "2. 晶圆厂不只看替代，更看稳定量产",
      "3. 谁能跑进真实产线，谁才有下一阶段机会",
      "黄金开头一句：国产设备的主线，已经从“替代谁”变成“能不能在产线上稳定创造价值”。",
      "文章爆点：客户验证、良率贡献、关键模块自研、多厂复制。",
      "可切片内容建议：",
      "- 一张图解释设备验证从样机到量产的门槛",
      "- 用三类指标判断设备公司的产品力",
      "- 对比“能用”和“好用”在晶圆厂里的差别",
      "封面关键词：半导体设备、产线验证、国产替代、良率、供应链韧性",
      "",
      `当前角度：${task.selectedAngle}`
    ].join("\n")
  };
}
