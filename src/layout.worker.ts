import { computeLayout } from './layout-engine';

self.addEventListener('message', async (event: MessageEvent) => {
  const payload = event.data;
  if (!payload || typeof payload !== 'object' || !('nodes' in payload)) return;
  const { id, ...input } = payload;
  try {
    self.postMessage({ id, ...(await computeLayout(input)) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
});
