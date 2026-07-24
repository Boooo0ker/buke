import type { SearchProvider } from "./types";
import { createDeepSeekSearchProvider } from "./deepseekProvider";
import { createMiniMaxSearchProvider } from "./minimaxProvider";
import { createPublicNewsProvider } from "./publicNewsProvider";
import { createTavilyProvider } from "./tavilyProvider";

export function getSearchProvider(): SearchProvider {
  const provider = process.env.SEARCH_PROVIDER ?? "auto";

  if (provider === "auto") {
    // 优先用免费的 Google News RSS（日期准确，无需 API Key）
    if (process.env.SEARCH_PROVIDER === undefined || process.env.SEARCH_PROVIDER === "auto") {
      return createPublicNewsProvider();
    }
  }

  if (provider === "public_news") {
    return createPublicNewsProvider();
  }

  if (provider === "minimax") {
    return createMiniMaxSearchProvider();
  }

  if (provider === "tavily") {
    return createTavilyProvider();
  }

  if (provider === "deepseek") {
    return createDeepSeekSearchProvider();
  }

  throw new Error(
    `不支持的搜索 Provider: ${provider}。当前支持 auto、minimax、tavily、public_news、deepseek。`
  );
}
