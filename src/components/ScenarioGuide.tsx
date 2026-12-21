import { useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { SCENARIO_GROUPS, SCENARIO_GUIDE, SCOPE_PREMISE } from '../scenario-guide.ts';
import { format, sceneColor, type ScopeKey } from '../types.ts';
import { UI, scenarioName, type Lang } from '../i18n.ts';

interface Props {
  scope: ScopeKey;
  lang: Lang;
  /** Graph count per scenario code in the current snapshot. */
  counts: Record<string, number>;
  /** Snapshot-supplied scenario names, used when a code is missing from the built-in table. */
  names?: Record<string, string>;
}

// Opens each tier hub by stating what its scenarios are and why they are worth learning from, before
// any repository is listed. The premise paragraph is the claim shared by every scenario in the tier;
// each card then separates the two kinds of significance the register is built around — what the
// scenario demands of a long-horizon task, and what it asks memory to write and to recall.
const STORE = 'dev-atlas-guide';

// The scenario palette is tuned for light backgrounds, so it is handed to CSS as a variable and the
// dark theme lifts it there (color-mix) instead of being tinted per element here.
const accent = (color: string) => ({ '--sc': color }) as CSSProperties;

export default function ScenarioGuide({ scope, lang, counts, names }: Props) {
  const t = UI[lang];
  // Open by default: the register is the introduction to the tier. Switching tiers remounts this
  // component, so the reader's choice is kept across hubs rather than reverting on every hop.
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(STORE) !== 'collapsed'; } catch { return true; }
  });
  const toggle = () => setOpen(v => {
    try { localStorage.setItem(STORE, v ? 'collapsed' : 'open'); } catch { /* ignore */ }
    return !v;
  });
  const groups = SCENARIO_GROUPS[scope];

  return (
    <section className={`scenario-guide guide-${scope}`} data-testid={`scenario-guide-${scope}`}>
      <div className="guide-head">
        <div>
          <h2>{t.guideTitle}</h2>
          <p className="guide-premise">{SCOPE_PREMISE[scope][lang]}</p>
        </div>
        <button
          className="guide-toggle"
          aria-expanded={open}
          aria-controls={`guide-body-${scope}`}
          onClick={toggle}
        >
          {open ? t.guideCollapse : t.guideExpand}
          {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {open && (
        <div className="guide-body" id={`guide-body-${scope}`}>
          {groups.map(group => (
            <div className="guide-group" key={group.key}>
              {/* The group label sits in a left margin so the cards read as a register rather than a stack. */}
              <div className="guide-group-head" style={accent(sceneColor(group.codes[0]))}>
                <span className="guide-group-key">{group.key}</span>
                <h3>{group[lang].name}</h3>
                <p>{group[lang].note}</p>
              </div>

              <div className="guide-cards">
                {group.codes.map(code => {
                  const entry = SCENARIO_GUIDE[code]?.[lang];
                  if (!entry) return null;
                  return (
                    <article className="guide-card" key={code} style={accent(sceneColor(code))}>
                      <header className="guide-card-head">
                        <span className="guide-code">{code}</span>
                        <span className="guide-hair" />
                        <span className="guide-count">{format(counts[code] || 0)}</span>
                      </header>
                      <h4 className="guide-name">{scenarioName(code, lang, names)}</h4>

                      <p className="guide-def">{entry.def}</p>

                      <div className="guide-horizon">
                        <span className="guide-aspect-label">{t.guideHorizon}</span>
                        <p>{entry.horizon}</p>
                      </div>

                      <div className="guide-memory">
                        <span className="guide-memory-tag">{t.guideMemory}</span>
                        <dl aria-label={t.guideMemory}>
                          <dt>{t.guideWrite}</dt>
                          <dd>{entry.write}</dd>
                          <dt>{t.guideRecall}</dt>
                          <dd>{entry.recall}</dd>
                        </dl>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
