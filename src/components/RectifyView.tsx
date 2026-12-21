import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { getJson } from '../graph.ts';
import { UI, type Lang } from '../i18n.ts';
import type { RectifyIndex } from '../rectify.ts';
import RectifyOverview from './RectifyOverview';
import RectifyBench from './RectifyBench';

interface Props {
  lang: Lang;
  bench: string;
  onBench: (slug: string) => void;
  onError: (message: string) => void;
}

/**
 * Loads the audit index once and routes between the overview and one benchmark. The payload is a
 * static file under the frontend root, so this section works against the same server as the graph
 * viewer with no extra API.
 */
export default function RectifyView({ lang, bench, onBench, onError }: Props) {
  const t = UI[lang].rx;
  const [index, setIndex] = useState<RectifyIndex | null>(null);

  useEffect(() => {
    let cancelled = false;
    getJson<RectifyIndex>('./rectify/index.json')
      .then(value => { if (!cancelled) setIndex(value); })
      .catch(e => { if (!cancelled) onError(String(e)); });
    return () => { cancelled = true; };
  }, [onError]);

  if (!index) {
    return (
      <main className="dashboard rx-dashboard" data-testid="rectify-loading">
        <p className="rx-empty"><LoaderCircle className="spin" size={14} /> {t.loading}</p>
      </main>
    );
  }
  if (bench) {
    // Keyed on the slug so moving between benchmarks remounts and starts at the top of the page.
    return <RectifyBench key={bench} index={index} slug={bench} lang={lang} onBack={() => onBench('')} onError={onError} />;
  }
  return <RectifyOverview data={index} lang={lang} onBench={onBench} />;
}
