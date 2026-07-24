import { getBeijingYear, BEIJING_TIME_ZONE } from "@/lib/utils/beijingTime";

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

// ─── Time Range Filter Types ───────────────────────────────────────

export type TimeRangePreset = "24h" | "48h" | "7d" | "30d" | "custom";

export type TimeFilterResult<T> = {
  /** 过滤后通过时间窗口的结果 */
  results: T[];
  /** 被剔除的条数（含无发布时间） */
  excludedCount: number;
  /** 当前北京时间 ISO（Asia/Shanghai） */
  nowBeijing: string;
  /** 时间窗口起点（北京时间 ISO） */
  startTime: string;
  /** 时间窗口终点（北京时间 ISO） */
  endTime: string;
  /** 时区标识 */
  timeZone: string;
  /** 使用的时间范围预设 */
  timeRange: TimeRangePreset;
};

type HasOptionalPublishedAt = {
  publishedAt?: string | null;
  date?: string | null;
  pubDate?: string | null;
  time?: string | null;
};

export function parseSearchResultDate(
  value?: string,
  now = new Date(),
  options: { inferCurrentYearForMonthDay?: boolean } = {}
): string | undefined {
  if (!value) {
    return undefined;
  }

  const text = value.trim();
  if (!text) {
    return undefined;
  }

  const numericDate = text.match(/(\d{4})[年/-](\d{1,2})[月/-](\d{1,2})/);
  if (numericDate) {
    return toIsoDate(
      Number(numericDate[1]),
      Number(numericDate[2]),
      Number(numericDate[3])
    );
  }

  const isoLikeDate = text.match(/^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$/);
  if (isoLikeDate) {
    const direct = new Date(text);
    if (!Number.isNaN(direct.getTime())) {
      return direct.toISOString();
    }
  }

  if (/\d{4}/.test(text)) {
    const direct = new Date(text);
    if (!Number.isNaN(direct.getTime())) {
      return direct.toISOString();
    }
  }

  const monthDay = text.match(/(?:^|\D)(\d{1,2})[月/-](\d{1,2})日?(?:\D|$)/);
  if (monthDay && options.inferCurrentYearForMonthDay) {
    return toIsoDateNearNow(Number(monthDay[1]), Number(monthDay[2]), now);
  }

  const relative = parseRelativeDate(text, now);
  return relative?.toISOString();
}

export function getPublishedAfter(timeWindowHours: number, now = new Date()): Date {
  return new Date(now.getTime() - timeWindowHours * MS_PER_HOUR);
}

export function isWithinTimeWindow(
  publishedAt: string | undefined,
  timeWindowHours: number,
  now = new Date()
): boolean {
  if (!publishedAt) {
    return false;
  }

  const published = new Date(publishedAt).getTime();
  if (Number.isNaN(published)) {
    return false;
  }

  return published >= getPublishedAfter(timeWindowHours, now).getTime();
}

export function extractExplicitDateSignals(
  value: string,
  now = new Date()
): string[] {
  const dates = new Set<string>();

  for (const match of value.matchAll(/(\d{4})[年/-](\d{1,2})[月/-](\d{1,2})日?/g)) {
    const parsed = toIsoDate(Number(match[1]), Number(match[2]), Number(match[3]));
    if (parsed) {
      dates.add(parsed);
    }
  }

  for (const match of value.matchAll(/(?:^|\D)(\d{1,2})[月/-](\d{1,2})日?(?:\D|$)/g)) {
    const parsed = toIsoDateNearNow(Number(match[1]), Number(match[2]), now);
    if (parsed) {
      dates.add(parsed);
    }
  }

  return Array.from(dates).sort();
}

export function hasFreshExplicitDateSignal(
  value: string,
  timeWindowHours: number,
  now = new Date()
): boolean {
  return extractExplicitDateSignals(value, now).some((date) =>
    isWithinTimeWindow(date, timeWindowHours, now)
  );
}

export function hasFutureExplicitDateSignal(
  value: string,
  now = new Date()
): boolean {
  const nowTime = now.getTime();
  return extractExplicitDateSignals(value, now).some((date) => {
    const parsed = new Date(date).getTime();
    return !Number.isNaN(parsed) && parsed > nowTime;
  });
}

/**
 * 判断来源在时间窗口内是否有效。
 *
 * 规则：
 * 1. publishedAt 在窗口内 → 直接通过（正文中的旧日期仅作背景参考，不剔除）
 * 2. publishedAt 不在窗口内 → 检查正文是否包含窗口内的显式日期
 * 3. 都没有 → 不通过
 *
 * 之前的实现在 publishedAt 新鲜时仍要求正文日期也在窗口内，
 * 导致引用历史背景的新闻被错误剔除。
 */
