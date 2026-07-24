import { createHash } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import type {
  HermesFeedbackPayload,
  HermesSyncResult,
  HermesSyncType
} from "@/lib/hermes/types";

export async function approveArticleVersion(params: {
  taskId: string;
  versionId: string;
  adoptionReason: string;
  styleTags: string[];
  editorFeedback: string[];
}) {
  const version = await prisma.articleVersion.findFirst({
    where: { id: params.versionId, taskId: params.taskId }
  });

  if (!version) {
    throw new Error("文章版本不存在。");
  }

  await prisma.$transaction([
    prisma.articleVersion.updateMany({
      where: { taskId: params.taskId },
      data: { isFinalApprovedVersion: false }
    }),
    prisma.articleVersion.update({
      where: { id: params.versionId },
      data: {
        isFinalApprovedVersion: true,
        approvedAt: new Date(),
        adoptionReason: params.adoptionReason
      }
    }),
    prisma.editorialTask.update({
      where: { id: params.taskId },
      data: {
        feedbackStatus: "accepted",
        editorFeedbackJson: JSON.stringify(params.editorFeedback),
        styleTagsJson: JSON.stringify(params.styleTags),
        updatedAt: new Date()
      }
    })
  ]);
}

export async function findSuccessfulHermesSync(params: {
  versionId: string;
  syncType: HermesSyncType;
  payloadHash: string;
}) {
  return prisma.hermesSyncRecord.findFirst({
    where: {
      versionId: params.versionId,
      syncType: params.syncType,
      payloadHash: params.payloadHash,
      status: "synced"
    }
  });
}

export async function createHermesSyncRecord(params: {
  taskId: string;
  versionId: string;
  syncType: HermesSyncType;
  payload: HermesFeedbackPayload;
  payloadHash: string;
}) {
  return prisma.hermesSyncRecord.create({
    data: {
      id: `hermes-sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      taskId: params.taskId,
      versionId: params.versionId,
      syncType: params.syncType,
      status: "syncing",
      payloadHash: params.payloadHash,
      requestSummaryJson: JSON.stringify(sanitizePayload(params.payload))
    }
  });
}

export async function completeHermesSyncRecord(params: {
  id: string;
  result: HermesSyncResult;
}) {
  const record = await prisma.hermesSyncRecord.findUniqueOrThrow({
    where: { id: params.id },
    select: { versionId: true }
  });

  await prisma.$transaction([
    prisma.hermesSyncRecord.update({
      where: { id: params.id },
      data: {
        status: params.result.status,
        responseSummaryJson: JSON.stringify(params.result),
        syncedAt: new Date(params.result.syncedAt)
      }
    }),
    prisma.articleVersion.update({
      where: { id: record.versionId },
      data: { hermesSyncStatus: params.result.status }
    })
  ]);
}

export async function failHermesSyncRecord(params: {
  id: string;
  errorMessage: string;
}) {
  await prisma.hermesSyncRecord.update({
    where: { id: params.id },
    data: {
      status: "failed",
      errorMessage: params.errorMessage
    }
  });
}

export async function getApprovedVersionForHermes(taskId: string, versionId: string) {
  return prisma.articleVersion.findFirst({
    where: {
      id: versionId,
      taskId,
      isFinalApprovedVersion: true
    }
  });
}

export function createHermesPayloadHash(payload: HermesFeedbackPayload) {
  return createHash("sha256")
    .update(JSON.stringify(sanitizePayload(payload)))
    .digest("hex");
}

function sanitizePayload(payload: HermesFeedbackPayload) {
  return {
    taskId: payload.taskId,
    versionId: payload.versionId,
    articleTitle: payload.articleTitle,
    articleType: payload.articleType,
    topicTags: payload.topicTags,
    styleTags: payload.styleTags,
    editorFeedback: payload.editorFeedback,
    adoptionReason: payload.adoptionReason,
    selectedExcerpt: payload.selectedExcerpt?.slice(0, 2000),
    syncType: payload.syncType
  };
}
