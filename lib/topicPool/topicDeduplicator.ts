import type {
  TopicCandidate,
  TopicSource,
  TopicSourceTier
} from "@/lib/types/topicPool";

const tierRank: Record<TopicSourceTier, number> = {
  A_primary_official: 4,
  B_authoritative_original: 3,
  C_lead_only: 2,
  D_rejected: 1
};

export function deduplicateTopicCandidates(
  candidates: TopicCandidate[]
): TopicCandidate[] {
  const groups = new Map<string, TopicCandidate>();

  for (const candidate of candidates) {
    const key = normalizeClusterKey(candidate.eventClusterKey || candidate.headline);
    const current = groups.get(key);

    if (!current) {
      groups.set(key, {
        ...candidate,
        eventClusterKey: key,
        sources: sortSources(candidate.sources)
      });
      continue;
    }

    const mergedSources = sortSources(mergeSources(current.sources, candidate.sources));
    const stronger =
      candidate.topicScore.totalScore > current.topicScore.totalScore
        ? candidate
        : current;

    groups.set(key, {
      ...stronger,
      id: current.id,
      scanSessionId: current.scanSessionId,
      eventClusterKey: key,
      sources: mergedSources,
      bestSourceTier: pickBestTier(mergedSources),
      primarySourceId:
        mergedSources.find((source) => source.sourceTier === "A_primary_official")?.id ??
        mergedSources[0]?.id,
      riskWarnings: uniqueStrings([
        ...current.riskWarnings,
        ...candidate.riskWarnings
      ]),
      informationGaps: uniqueStrings([
        ...current.informationGaps,
        ...candidate.informationGaps
      ]),
      updatedAt: new Date().toISOString()
    });
  }

  return Array.from(groups.values()).sort(
    (a, b) => b.topicScore.totalScore - a.topicScore.totalScore
  );
}

export function normalizeClusterKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

function mergeSources(
  current: TopicSource[],
  next: TopicSource[]
): TopicSource[] {
  const seen = new Set<string>();
  const merged: TopicSource[] = [];

  for (const source of [...current, ...next]) {
    const key = source.url || source.id;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    merged.push(source);
  }

  return merged;
}

function sortSources(sources: TopicSource[]): TopicSource[] {
  return [...sources].sort((a, b) => {
    const tierDiff = tierRank[b.sourceTier] - tierRank[a.sourceTier];
    if (tierDiff !== 0) {
      return tierDiff;
    }
    return (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "");
  });
}

function pickBestTier(sources: TopicSource[]): TopicSourceTier {
  return sortSources(sources)[0]?.sourceTier ?? "C_lead_only";
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}