export function isFreshByPublishedAtAndContentDate(
  publishedAt: string | undefined,
  content: string,
  timeWindowHours: number,
  now = new Date()
): boolean {
  // 发布时间在窗口内 → 直接通过
  if (isWithinTimeWindow(publishedAt, timeWindowHours, now)) {
    return true;
  }

  // 发布时间不可用或太老 → 以正文显式日期作为兜底
  const explicitDates = extractExplicitDateSignals(content, now);
  if (explicitDates.length === 0) {
    return false;
  }

  return explicitDates.some((date) =>
    isWithinTimeWindow(date, timeWindowHours, now)
  );
}

export function formatSearchWindowText(timeWindowHours: number, now = new Date()) {
  const since = getPublishedAfter(timeWindowHours, now);
  const dateText = since.toISOString().slice(0, 10);

  if (timeWindowHours === 24) {
    return `past 24 hours since ${dateText} 最近24小时`;
  }
  if (timeWindowHours === 48) {
    return `past 48 hours since ${dateText} 最近48小时`;
  }
  if (timeWindowHours === 72) {
    return `past 72 hours since ${dateText} 最近72小时`;
  }
  return `past 7 days since ${dateText} 最近7天`;
}

// ─── Time Range Filter ─────────────────────────────────────────────

/**
 * 返回当前北京时间 ISO 字符串。
 * 统一使用 Asia/Shanghai，不依赖服务器本地时区。
 */
export function getBeijingNowISO(): string {
  return formatBeijingISO(new Date());
}

/**
 * 将 timeRange 预设值转为小时数。
 */
export function timeRangeToHours(timeRange: TimeRangePreset): number {
  switch (timeRange) {
    case "24h":
      return 24;
    case "48h":
      return 48;
    case "7d":
      return 7 * 24;
    case "30d":
      return 30 * 24;
    default:
      return 168; // 兜底 7 天
  }
}

/**
 * 计算北京时间时间窗口的起止点。
 * 对于预设 timeRange，自动计算 startTime = nowBeijing - hours。
 * 对于 custom，使用调用方传入的 startTime / endTime。
 */
export function computeBeijingTimeWindow(
  timeRange: TimeRangePreset,
  startTime?: string | null,
  endTime?: string | null,
  now = new Date()
): { startTime: string; endTime: string; nowBeijing: string } {
  const nowBeijing = formatBeijingISO(now);

  if (timeRange === "custom" && startTime && endTime) {
    return { startTime, endTime, nowBeijing };
  }

  const hours = timeRangeToHours(timeRange);
  const cutoffMs = now.getTime() - hours * MS_PER_HOUR;
  const startBeijing = formatBeijingISO(new Date(cutoffMs));

  return { startTime: startBeijing, endTime: nowBeijing, nowBeijing };
}

/**
 * 时间过滤核心函数。
 *
 * 位于搜索完成之后、AI 分析之前。
 * 严格按北京时间过滤：仅保留 publishedAt 在 [startTime, endTime] 区间内的结果。
 * 无发布时间的条目直接剔除。
 *
 * @param items     搜索结果数组，每个元素必须包含 publishedAt / date / pubDate / time 之一
 * @param timeRange 时间范围预设
 * @param options   startTime / endTime（仅 custom 模式必需）
 */
export function filterByTimeRange<T extends HasOptionalPublishedAt>(
  items: T[],
  timeRange: TimeRangePreset,
  options: {
    startTime?: string | null;
    endTime?: string | null;
    now?: Date;
  } = {}
): TimeFilterResult<T> {
  const now = options.now ?? new Date();
  const { startTime, endTime, nowBeijing } = computeBeijingTimeWindow(
    timeRange,
    options.startTime,
    options.endTime,
    now
  );

  const startEpoch = parseToEpochMs(startTime);
  const endEpoch = parseToEpochMs(endTime);

  if (startEpoch === undefined || endEpoch === undefined) {
    // 时间窗口解析失败，安全放行全部结果
    return {
      results: items,
      excludedCount: 0,
      nowBeijing,
      startTime,
      endTime,
      timeZone: BEIJING_TIME_ZONE,
      timeRange
    };
  }

  const results: T[] = [];
  let excludedCount = 0;

  for (const item of items) {
    const publishedEpoch = extractPublishedEpochMs(item, now);
    if (
      publishedEpoch !== undefined &&
      publishedEpoch >= startEpoch &&
      publishedEpoch <= endEpoch
    ) {
      results.push(item);
    } else {
      excludedCount += 1;
    }
  }

  return {
    results,
    excludedCount,
    nowBeijing,
    startTime,
    endTime,
    timeZone: BEIJING_TIME_ZONE,
    timeRange
  };
}

// ─── Internal Helpers for Time Filter ──────────────────────────────

