export function calculateSourceAgeHours(publishedAt: string, checkedAt: string) {
  const publishedTime = new Date(publishedAt).getTime();
  const checkedTime = new Date(checkedAt).getTime();

  if (Number.isNaN(publishedTime) || Number.isNaN(checkedTime)) {
    return Number.POSITIVE_INFINITY;
  }

  if (publishedTime > checkedTime) {
    return Number.POSITIVE_INFINITY;
  }

  return (checkedTime - publishedTime) / (60 * 60 * 1000);
}

export function isWithinCoreDataWindow(
  publishedAt: string,
  checkedAt: string,
  windowHours = 48
) {
  return calculateSourceAgeHours(publishedAt, checkedAt) <= windowHours;
}
