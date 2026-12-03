import { Command } from 'commander';
import { ConfigManager } from './core/config.js';
import { ReviewOrchestrator } from './core/review-orchestrator.js';
import * as fs from 'fs/promises';

const program = new Command();

program
  .name('ai-review')
  .description('AI-powered multi-agent code review system')
  .version('1.0.0');

program
  .command('init')
  .description('Create a default configuration file')
  .option('-o, --output <path>', 'Output path for config file')
  .action(async (options) => {
    const configManager = new ConfigManager(options.output);
    await configManager.createDefaultConfig(options.output);
    console.log(`✅ Created default config at ${options.output || '.ai-review.yml'}`);
  });

program
  .command('review <prNumber>')
  .description('Review a pull request')
  .option('-c, --config <path>', 'Path to config file')
  .option('-o, --output <path>', 'Output file for review results (JSON)')
  .option('--format <type>', 'Output format: json|markdown|github', 'markdown')
  .action(async (prNumber: string, options) => {
    const configManager = new ConfigManager(options.config);

    try {
      if (options.config) {
        await configManager.load();
      } else {
        await configManager.loadFromEnv();
      }

      const orchestrator = new ReviewOrchestrator(configManager);
      const result = await orchestrator.reviewPR(parseInt(prNumber, 10));

      const output = formatOutput(result, options.format);

      if (options.output) {
        await fs.writeFile(options.output, output, 'utf-8');
        console.log(`📄 Review saved to ${options.output}`);
      } else {
        console.log(output);
      }

      // Exit with error code if critical/high findings
      const hasCritical = result.findings.some(f => f.severity === 'critical');
      const hasHigh = result.findings.some(f => f.severity === 'high');

      if (hasCritical || hasHigh) {
        process.exit(1);
      }
    } catch (error) {
      console.error(`❌ Error: ${error}`);
      process.exit(1);
    }
  });

program
  .command('github-action')
  .description('Run as GitHub Action (reads from environment)')
  .action(async () => {
    const configManager = new ConfigManager();
    await configManager.loadFromEnv();

    const prNumber = parseInt(process.env.PR_NUMBER || '', 10);
    if (!prNumber) {
      console.error('❌ PR_NUMBER environment variable not set');
      process.exit(1);
    }

    const orchestrator = new ReviewOrchestrator(configManager);
    const result = await orchestrator.reviewPR(prNumber);

    // Output for GitHub Action
    const summary = formatForGitHubAction(result);
    console.log(summary);

    // Write to GITHUB_STEP_SUMMARY if available
    if (process.env.GITHUB_STEP_SUMMARY) {
      await fs.appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
    }

    // Set outputs
    if (process.env.GITHUB_OUTPUT) {
      const output = `has_critical=${result.findings.some(f => f.severity === 'critical')}\n`;
      await fs.appendFile(process.env.GITHUB_OUTPUT, output);
    }

    const hasCritical = result.findings.some(f => f.severity === 'critical');
    const hasHigh = result.findings.some(f => f.severity === 'high');

    if (hasCritical || hasHigh) {
      process.exit(1);
    }
  });

function formatOutput(result: any, format: string): string {
  switch (format) {
    case 'json':
      return JSON.stringify(result, null, 2);
    case 'markdown':
      return formatMarkdown(result);
    case 'github':
      return formatForGitHubAction(result);
    default:
      return formatMarkdown(result);
  }
}

