import { Anthropic } from '@anthropic-ai/sdk';
import { AgentContext, AgentResult, Finding, Config } from './types.js';

export abstract class BaseAgent {
  protected client: Anthropic;
  protected config: Config;
  protected agentName: string;

  constructor(config: Config, agentName: string) {
    this.config = config;
    this.agentName = agentName;
    this.client = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
  }

  abstract getSystemPrompt(): string;
  abstract getUserPrompt(context: AgentContext): string;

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

      const findings = this.parseFindings(response.content[0].type === 'text' ? response.content[0].text : '');
      const tokensUsed = response.usage?.input_tokens + (response.usage?.output_tokens || 0) || 0;

      return {
        agentName: this.agentName,
        findings,
        metadata: {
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

  protected parseFindings(text: string): Finding[] {
    const findings: Finding[] = [];

    try {
      // Try to parse as JSON first
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map((f, i) => ({
          id: f.id || `${this.agentName}-${i}`,
          file: f.file || '',
          line: f.line,
          column: f.column,
          severity: f.severity || 'info',
          category: f.category || 'maintainability',
          title: f.title || 'Untitled finding',
          description: f.description || '',
          suggestion: f.suggestion,
          codeSnippet: f.codeSnippet,
          ruleId: f.ruleId,
          confidence: f.confidence || 0.8,
        }));
      }
    } catch {
      // Fall back to parsing structured text
    }

    // Parse structured text format
    const sections = text.split(/\n\s*\n/);
    for (const section of sections) {
      const finding = this.parseFindingSection(section);
      if (finding) {
        findings.push(finding);
      }
    }

    return findings;
  }

  private parseFindingSection(section: string): Finding | null {
    const lines = section.trim().split('\n');
    if (lines.length < 3) return null;

    const finding: Partial<Finding> = {
      id: `${this.agentName}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      confidence: 0.7,
    };

    for (const line of lines) {
      const [key, ...valueParts] = line.split(':');
      const value = valueParts.join(':').trim();

      switch (key.toLowerCase().trim()) {
        case 'file':
          finding.file = value;
          break;
        case 'line':
          finding.line = parseInt(value, 10);
          break;
        case 'severity':
          finding.severity = value as Finding['severity'];
          break;
        case 'category':
          finding.category = value as Finding['category'];
          break;
        case 'title':
          finding.title = value;
          break;
        case 'description':
          finding.description = value;
          break;
        case 'suggestion':
          finding.suggestion = value;
          break;
        case 'code':
          finding.codeSnippet = value;
          break;
        case 'rule':
          finding.ruleId = value;
          break;
        case 'confidence':
          finding.confidence = parseFloat(value);
          break;
      }
    }

    if (finding.file && finding.title && finding.description) {
      return finding as Finding;
    }

    return null;
  }
}