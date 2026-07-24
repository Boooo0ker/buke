export type LengthSkillInput = {
  targetLength?: number | null;
};

export type LengthSkillResult = {
  enabled: boolean;
  targetLength: number;
  minLength: number;
  maxLength: number;
  instruction: string;
};

const MIN_TARGET_LENGTH = 300;
const MAX_TARGET_LENGTH = 12000;
const LENGTH_TOLERANCE = 0.12;

export function runLengthSkill(input: LengthSkillInput): LengthSkillResult | null {
  const targetLength = normalizeTargetLength(input.targetLength);
  if (!targetLength) {
    return null;
  }

  const minLength = Math.max(
    MIN_TARGET_LENGTH,
    Math.round(targetLength * (1 - LENGTH_TOLERANCE))
  );
  const maxLength = Math.min(
    MAX_TARGET_LENGTH,
    Math.round(targetLength * (1 + LENGTH_TOLERANCE))
  );

  return {
    enabled: true,
    targetLength,
    minLength,
    maxLength,
    instruction:
      `本次仅限制文章篇幅：正文目标约 ${targetLength} 字，建议控制在 ${minLength}-${maxLength} 字之间。` +
      "不得为了凑字数新增事实、数据、主体、判断或来源；如果素材不足，以事实边界为优先。"
  };
}

function normalizeTargetLength(value?: number | null) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }

  const rounded = Math.round(value);
  if (rounded <= 0) {
    return null;
  }

  return Math.min(MAX_TARGET_LENGTH, Math.max(MIN_TARGET_LENGTH, rounded));
}
