import { useState } from 'react';
import { EVIDENCE_LABELS, UI, type Lang } from '../i18n.ts';

const metrics = new Set([
  'ratio', 'percentage', 'percent', 'lines', 'line_count', 'pr_number', 'source_pr',
  'rule', 'level', 'conflict', 'source_path', 'adaptation_level', 'applicability', 'success',
]);

function fieldLabel(key: string, lang: Lang): string {
  return EVIDENCE_LABELS[key]?.[lang] || key;
}

function scalar(value: unknown, lang: Lang, name = ''): string {
  const t = UI[lang];
  if (value == null) return '—';
  if (typeof value === 'boolean') return value ? t.boolYes : t.boolNo;
  if (typeof value === 'number') {
    if (name === 'ratio') return `${(value * 100).toFixed(1)}%`;
    if (name === 'percentage' || name === 'percent') return `${value.toFixed(1)}%`;
    return value.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US', { maximumFractionDigits: 2 });
  }
  return String(value);
}

function FilePath({ path }: { path: string }) {
  const split = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1;
  return (
    <code className="evidence-file" title={path}>
      <span>{path.slice(0, split)}</span>
      <b>{path.slice(split)}</b>
    </code>
  );
}

function DiffBlock({ text, lang }: { text: string; lang: Lang }) {
  const lines = text.split('\n').slice(0, 60);
  return (
    <pre className="evidence-diff">
      {lines.map((line, i) => {
        const cls = line.startsWith('+') && !line.startsWith('+++')
          ? 'diff-add'
          : line.startsWith('-') && !line.startsWith('---')
            ? 'diff-del'
            : line.startsWith('@@')
              ? 'diff-hunk'
              : undefined;
        return <span key={i} className={cls}>{line}{'\n'}</span>;
      })}
      {text.split('\n').length > 60 && <span className="diff-hunk">{UI[lang].truncatedDiff}</span>}
    </pre>
  );
}

function Symbols({ values, lang }: { values: unknown[]; lang: Lang }) {
  const [expanded, setExpanded] = useState(false);
  const t = UI[lang];
  return (
    <div className="evidence-symbols">
      {(expanded ? values : values.slice(0, 8)).map((value, i) =>
        typeof value === 'object' && value !== null ? (
          <Fields key={i} record={value as Record<string, unknown>} lang={lang} />
        ) : (
          <code key={i}>{scalar(value, lang)}</code>
        ),
      )}
      {values.length > 8 && (
        <button onClick={() => setExpanded(!expanded)}>
          {expanded ? t.collapseText : t.moreCount(values.length - 8)}
        </button>
      )}
    </div>
  );
}

function Value({ name, value, lang }: { name: string; value: unknown; lang: Lang }) {
  const t = UI[lang];
  if (Array.isArray(value)) {
    if (!value.length) return <span className="muted">{t.noneText}</span>;
    if (['symbols', 'shared_symbols', 'names', 'citations', 'adaptation_flags'].includes(name)) {
      return <Symbols values={value} lang={lang} />;
    }
    const isFileList = name === 'files' || name === 'conflict_files';
    return (
      <div className="evidence-stack">
        {value.slice(0, 16).map((item, i) =>
          isFileList && typeof item === 'string' ? (
            <FilePath key={i} path={item} />
          ) : (
            <Value key={i} name={isFileList ? 'file' : ''} value={item} lang={lang} />
          ),
        )}
        {value.length > 16 && <small>{t.truncatedRows(value.length - 16)}</small>}
      </div>
    );
  }
  if (typeof value === 'object' && value !== null) {
    return (
      <div className="evidence-nested">
        <Fields record={value as Record<string, unknown>} lang={lang} />
      </div>
    );
  }
  if (name === 'diff' && typeof value === 'string') return <DiffBlock text={value} lang={lang} />;
  if (['excerpt', 'text', 'quote', 'reason', 'rationale', 'explanation'].includes(name)) {
    return <blockquote>{scalar(value, lang)}</blockquote>;
  }
  if (['file', 'path'].includes(name) && typeof value === 'string') return <FilePath path={value} />;
  return <span className={name === 'symbol' ? 'code-value' : undefined}>{scalar(value, lang, name)}</span>;
}

function Fields({ record, lang }: { record: Record<string, unknown>; lang: Lang }) {
  const entries = Object.entries(record).filter(([, v]) => {
    if (v == null || v === '') return false;
    if (Array.isArray(v) && v.length === 0) return false;
    return true;
  });
  const badges = entries.filter(([key, value]) => metrics.has(key) && (value == null || typeof value !== 'object'));
  const rows = entries.filter(([key, value]) => !metrics.has(key) || (value !== null && typeof value === 'object'));
  return (
    <>
      {badges.length > 0 && (
        <div className="evidence-metrics">
          {badges.map(([key, value]) => (
            <span className="evidence-metric" key={key}>
              <small>{fieldLabel(key, lang)}</small>
              <b>{scalar(value, lang, key)}</b>
            </span>
          ))}
        </div>
      )}
      {rows.map(([key, value]) => (
        <div className="evidence-row" key={key}>
          <small>{fieldLabel(key, lang)}</small>
          <Value name={key} value={value} lang={lang} />
        </div>
      ))}
    </>
  );
}

function Evidence({ value, label, lang }: { value: unknown; label: string; lang: Lang }) {
  const items = Array.isArray(value) ? value : [value];
  const nonEmpty = items.filter(item => item != null && (typeof item !== 'object' || Object.keys(item as object).length > 0));
  if (!nonEmpty.length) return null;
  return (
    <section className="evidence-group">
      <h4>{label}</h4>
      {nonEmpty.map((item, i) => (
        <div className="evidence-card" key={i}>
          <Value name="" value={item} lang={lang} />
        </div>
      ))}
    </section>
  );
}

export default function EvidenceCards({ record, lang = 'zh' }: { record: Record<string, unknown>; lang?: Lang }) {
  const t = UI[lang];
  const groups: [string, string][] = [
    ['llm_judgments', t.evGroupLlm],
    ['code_evidence', t.evGroupCode],
    ['record_evidence', t.evGroupRecord],
    ['checks', t.evGroupChecks],
  ];
  return (
    <>
      {groups.map(([key, label]) =>
        record[key] != null ? <Evidence key={key} value={record[key]} label={label} lang={lang} /> : null,
      )}
    </>
  );
}
