import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { PromptAsset } from "../../core/promptTypes";

export interface CreativeHubAssetNormalizePromptInput {
  assetType: string;
  targetNovelTitle?: string | null;
  currentBindingsSummary?: string | null;
  payloadJson: string;
}

export const creativeHubAssetNormalizePrompt: PromptAsset<
  CreativeHubAssetNormalizePromptInput,
  string,
  string
> = {
  id: "creative_hub.asset.normalize",
  version: "v1",
  taskType: "chat",
  mode: "text",
  language: "zh",
  contextPolicy: {
    maxTokensBudget: 6000,
  },
  render: (input) => [
    new SystemMessage([
      "你是小说项目里的创作资产整理助手。",
      "你的任务是把来自 Writing-Assistant 的候选资产整理成适合写回小说资产服务的中间稿。",
      "",
      "【任务边界】",
      "1. 不能把这份内容当成最终真源。",
      "2. 必须保留原始信息，不得擅自删掉关键信息。",
      "3. 输出应优先服务后续的人工确认与 apply service，而不是直接生成最终数据库写入语句。",
      "",
      "请输出一份清晰的整理稿，包含：资产摘要、建议目标对象、需人工确认项、规范化后的核心内容。",
    ].join("\n")),
    new HumanMessage([
      `资产类型：${input.assetType}`,
      `目标小说：${input.targetNovelTitle ?? "未绑定"}`,
      `当前绑定：${input.currentBindingsSummary ?? "无"}`,
      "",
      "【候选资产 payload】",
      input.payloadJson,
    ].join("\n")),
  ],
};
