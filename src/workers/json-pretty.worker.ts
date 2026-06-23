/**
 * Web Worker: parses JSON off the main thread and returns pretty-printed string.
 * Called by ResponseBody.tsx when body > 100 KB and user clicks "Pretty Print" (D-24, RES-08).
 * One worker instance is reused per app lifetime — see getPrettyWorker() in ResponseBody.tsx.
 */
self.onmessage = (e: MessageEvent<{ id: string; text: string }>) => {
  try {
    const parsed = JSON.parse(e.data.text);
    const pretty = JSON.stringify(parsed, null, 2);
    self.postMessage({ id: e.data.id, result: pretty, error: null });
  } catch (err) {
    self.postMessage({ id: e.data.id, result: null, error: String(err) });
  }
};
