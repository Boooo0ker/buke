import { agentOrder } from "@/lib/agents/agentMeta";
import {
  executeAgent,
  loadHermesContextIfNeeded,
  persistAgentCompletion
} from "@/lib/workflows/articleWorkflow";
import {
  createWorkflowRun,
  getTaskDetail,
  updateTaskSnapshot,
  updateWorkflowRun
} from "@/lib/repositories/editorialTaskRepository";
import type {
  AgentId,
  AgentRunRecord,
  ArticleTask,
  WorkflowStreamEvent
} from "@/lib/types/article";

type RetryAgentRequestBody = {
  agentId?: unknown;
};

const encoder = new TextEncoder();

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const detail = await getTaskDetail(id);

  if (!detail) {
    return Response.json({ error: "任务不存在" }, { status: 404 });
  }

  const body = (await request.json().catch(() => null)) as RetryAgentRequestBody | null;
  const agentId = body?.agentId as AgentId | undefined;

  if (!agentId || !isValidAgentId(agentId)) {
    return Response.json(
      { error: `无效的 agentId，必须是 ${agentOrder.join("、")} 之一` },
      { status: 400 }
    );
  }

  // 检查该 Agent 是否处于 failed 状态
  const agentRun = detail.task.agentRuns.find((run) => run.agentId === agentId);
  if (!agentRun || agentRun.status !== "failed") {
    return Response.json(
      { error: "只能重试处于 failed 状态的 Agent" },
      { status: 400 }
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      try {
        let task: ArticleTask = {
          ...detail.task,
          status: "running",
          workflowMode: "minimax_verified_draft" as const,
          generationMode: "formal" as const
        };
        const workflowMode = task.workflowMode;
        const passMode = "success" as const;
        const retryStartIndex = agentOrder.indexOf(agentId);
        const workflowRunId = await createWorkflowRun(id, task, passMode);

        task = {
          ...task,
          blockedReason: undefined,
          agentRuns: task.agentRuns.map((run) =>
            agentOrder.indexOf(run.agentId) >= retryStartIndex
              ? {
                  ...run,
                  status: "idle" as const,
                  startedAt: null,
                  finishedAt: null,
                  durationMs: null,
                  summary: "",
                  output: "",
                  errorMessage: null
                }
              : run
          )
        };

        for (const currentAgentId of agentOrder.slice(retryStartIndex)) {
          const startedAt = new Date().toISOString();
          task = updateAgentRun(task, currentAgentId, {
            status: "running",
            startedAt,
            finishedAt: null,
            durationMs: null,
            summary: "",
            output: "",
            errorMessage: null
          });

          await updateTaskSnapshot(task);
          await updateWorkflowRun(workflowRunId, task);
          controller.enqueue(
            encoder.encode(
              formatEvent({
                event: "agent_started",
                agentId: currentAgentId,
                task
              })
            )
          );

          try {
            if (currentAgentId === "editor" || currentAgentId === "writer") {
              task = await loadHermesContextIfNeeded(task);
            }

            const result = await executeAgent(
              currentAgentId,
              task,
              passMode,
              workflowMode
            );
            const finishedAt = new Date().toISOString();
            const durationMs = Math.max(
              1,
              new Date(finishedAt).getTime() - new Date(startedAt).getTime()
            );

            task = {
              ...task,
              ...result.taskPatch,
              updatedAt: finishedAt
            };
            task = updateAgentRun(task, currentAgentId, {
              status: result.status ?? "completed",
              finishedAt,
              durationMs,
              summary: result.summary,
              output: result.output,
              errorMessage: null
            });

            controller.enqueue(
              encoder.encode(
                formatEvent({
                  event: "agent_completed",
                  agentId: currentAgentId,
                  task
                })
              )
            );
            await persistAgentCompletion(workflowRunId, currentAgentId, task);

            if (task.status === "blocked") {
              await updateTaskSnapshot(task);
              await updateWorkflowRun(workflowRunId, task);
              controller.enqueue(
                encoder.encode(
                  formatEvent({
                    event: "workflow_blocked",
                    agentId: currentAgentId,
                    task,
                    message: task.blockedReason
                  })
                )
              );
              return;
            }
          } catch (error) {
            const finishedAt = new Date().toISOString();
            const message =
              error instanceof Error ? error.message : "重试执行失败";

            task = {
              ...task,
              status: "failed",
              updatedAt: finishedAt
            };
            task = updateAgentRun(task, currentAgentId, {
              status: "failed",
              finishedAt,
              durationMs:
                new Date(finishedAt).getTime() - new Date(startedAt).getTime(),
              summary: "重试后续流程失败，后续 Agent 已停止。",
              output: "",
              errorMessage: message
            });

            await persistAgentCompletion(workflowRunId, currentAgentId, task);
            await updateTaskSnapshot(task);
            await updateWorkflowRun(workflowRunId, task);
            controller.enqueue(
              encoder.encode(
                formatEvent({
                  event: "workflow_failed",
                  agentId: currentAgentId,
                  task,
                  message
                })
              )
            );
            return;
          }
        }

        await updateTaskSnapshot(task);
        await updateWorkflowRun(workflowRunId, task);
        controller.enqueue(
          encoder.encode(formatEvent({ event: "workflow_completed", task }))
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "重试执行失败";
        const failedTask = {
          ...detail.task,
          updatedAt: new Date().toISOString()
        };
        failedTask.agentRuns = failedTask.agentRuns.map((run) =>
          run.agentId === agentId
            ? {
                ...run,
                status: "failed" as const,
                finishedAt: new Date().toISOString(),
                errorMessage: message,
                summary: "重试执行失败。"
              }
            : run
        );

        // 保存失败状态到数据库
        await updateTaskSnapshot(failedTask);

        controller.enqueue(
          encoder.encode(
            formatEvent({ event: "workflow_failed", agentId, task: failedTask, message })
          )
        );
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}

function isValidAgentId(agentId: string): agentId is AgentId {
  return agentOrder.includes(agentId as AgentId);
}

function formatEvent(event: WorkflowStreamEvent) {
  return `${JSON.stringify(event)}\n`;
}

function updateAgentRun(
  task: ArticleTask,
  agentId: AgentId,
  patch: Partial<AgentRunRecord>
): ArticleTask {
  return {
    ...task,
    updatedAt: new Date().toISOString(),
    agentRuns: task.agentRuns.map((run) =>
      run.agentId === agentId ? { ...run, ...patch } : run
    )
  };
}
