const noop = () => {};
const noopTracer = {
  startSpan: () => ({ end: noop, setAttribute: noop, setStatus: noop, recordException: noop, isRecording: () => false }),
  startActiveSpan: (_name, _opts, _ctx, fn) => { if (typeof _opts === 'function') return _opts({ end: noop, setAttribute: noop, setStatus: noop, recordException: noop, isRecording: () => false }); if (typeof _ctx === 'function') return _ctx({ end: noop, setAttribute: noop, setStatus: noop, recordException: noop, isRecording: () => false }); return fn({ end: noop, setAttribute: noop, setStatus: noop, recordException: noop, isRecording: () => false }); },
};
const noopTracerProvider = { getTracer: () => noopTracer };
module.exports = {
  trace: { getTracer: () => noopTracer, getActiveSpan: () => null, setSpan: (_ctx, _span) => _ctx, with: (_ctx, fn) => fn(), getTracerProvider: () => noopTracerProvider, setGlobalTracerProvider: noop },
  context: { active: () => ({}), with: (_ctx, fn) => fn(), bind: (_ctx, fn) => fn },
  propagation: { inject: noop, extract: (_ctx) => _ctx },
  SpanStatusCode: { UNSET: 0, OK: 1, ERROR: 2 },
  SpanKind: { INTERNAL: 0, SERVER: 1, CLIENT: 2, PRODUCER: 3, CONSUMER: 4 },
  diag: { createComponentLogger: () => ({ debug: noop, info: noop, warn: noop, error: noop }), debug: noop, info: noop, warn: noop, error: noop, verbose: noop },
};
