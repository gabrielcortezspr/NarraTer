// The OS the app runs on, read from the webview (WebView2 on Windows,
// WebKitGTK on Linux). Only for what the terminal itself needs to know.

export const isWindows = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent);

/** Windows build number xterm needs to handle ConPTY's reflow (any 10/11 build ≥ 18309 works). */
export const WINDOWS_BUILD = 19045;