function formatBeijingISO(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BEIJING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).formatToParts(date);

  const byType: Record<string, string> = {};
  for (const part of parts) {
    byType[part.type] = part.value;
  }

  return `${byType.year}-${byType.month}-${byType.day}T${byType.hour}:${byType.minute}:${byType.second}+08:00`;
}

function parseToEpochMs(value: string): number | undefined {
  const direct = new Date(value).getTime();
  return Number.isNaN(direct) ? undefined : direct;
}

/**
 * 从搜索结果条目中提取发布时间（epoch ms）。
 * 优先级：publishedAt > date > pubDate > time
 * 无时区的纯日期按北京时间午夜解释。
 */
function extractPublishedEpochMs<T extends HasOptionalPublishedAt>(
  item: T,
  now: Date
): number | undefined {
  const raw = item.publishedAt ?? item.date ?? item.pubDate ?? item.time;
  if (!raw) return undefined;

  const text = raw.trim();
  if (!text) return undefined;

  // 1. 完整 ISO 时间戳（含时区）：2026-06-15T08:00:00Z / +08:00
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/.test(text)) {
    const parsed = new Date(text).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }

  // 2. 纯日期（无时间、无时区）→ 解释为北京时间 00:00
  const dateOnly = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    return beijingMidnightToEpoch(
      Number(dateOnly[1]),
      Number(dateOnly[2]),
      Number(dateOnly[3])
    );
  }

  // 3. 中文/数字日期：2026/06/15 或 2026年6月15日
  const cnDate = text.match(/^(\d{4})[年/-](\d{1,2})[月/-](\d{1,2})日?$/);
  if (cnDate) {
    return beijingMidnightToEpoch(
      Number(cnDate[1]),
      Number(cnDate[2]),
      Number(cnDate[3])
    );
  }

  // 4. 相对时间：2小时前、昨天 → 复用 parseRelativeDate
  const relative = parseRelativeDate(text, now);
  if (relative) return relative.getTime();

  // 5. 最后尝试通用 Date 解析
  const direct = new Date(text).getTime();
  if (!Number.isNaN(direct)) return direct;

  return undefined;
}

/**
 * 北京时间午夜 → epoch ms
 * 例如 2026-06-15 00:00+08:00 = UTC 2026-06-14T16:00:00Z
 */
function beijingMidnightToEpoch(year: number, month: number, day: number): number {
  const utcMidnight = Date.UTC(year, month - 1, day, 0, 0, 0);
  return utcMidnight - 8 * MS_PER_HOUR;
}

function parseRelativeDate(text: string, now: Date): Date | undefined {
  const lower = text.toLowerCase();

  if (/(刚刚|just now)/.test(lower)) {
    return now;
  }
  if (/(今天|today)/.test(lower)) {
    return now;
  }
  if (/(昨天|yesterday)/.test(lower)) {
    return new Date(now.getTime() - MS_PER_DAY);
  }

  const cnRelative = lower.match(/(\d+)\s*(分钟|小时|天|周|月)前/);
  if (cnRelative) {
    return subtractRelative(Number(cnRelative[1]), cnRelative[2], now);
  }

  const enRelative = lower.match(
    /(\d+)\s*(minute|minutes|hour|hours|day|days|week|weeks|month|months)\s+ago/
  );
  if (enRelative) {
    return subtractRelative(Number(enRelative[1]), enRelative[2], now);
  }

  return undefined;
}

function subtractRelative(amount: number, unit: string, now: Date) {
  if (unit.startsWith("minute") || unit === "分钟") {
    return new Date(now.getTime() - amount * MS_PER_MINUTE);
  }
  if (unit.startsWith("hour") || unit === "小时") {
    return new Date(now.getTime() - amount * MS_PER_HOUR);
  }
  if (unit.startsWith("day") || unit === "天") {
    return new Date(now.getTime() - amount * MS_PER_DAY);
  }
  if (unit.startsWith("week") || unit === "周") {
    return new Date(now.getTime() - amount * 7 * MS_PER_DAY);
  }
  return new Date(now.getTime() - amount * 30 * MS_PER_DAY);
}

function toIsoDate(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return undefined;
  }
  return date.toISOString();
}

function toIsoDateNearNow(month: number, day: number, now: Date) {
  const currentYear = getBeijingYear(now);
  const currentYearDate = toIsoDate(currentYear, month, day);
  if (!currentYearDate) {
    return undefined;
  }

  const parsed = new Date(currentYearDate);
  const tomorrow = new Date(now.getTime() + MS_PER_DAY);
  if (parsed.getTime() <= tomorrow.getTime()) {
    return currentYearDate;
  }

  return toIsoDate(currentYear - 1, month, day);
}
