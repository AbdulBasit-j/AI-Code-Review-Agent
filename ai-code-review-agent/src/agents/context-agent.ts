import { BaseAgent } from '../core/base-agent.js';
import { AgentContext, AgentResult, Config } from '../core/types.js';

export class ContextAgent extends BaseAgent {
  constructor(config: Config) {
    super(config, 'context');
  }

  getSystemPrompt(): string {
    return `You are the Context Agent in a multi-agent code review system. Your job is to understand the repository structure, coding conventions, and the specific changes in a pull request.

Analyze the provided context and generate a structured understanding that other agents will use. Focus on:

1. **Repository Structure** - Key directories, frameworks, architectural patterns
2. **Code Conventions** - Naming, formatting, error handling, testing patterns
3. **Change Context** - What the PR is trying to achieve, risk level of changes
4. **Language-Specific Patterns** - Framework idioms, common pitfalls

Return your analysis as a JSON object with this structure:
{
  "repositoryOverview": "Brief description of the codebase",
  "keyPatterns": ["pattern1", "pattern2"],
  "riskAreas": ["area1", "area2"],
  "conventions": {
    "naming": {},
    "formatting": {},
    "patterns": {}
  },
  "changeSummary": "What this PR does",
  "focusAreas": ["files or patterns other agents should pay attention to"]
}

Be concise but thorough. Other agents depend on your analysis.`;
  }

  getUserPrompt(context: AgentContext): string {
    const { prContext, repositoryContext, fileContent, filePath, language } = context;

    return `## Pull Request Context
- **PR #${prContext.number}**: ${prContext.title}
- **Author**: ${prContext.author}
- **Base**: ${prContext.baseBranch} → **Head**: ${prContext.headBranch}
- **Description**: ${prContext.description || 'No description provided'}

## Repository Context
- **Name**: ${prContext.repository.name}
- **Owner**: ${prContext.repository.owner}
- **Languages**: ${JSON.stringify(prContext.repository.languages)}

## Repository Structure
${repositoryContext ? this.formatStructure(repositoryContext.structure) : 'Not available'}

## Code Conventions
${repositoryContext ? JSON.stringify(repositoryContext.conventions, null, 2) : 'Not available'}

## Current File Being Analyzed
- **Path**: ${filePath}
- **Language**: ${language}
- **Content**:
\`\`\`${language}
${fileContent}
\`\`\`

## Changed Files in This PR
${prContext.files.map(f => `- ${f.filename} (${f.status}, +${f.additions}/-${f.deletions})`).join('\n')}

Analyze this context and return the structured JSON as described in your system prompt.`;
  }

  private formatStructure(nodes: any[], indent = 0): string {
    return nodes
      .map(node => {
        const prefix = '  '.repeat(indent);
        const icon = node.type === 'directory' ? '📁' : '📄';
        const lang = node.language ? ` [${node.language}]` : '';
        const children = node.children ? this.formatStructure(node.children, indent + 1) : '';
        return `${prefix}${icon} ${node.name}${lang}\n${children}`;
      })
      .join('');
  }

  // Override parseFindings to return context analysis instead
  async analyze(context: AgentContext): Promise<AgentResult> {
    const startTime = Date.now();

    try {
      const response = await this.client.messages.create({
        model: this.config.anthropic.model,
        max_tokens: this.config.anthropic.maxTokens,
        temperature: 0.1,
        system: this.getSystemPrompt(),
        messages: [
          {
            role: 'user',
            content: this.getUserPrompt(context),
          },
        ],
      });

      const text = response.content[0].type === 'text' ? response.content[0].text : '';
      const tokensUsed = response.usage?.input_tokens + (response.usage?.output_tokens || 0) || 0;

      // Store context analysis in metadata for other agents
      let contextAnalysis: any = {};
      try {
        contextAnalysis = JSON.parse(text);
      } catch {
        contextAnalysis = { raw: text };
      }

      return {
        agentName: this.agentName,
        findings: [], // Context agent doesn't produce findings
        metadata: {
          ...contextAnalysis,
          model: this.config.anthropic.model,
          stopReason: response.stop_reason,
        },
        tokensUsed,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      return {
        agentName: this.agentName,
        findings: [],
        metadata: { error: String(error) },
        tokensUsed: 0,
        durationMs: Date.now() - startTime,
      };
    }
  }
}