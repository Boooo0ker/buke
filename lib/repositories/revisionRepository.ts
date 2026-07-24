import { prisma } from "@/lib/db/prisma";
import {
  getArticleVersion,
  type ArticleVersionDetail
} from "@/lib/repositories/articleVersionRepository";

export type RevisionMessageInput = {
  role: "user" | "assistant" | "system";
  action:
    | "suggest"
    | "create_version"
    | "version_created"
    | "verification_result";
  content: string;
  metadata?: unknown;
  linkedArticleVersionId?: string;
};

export type RevisionThreadSummary = {
  id: string;
  taskId: string;
  baseVersionId: string;
  title: string;
  status: string;
  createdAt: string;
  updatedAt: string;
};

export type RevisionMessageItem = {
  id: string;
  role: string;
  action: string;
  content: string;
  metadata: unknown;
  linkedArticleVersionId: string | null;
  createdAt: string;
};

export type RevisionThreadDetail = RevisionThreadSummary & {
  baseVersion: ArticleVersionDetail | null;
  messages: RevisionMessageItem[];
  generatedVersions: ArticleVersionDetail[];
};

export async function createRevisionThread(
  taskId: string,
  baseVersionId: string
): Promise<RevisionThreadDetail> {
  const baseVersion = await getArticleVersion(baseVersionId);

  if (!baseVersion) {
    throw new Error("基础文章版本不存在。");
  }

  if (baseVersion.taskId !== taskId) {
    throw new Error("基础版本不属于当前文章，无法创建修改版本。");
  }

  const now = new Date();
  const thread = await prisma.revisionThread.create({
    data: {
      id: `revision-thread-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`,
      taskId,
      baseVersionId,
      title: `基于 V${baseVersion.versionNumber} 的对话修改`,
      status: "active",
      createdAt: now,
      updatedAt: now
    }
  });

  return {
    ...toThreadSummary(thread),
    baseVersion,
    messages: [],
    generatedVersions: []
  };
}

export async function getRevisionThread(
  threadId: string
): Promise<RevisionThreadDetail | null> {
  const thread = await prisma.revisionThread.findUnique({
    where: { id: threadId },
    include: {
      messages: { orderBy: { createdAt: "asc" } },
      generatedVersions: { orderBy: { versionNumber: "desc" } }
    }
  });

  if (!thread) {
    return null;
  }

  return {
    ...toThreadSummary(thread),
    baseVersion: await getArticleVersion(thread.baseVersionId),
    messages: thread.messages.map((message) => ({
      id: message.id,
      role: message.role,
      action: message.action,
      content: message.content,
      metadata: parseJson(message.metadataJson),
      linkedArticleVersionId: message.linkedArticleVersionId,
      createdAt: message.createdAt.toISOString()
    })),
    generatedVersions: thread.generatedVersions.map((version) => ({
      id: version.id,
      taskId: version.taskId,
      workflowRunId: version.workflowRunId,
      versionNumber: version.versionNumber,
      title: version.title,
      lead: version.lead,
      outline: parseStringArray(version.outlineJson),
      body: version.body,
      conclusion: version.conclusion,
      writingNotes: parseStringArray(version.writingNotesJson),
      factualWarnings: parseStringArray(version.factualWarningsJson),
      generatedBy: version.generatedBy,
      generationModel: version.generationModel,
      isCurrent: version.isCurrent,
      hermesContextUsed: version.hermesContextUsed,
      hermesSyncStatus: version.hermesSyncStatus,
      isFinalApprovedVersion: version.isFinalApprovedVersion,
      adoptionReason: version.adoptionReason,
      parentVersionId: version.parentVersionId,
      createdFrom: version.createdFrom,
      revisionThreadId: version.revisionThreadId,
      revisionInstruction: version.revisionInstruction,
      changeSummary: parseStringArray(version.changeSummaryJson),
      modifiedSections: parseStringArray(version.modifiedSectionsJson),
      verificationStatus: version.verificationStatus,
      riskLevel: version.riskLevel,
      createdAt: version.createdAt.toISOString()
    }))
  };
}

export async function listRevisionThreadsForVersion(
  versionId: string
): Promise<RevisionThreadSummary[]> {
  const threads = await prisma.revisionThread.findMany({
    where: { baseVersionId: versionId },
    orderBy: { updatedAt: "desc" }
  });

  return threads.map(toThreadSummary);
}

export async function saveRevisionMessage(
  threadId: string,
  message: RevisionMessageInput
): Promise<void> {
  await prisma.$transaction([
    prisma.revisionMessage.create({
      data: {
        id: `revision-message-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}`,
        threadId,
        role: message.role,
        action: message.action,
        content: message.content,
        metadataJson:
          message.metadata === undefined ? null : JSON.stringify(message.metadata),
        linkedArticleVersionId: message.linkedArticleVersionId ?? null
      }
    }),
    prisma.revisionThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() }
    })
  ]);
}

type ThreadRecord = {
  id: string;
  taskId: string;
  baseVersionId: string;
  title: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
};

function toThreadSummary(thread: ThreadRecord): RevisionThreadSummary {
  return {
    id: thread.id,
    taskId: thread.taskId,
    baseVersionId: thread.baseVersionId,
    title: thread.title,
    status: thread.status,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString()
  };
}

function parseJson(value: string | null): unknown {
  if (!value) {
    return null;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function parseStringArray(value: string): string[] {
  const parsed = parseJson(value);
  return Array.isArray(parsed)
    ? parsed.filter((item): item is string => typeof item === "string")
    : [];
}