function formatMarkdown(result: any): string {
  let md = `# Code Review Report for PR #${result.prNumber}\n\n`;
  md += `**Generated**: ${new Date(result.timestamp).toLocaleString()}\n\n`;
  md += `## Summary\n\n${result.summary}\n\n`;

  if (result.highlights && result.highlights.length > 0) {
    md += `## Highlights\n\n`;
    for (const highlight of result.highlights) {
      md += `- ${highlight}\n`;
    }
    md += `\n`;
  }

  md += `## Statistics\n\n`;
  md += `- **Total Findings**: ${result.stats.totalFindings}\n`;
  md += `- **Files Reviewed**: ${result.stats.filesReviewed}\n`;
  md += `- **Tokens Used**: ${result.stats.tokensUsed.toLocaleString()}\n`;
  md += `- **Duration**: ${(result.stats.durationMs / 1000).toFixed(1)}s\n\n`;

  md += `### By Severity\n\n`;
  for (const [severity, count] of Object.entries(result.stats.bySeverity)) {
    if ((count as number) > 0) {
      md += `- **${severity.charAt(0).toUpperCase() + severity.slice(1)}**: ${count}\n`;
    }
  }
  md += `\n`;

  md += `### By Category\n\n`;
  for (const [category, count] of Object.entries(result.stats.byCategory)) {
    md += `- **${category.charAt(0).toUpperCase() + category.slice(1)}**: ${count}\n`;
  }
  md += `\n`;

  if (result.findings.length > 0) {
    md += `## Findings\n\n`;

    // Group by file
    const byFile = new Map<string, any[]>();
    for (const finding of result.findings) {
      const arr = byFile.get(finding.file) || [];
      arr.push(finding);
      byFile.set(finding.file, arr);
    }

    for (const [file, findings] of byFile) {
      md += `### ${file}\n\n`;
      for (const finding of findings) {
        const severityEmoji = getSeverityEmoji(finding.severity);
        md += `#### ${severityEmoji} ${finding.title} (${finding.severity})\n\n`;
        md += `**Category**: ${finding.category}  \n`;
        if (finding.line) md += `**Line**: ${finding.line}  \n`;
        md += `**Confidence**: ${(finding.confidence * 100).toFixed(0)}%  \n\n`;
        md += `${finding.description}\n\n`;
        if (finding.suggestion) {
          md += `**Suggestion**: ${finding.suggestion}\n\n`;
        }
        if (finding.codeSnippet) {
          md += `\`\`\`\n${finding.codeSnippet}\n\`\`\`\n\n`;
        }
        md += `---\n\n`;
      }
    }
  } else {
    md += `## Findings\n\n✅ No issues found!\n`;
  }

  return md;
}

function formatForGitHubAction(result: any): string {
  let md = `## 🤖 AI Code Review for PR #${result.prNumber}\n\n`;
  md += `${result.summary}\n\n`;

  if (result.stats.totalFindings === 0) {
    md += `✅ **No issues found!** Great job!\n`;
    return md;
  }

  md += `### 📊 Summary\n\n`;
  md += `| Severity | Count |\n|----------|-------|\n`;
  for (const [severity, count] of Object.entries(result.stats.bySeverity)) {
    if ((count as number) > 0) {
      md += `| ${getSeverityEmoji(severity)} ${severity.charAt(0).toUpperCase() + severity.slice(1)} | ${count} |\n`;
    }
  }
  md += `\n`;

  // Top 10 findings
  md += `### 🔍 Top Findings\n\n`;
  const topFindings = result.findings.slice(0, 10);
  for (const finding of topFindings) {
    const severityEmoji = getSeverityEmoji(finding.severity);
    md += `- ${severityEmoji} **${finding.title}** in \`${finding.file}\`${finding.line ? ` (line ${finding.line})` : ''}\n`;
    if (finding.description.length > 100) {
      md += `  ${finding.description.substring(0, 100)}...\n`;
    } else {
      md += `  ${finding.description}\n`;
    }
  }

  if (result.findings.length > 10) {
    md += `\n... and ${result.findings.length - 10} more findings. View full report in workflow artifacts.\n`;
  }

  return md;
}

function getSeverityEmoji(severity: string): string {
  switch (severity) {
    case 'critical': return '🔴';
    case 'high': return '🟠';
    case 'medium': return '🟡';
    case 'low': return '🟢';
    case 'info': return '🔵';
    default: return '⚪';
  }
}

program.parse(process.argv);