export const BEIJING_TIME_ZONE = "Asia/Shanghai";

export type BeijingTimeContext = {
  timeZone: typeof BEIJING_TIME_ZONE;
  currentDate: string;
  currentDateTime: string;
  isoInstant: string;
};

export function getBeijingTimeContext(date = new Date()): BeijingTimeContext {
  const parts = getBeijingDateParts(date);
  const currentDate = `${parts.year}-${parts.month}-${parts.day}`;

  return {
    timeZone: BEIJING_TIME_ZONE,
    currentDate,
    currentDateTime: `${currentDate} ${parts.hour}:${parts.minute}:${parts.second}`,
    isoInstant: date.toISOString()
  };
}

export function buildBeijingTimePromptBlock(date = new Date()) {
  const context = getBeijingTimeContext(date);

  return [
    "时间基准：",
    `currentTimeZone: ${context.timeZone}`,
    `currentDateBeijing: ${context.currentDate}`,
    `currentDateTimeBeijing: ${context.currentDateTime}`,
    `currentIsoInstant: ${context.isoInstant}`,
    "所有“今天、昨天、最近、当前、48小时内、发布时间是否未来”等相对时间判断，必须以北京时间和 currentDateBeijing 为准。"
  ].join("\n");
}

export function getBeijingYear(date = new Date()) {
  return Number(getBeijingDateParts(date).year);
}

function getBeijingDateParts(date: Date) {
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

  const byType = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return {
    year: byType.year,
    month: byType.month,
    day: byType.day,
    hour: byType.hour,
    minute: byType.minute,
    second: byType.second
  };
}
