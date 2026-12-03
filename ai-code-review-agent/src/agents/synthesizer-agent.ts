import { BaseAgent } from '../core/base-agent.js';
import { AgentContext, Config, Finding, AgentResult } from '../core/types.js';

export class SynthesizerAgent extends BaseAgent {
  constructor(config: Config) {
    super(config, 'synthesizer');
  }

  getSystemPrompt(): string {
    return `You are the Synthesizer Agent in a multi-agent code review system. Your job is to combine findings from all other agents, prioritize them, deduplicate, and generate a human-readable review summary.

Input: Findings from Context Agent (metadata), Bug Hunter, Style Agent, Performance Agent.

Your tasks:
1. **Deduplicate** - Merge findings that point to the same issue
2. **Prioritize** - Sort by severity (critical > high > medium > low > info), then by confidence
3. **Contextualize** - Add repository context to make findings actionable
4. **Summarize** - Generate an executive summary for the PR author
5. **Categorize** - Group by file, category, severity

Return a JSON object:
{
  "summary": "Executive summary (2-3 sentences)",
  "findings": [...deduplicated and prioritized findings...],
  "stats": {
    "totalFindings": 42,
    "bySeverity": { "critical": 1, "high": 3, "medium": 12, "low": 18, "info": 8 },
    "byCategory": { "bug": 5, "security": 2, "performance": 3, "style": 20, ... },
    "filesReviewed": 15
  },
  "highlights": [
    "Most critical issue: X in file Y",
    "Pattern detected: Z across N files"
  ]
}

Be concise but thorough. The summary should be readable by both developers and managers.`;
  }

  getUserPrompt(context: AgentContext): string {
    const { filePath, language } = context;
    const allFindings = context.metadata?.allFindings || [];
    const contextAnalysis = context.metadata?.contextAnalysis || {};

    return `## Pull Request Context
- **Description**: ${context.prContext?.description || 'No description'}

## Context Analysis (from Context Agent)
${JSON.stringify(contextAnalysis, null, 2)}

## All Agent Findings
${JSON.stringify(allFindings, null, 2)}

## Current File (for context)
- **Path**: ${filePath}
- **Language**: ${language}

Synthesize these findings into the final review output.`;
  }

  async synthesize(allResults: AgentResult[], prContext: any): Promise<{
    summary: string;
    findings: Finding[];
    stats: any;
    highlights: string[];
  }> {
    // Collect all findings
    const allFindings: Finding[] = [];
    let totalTokens = 0;
    let totalDuration = 0;

    for (const result of allResults) {
      allFindings.push(...result.findings);
      totalTokens += result.tokensUsed;
      totalDuration += result.durationMs;
    }

    // Deduplicate findings
    const deduplicated = this.deduplicateFindings(allFindings);

    // Sort by severity and confidence
    const prioritized = this.prioritizeFindings(deduplicated);

    // Generate stats
    const stats = this.generateStats(prioritized, allResults.length, totalTokens, totalDuration);

    // Generate highlights
    const highlights = this.generateHighlights(prioritized);

    // Generate summary using LLM
    const summary = await this.generateSummary(prContext, prioritized, stats);

    return { summary, findings: prioritized, stats, highlights };
  }

  private deduplicateFindings(findings: Finding[]): Finding[] {
    const seen = new Map<string, Finding>();

    for (const finding of findings) {
      const key = `${finding.file}:${finding.line || 0}:${finding.title.toLowerCase().replace(/\s+/g, '')}`;
      const existing = seen.get(key);

      if (!existing || finding.confidence > existing.confidence) {
        seen.set(key, finding);
      }
    }

    return Array.from(seen.values());
  }

  private prioritizeFindings(findings: Finding[]): Finding[] {
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

    return findings.sort((a, b) => {
      const severityDiff = severityOrder[a.severity] - severityOrder[b.severity];
      if (severityDiff !== 0) return severityDiff;
      return b.confidence - a.confidence;
    });
  }

  private generateStats(findings: Finding[], agentsRun: number, tokensUsed: number, durationMs: number) {
    const bySeverity: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    const byCategory: Record<string, number> = {};
    const filesReviewed = new Set<string>();

    for (const f of findings) {
      bySeverity[f.severity]++;
      byCategory[f.category] = (byCategory[f.category] || 0) + 1;
      filesReviewed.add(f.file);
    }

    return {
      totalFindings: findings.length,
      bySeverity,
      byCategory,
      filesReviewed: filesReviewed.size,
      tokensUsed,
      durationMs,
      agentsRun,
    };
  }

  private generateHighlights(findings: Finding[]): string[] {
    const highlights: string[] = [];

    const critical = findings.filter(f => f.severity === 'critical');
    if (critical.length > 0) {
      highlights.push(`${critical.length} critical issue${critical.length > 1 ? 's' : ''} requiring immediate attention`);
    }

    const high = findings.filter(f => f.severity === 'high');
    if (high.length > 0) {
      highlights.push(`${high.length} high-severity issue${high.length > 1 ? 's' : ''} found`);
    }

    // Find patterns across files
    const byFile = new Map<string, Finding[]>();
    for (const f of findings) {
      const arr = byFile.get(f.file) || [];
      arr.push(f);
      byFile.set(f.file, arr);
    }

    for (const [file, fileFindings] of byFile) {
      if (fileFindings.length >= 3) {
        highlights.push(`Multiple issues (${fileFindings.length}) in ${file} — consider refactoring`);
      }
    }

    return highlights.slice(0, 5);
  }

  private async generateSummary(_prContext: any, _findings: Finding[], stats: any): Promise<string> {
    const criticalCount = stats.bySeverity.critical;
    const highCount = stats.bySeverity.high;
    const totalFiles = stats.filesReviewed;

    if (criticalCount > 0) {
      return `⚠️ **This PR has ${criticalCount} critical issue${criticalCount > 1 ? 's' : ''}** that must be addressed before merging. ${highCount} high-severity issues also found across ${totalFiles} files.`;
    }

    if (highCount > 0) {
      return `⚠️ **${highCount} high-severity issue${highCount > 1 ? 's' : ''}** found across ${totalFiles} files. Review recommended before merging.`;
    }

    const mediumCount = stats.bySeverity.medium;
    if (mediumCount > 0) {
      return `✅ No critical/high issues. ${mediumCount} medium-severity suggestions across ${totalFiles} files for code quality improvement.`;
    }

    return `✅ **Clean review!** Only ${stats.bySeverity.low + stats.bySeverity.info} minor suggestions across ${totalFiles} files. Good to merge.`;
  }
}