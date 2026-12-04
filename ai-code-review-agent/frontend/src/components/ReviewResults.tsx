import { useState, useMemo } from 'react';
import { FileText, X, ChevronDown, ChevronUp, Download, Copy, AlertTriangle, Shield, Zap, Palette, Bug, Search } from 'lucide-react';
import { Button } from './ui/Button';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';
import type { ReviewResponse, Finding } from '../types';
import { clsx } from 'clsx';

const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const;
const SEVERITY_COLORS = {
  critical: 'badge-critical',
  high: 'badge-high',
  medium: 'badge-medium',
  low: 'badge-low',
  info: 'badge-info',
};

const SEVERITY_ICONS = {
  critical: AlertTriangle,
  high: Shield,
  medium: Zap,
  low: Palette,
  info: Bug,
};

export function ReviewResults({ result, onClose }: { result: ReviewResponse; onClose?: () => void }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
  const [expandedFiles, setExpandedFiles] = useState<Record<string, boolean>>({});

  const filteredFindings = useMemo(() => {
    return result.findings.filter((finding) => {
      const matchesSearch =
        finding.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        finding.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        finding.file.toLowerCase().includes(searchQuery.toLowerCase()) ||
        finding.codeSnippet?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesSeverity = severityFilter.length === 0 || severityFilter.includes(finding.severity);
      const matchesCategory = categoryFilter.length === 0 || categoryFilter.includes(finding.category);

      return matchesSearch && matchesSeverity && matchesCategory;
    });
  }, [result.findings, searchQuery, severityFilter, categoryFilter]);

  const findingsByFile = useMemo(() => {
    const grouped: Record<string, Finding[]> = {};
    for (const finding of filteredFindings) {
      if (!grouped[finding.file]) grouped[finding.file] = [];
      grouped[finding.file].push(finding);
    }
    return grouped;
  }, [filteredFindings]);

  const severities = useMemo(
    () => [...new Set(result.findings.map((f) => f.severity))].sort((a, b) => SEVERITY_ORDER.indexOf(a) - SEVERITY_ORDER.indexOf(b)),
    [result.findings]
  );

  const categories = useMemo(
    () => [...new Set(result.findings.map((f) => f.category))].sort(),
    [result.findings]
  );

  const toggleSeverity = (severity: string) => {
    setSeverityFilter((prev) => (prev.includes(severity) ? prev.filter((s) => s !== severity) : [...prev, severity]));
  };

  const toggleCategory = (category: string) => {
    setCategoryFilter((prev) => (prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]));
  };

  const toggleFile = (file: string) => {
    setExpandedFiles((prev) => ({ ...prev, [file]: !prev[file] }));
  };

  const copyFinding = (finding: Finding) => {
    const text = `## ${finding.title} (${finding.severity})\n**File:** ${finding.file}${finding.line ? `:${finding.line}` : ''}\n**Category:** ${finding.category}\n\n${finding.description}\n\n${finding.suggestion ? `**Suggestion:** ${finding.suggestion}` : ''}`;
    navigator.clipboard.writeText(text);
  };

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Review Results</h2>
          <p className="text-slate-500 dark:text-slate-400 mt-1">
            PR #{result.prNumber} • {result.stats.totalFindings} findings across {result.stats.filesReviewed} files
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={onClose}>
            <X className="w-4 h-4" />
            Close
          </Button>
          <Button variant="ghost">
            <Download className="w-4 h-4" />
            Export JSON
          </Button>
        </div>
      </div>

      <Card variant="outlined" padding="md">
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search findings by title, description, file, or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input pl-10"
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div>
              <label className="label">Severity</label>
              <div className="flex flex-wrap gap-2">
                {severities.map((severity) => (
                  <button
                    key={severity}
                    onClick={() => toggleSeverity(severity)}
                    className={clsx(
                      'badge px-3 py-1.5 transition-all',
                      severityFilter.includes(severity)
                        ? `${SEVERITY_COLORS[severity as keyof typeof SEVERITY_COLORS]} ring-2 ring-offset-2`
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                    )}
                  >
                    {severity.charAt(0).toUpperCase() + severity.slice(1)}
                    <span className="ml-1">{result.stats.bySeverity[severity] || 0}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="label">Category</label>
              <div className="flex flex-wrap gap-2">
                {categories.map((category) => (
                  <button
                    key={category}
                    onClick={() => toggleCategory(category)}
                    className={clsx(
                      'badge px-3 py-1.5 transition-all',
                      categoryFilter.includes(category)
                        ? 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-400 ring-2 ring-primary-500 ring-offset-2'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                    )}
                  >
                    {category.charAt(0).toUpperCase() + category.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Card>

      <div className="mt-6 space-y-4">
        {Object.entries(findingsByFile).length === 0 ? (
          <Card variant="default" padding="lg" className="text-center">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
              <svg className="w-8 h-8 text-green-600 dark:text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">No matching findings</h3>
            <p className="text-slate-500 dark:text-slate-400 mt-1">Try adjusting your filters or search query</p>
          </Card>
        ) : (
          Object.entries(findingsByFile).map(([file, findings]) => {
            const isExpanded = expandedFiles[file] ?? true;
            const fileSeverities = [...new Set(findings.map((f) => f.severity))].sort(
              (a, b) => SEVERITY_ORDER.indexOf(a) - SEVERITY_ORDER.indexOf(b)
            );

            return (
              <Card key={file} variant="outlined" padding="none" className="overflow-hidden">
                <div
                  className="p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 flex items-center justify-between"
                  onClick={() => toggleFile(file)}
                >
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    <FileText className="w-5 h-5 text-slate-400" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{file}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {findings.length} finding{findings.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {fileSeverities.map((severity) => (
                      <Badge key={severity} variant={severity as any} size="sm">
                        {severity.charAt(0).toUpperCase() + severity.slice(1)}
                      </Badge>
                    ))}
                    <span className="text-sm text-slate-500 dark:text-slate-400 px-2">
                      {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-slate-200 dark:border-slate-700 divide-y divide-slate-200 dark:divide-slate-700">
                    {findings.map((finding) => (
                      <FindingCard
                        key={finding.id}
                        finding={finding}
                        onCopy={() => copyFinding(finding)}
                        onSelect={setSelectedFinding}
                      />
                    ))}
                  </div>
                )}
              </Card>
            );
          })
        )}
      </div>

      {selectedFinding && (
        <FindingModal finding={selectedFinding} onClose={() => setSelectedFinding(null)} onCopy={() => copyFinding(selectedFinding)} />
      )}
    </div>
  );
}

function FindingCard({ finding, onCopy, onSelect }: { finding: Finding; onCopy: () => void; onSelect: (f: Finding) => void }) {
  const SeverityIcon = SEVERITY_ICONS[finding.severity];

  return (
    <div className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
      <div className="flex items-start gap-3">
        <div className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ backgroundColor: `var(--severity-${finding.severity}-bg, #fef2f2)` }}>
          <SeverityIcon className="w-4 h-4" style={{ color: `var(--severity-${finding.severity}-fg, #dc2626)` }}/>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-medium text-slate-900 dark:text-slate-100">{finding.title}</h4>
            <Badge variant={finding.severity as any} size="sm">
              {finding.severity}
            </Badge>
            <Badge variant="default" size="sm">{finding.category}</Badge>
            {finding.line && (
              <span className="text-xs text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                Line {finding.line}
              </span>
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {(finding.confidence * 100).toFixed(0)}% confidence
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">{finding.description}</p>
          {finding.suggestion && (
            <p className="text-sm text-primary-600 dark:text-primary-400 mt-2 font-medium">
              💡 {finding.suggestion}
            </p>
          )}
          {finding.codeSnippet && (
            <div className="mt-2 relative">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">Code snippet</span>
                <Button variant="ghost" size="sm" onClick={onCopy}>
                  <Copy className="w-3 h-3" />
                </Button>
              </div>
              <pre className="bg-slate-900 dark:bg-slate-950 rounded-lg p-3 overflow-x-auto text-sm text-slate-100 max-h-40">
                <code>{finding.codeSnippet}</code>
              </pre>
            </div>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => onSelect(finding)} className="flex-shrink-0">
          View Details
        </Button>
      </div>
    </div>
  );
}

function FindingModal({ finding, onClose, onCopy }: { finding: Finding; onClose: () => void; onCopy: () => void }) {
  const SeverityIcon = SEVERITY_ICONS[finding.severity];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-fade-in">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-hidden bg-white dark:bg-slate-800 rounded-xl shadow-2xl animate-slide-up">
        <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex items-start justify-between">
          <div className="flex items-center gap-4 flex-1">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: `var(--severity-${finding.severity}-bg, #fef2f2)` }}>
              <SeverityIcon className="w-5 h-5" style={{ color: `var(--severity-${finding.severity}-fg, #dc2626)` }}/>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{finding.title}</h3>
                <Badge variant={finding.severity as any}>{finding.severity}</Badge>
                <Badge variant="default">{finding.category}</Badge>
                {finding.line && (
                  <span className="text-xs text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                    Line {finding.line}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{finding.file}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="w-4 h-4" />
          </Button>
        </div>

        <div className="p-6 overflow-y-auto max-h-[60vh] space-y-6">
          <div>
            <h4 className="font-medium text-slate-900 dark:text-slate-100 mb-2">Description</h4>
            <p className="text-slate-600 dark:text-slate-300">{finding.description}</p>
          </div>

          {finding.suggestion && (
            <div className="bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 rounded-lg p-4">
              <h4 className="font-medium text-primary-900 dark:text-primary-100 mb-2 flex items-center gap-2">
                <Zap className="w-4 h-4" />
                Suggestion
              </h4>
              <p className="text-primary-700 dark:text-primary-300">{finding.suggestion}</p>
            </div>
          )}

          {finding.codeSnippet && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-medium text-slate-900 dark:text-slate-100">Code Snippet</h4>
                <Button variant="ghost" size="sm" onClick={onCopy}>
                  <Copy className="w-3 h-3" />
                  Copy
                </Button>
              </div>
              <pre className="bg-slate-900 dark:bg-slate-950 rounded-lg p-4 overflow-x-auto text-sm text-slate-100 max-h-60">
                <code>{finding.codeSnippet}</code>
              </pre>
            </div>
          )}

          <div className="pt-4 border-t border-slate-200 dark:border-slate-700 flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
            <span>Confidence: {(finding.confidence * 100).toFixed(0)}%</span>
            {finding.ruleId && <span>Rule: {finding.ruleId}</span>}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}