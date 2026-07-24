import { agentMetas } from "@/lib/agents/agentMeta";
import type { AgentRunRecord } from "@/lib/types/article";
import { AgentCard } from "./AgentCard";

type WorkflowStatusProps = {
  agentRuns: AgentRunRecord[];
  expandedAgentId: string | null;
  onToggleAgent: (agentId: string) => void;
  onRetryAgent?: (agentId: string) => void;
  retryingAgentId?: string | null;
};

export function WorkflowStatus({
  agentRuns,
  expandedAgentId,
  onToggleAgent,
  onRetryAgent,
  retryingAgentId
}: WorkflowStatusProps) {
  return (
    <aside className="border-l border-line bg-white px-6 py-7">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-signal">Agent Pipeline</p>
          <h2 className="mt-2 text-xl font-semibold">Agent 流程状态</h2>
        </div>
        <div className="h-3 w-3 rounded-full bg-mint shadow-[0_0_0_6px_rgba(16,185,129,0.16)]" />
      </div>

      <div className="mt-8 space-y-4">
        {agentMetas.map((meta) => {
          const run = agentRuns.find((item) => item.agentId === meta.id);

          if (!run) {
            return null;
          }

          return (
            <AgentCard
              key={meta.id}
              meta={meta}
              run={run}
              expanded={expandedAgentId === meta.id}
              onToggle={() => onToggleAgent(meta.id)}
              onRetry={onRetryAgent}
              isRetrying={retryingAgentId === meta.id}
            />
          );
        })}
      </div>
    </aside>
  );
}
