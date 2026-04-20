import type { ComposedPromptPreview, PromptComposeSource } from "@ai-novel/shared/types/Writing-Assistant/prompting";
import { getRegisteredPromptAsset } from "../../../prompting/registry";
import { composePromptMeta } from "./composePromptMeta";
import { PromptBindingService } from "./PromptBindingService";
import { AgentRegistryService } from "../../agents/registry/AgentRegistryService";
import { toText } from "../../../services/novel/novelP0Utils";

function splitPromptAssetKey(assetKey: string): { id: string; version: string } | null {
  const atIndex = assetKey.lastIndexOf("@");
  if (atIndex <= 0 || atIndex >= assetKey.length - 1) {
    return null;
  }
  return {
    id: assetKey.slice(0, atIndex),
    version: assetKey.slice(atIndex + 1),
  };
}

function renderRegistryPromptAsText(assetKey: string, input: { workflowName?: string; nodeName?: string }): string | null {
  const parsed = splitPromptAssetKey(assetKey);
  if (!parsed) {
    return null;
  }
  const asset = getRegisteredPromptAsset(parsed.id, parsed.version);
  if (!asset) {
    return null;
  }
  try {
    const messages = asset.render(input, {
      blocks: [],
      selectedBlockIds: [],
      droppedBlockIds: [],
      summarizedBlockIds: [],
      estimatedInputTokens: 0,
    });
    return messages.map((message: { content: unknown }) => toText(message.content)).join("\n\n").trim();
  } catch {
    return null;
  }
}

export interface ComposePromptInput {
  workflowName?: string;
  nodeName?: string;
  executionPromptAssetKey?: string | null;
  agentId?: string | null;
  workflowNodeId?: string | null;
  projectId?: string | null;
  runtimeOverride?: string | null;
}

export class PromptCompositionService {
  constructor(
    private readonly bindingService = new PromptBindingService(),
    private readonly agentRegistryService = new AgentRegistryService(),
  ) {}

  async compose(input: ComposePromptInput): Promise<ComposedPromptPreview> {
    const sections: string[] = [];
    const sources: PromptComposeSource[] = [];

    if (input.executionPromptAssetKey?.trim()) {
      sections.push(`系统执行资产：${input.executionPromptAssetKey}`);
      sources.push({
        layer: "system",
        label: input.executionPromptAssetKey,
        scope: "registry",
        promptKey: input.executionPromptAssetKey,
        priority: 1000,
      });
    }

    if (input.agentId?.trim()) {
      const agent = await this.agentRegistryService.getById(input.agentId);
      if (agent.defaultPromptAssetKey?.trim()) {
        const rendered = renderRegistryPromptAsText(agent.defaultPromptAssetKey, {
          workflowName: input.workflowName,
          nodeName: input.nodeName,
        });
        if (rendered) {
          sections.push(rendered);
          sources.push({
            layer: "agent",
            label: agent.name,
            scope: "registry",
            promptKey: agent.defaultPromptAssetKey,
            version: splitPromptAssetKey(agent.defaultPromptAssetKey)?.version ?? null,
            priority: 900,
          });
        }
      }

      const agentBindings = await this.bindingService.getEnabledBindings("agent", agent.id);
      for (const binding of agentBindings) {
        sections.push(binding.templateContent);
        sources.push({
          layer: "agent",
          label: binding.templateName,
          scope: "binding",
          promptTemplateId: binding.promptTemplateId,
          promptKey: binding.templateKey ?? null,
          priority: binding.priority,
        });
      }
    }

    if (input.workflowNodeId?.trim()) {
      const nodeBindings = await this.bindingService.getEnabledBindings("workflow_node", input.workflowNodeId);
      for (const binding of nodeBindings) {
        sections.push(binding.templateContent);
        sources.push({
          layer: "workflow_node",
          label: binding.templateName,
          scope: "binding",
          promptTemplateId: binding.promptTemplateId,
          promptKey: binding.templateKey ?? null,
          priority: binding.priority,
        });
      }
    }

    if (input.projectId?.trim()) {
      const projectBindings = await this.bindingService.getEnabledBindings("project", input.projectId);
      for (const binding of projectBindings) {
        sections.push(binding.templateContent);
        sources.push({
          layer: "project",
          label: binding.templateName,
          scope: "binding",
          promptTemplateId: binding.promptTemplateId,
          promptKey: binding.templateKey ?? null,
          priority: binding.priority,
        });
      }
    }

    if (input.runtimeOverride?.trim()) {
      sections.push(input.runtimeOverride.trim());
      sources.push({
        layer: "runtime_override",
        label: "Runtime Override",
        scope: "runtime",
        priority: 10_000,
      });
    }

    return composePromptMeta(sections.filter(Boolean).join("\n\n"), sources);
  }
}
