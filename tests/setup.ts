// Unit tests run in Node; provide the minimal `window` used by plugin code
// (window.setTimeout/clearTimeout/window.fetch) backed by the Node globals.
const g = globalThis as unknown as { window?: typeof globalThis };
if (!g.window) {
	g.window = globalThis;
}
