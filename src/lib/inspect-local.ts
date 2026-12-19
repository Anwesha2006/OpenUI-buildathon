// Keep development offline. Console exposes local OpenUI diagnostics instead of a CDN widget.
if (process.env.NODE_ENV === "development")
  Reflect.set(globalThis, Symbol.for("openui.devtools.autoMount"), true);
export {};
