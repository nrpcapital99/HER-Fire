const sessions = new WeakMap();

export function preparePlanner(frame, options = {}) {
  let session = sessions.get(frame);
  if (session) {
    session.options = options;
    return;
  }
  const pending = new Map();
  session = { pending, options };
  sessions.set(frame, session);
  const receive = async (event) => {
    const source = frame.contentWindow;
    if (event.source !== source || event.origin !== "null" || event.data?.channel !== "her-planner") return;
    const { id, type, value, error } = event.data;
    if (type === "answer") {
      const request = pending.get(id);
      if (!request) return;
      pending.delete(id);
      clearTimeout(request.timer);
      if (error) request.reject(new Error(error));
      else request.resolve(value);
    }
    if (type === "pdf-done") session.options.onPrintChange?.(false);
    if (type === "pdf" && session.options.reservePdf) {
      session.options.onPrintChange?.(true);
      try {
        await session.options.reservePdf();
        source.postMessage({ channel: "her-suite", type: "pdf-result", id }, "*");
      } catch (failure) {
        session.options.onPrintChange?.(false);
        source.postMessage({ channel: "her-suite", type: "pdf-result", id, error: failure.message }, "*");
      }
    }
  };
  window.addEventListener("message", receive);
  const cleanup = new MutationObserver(() => {
    if (frame.isConnected) return;
    window.removeEventListener("message", receive);
    cleanup.disconnect();
  });
  cleanup.observe(document.body, { childList: true, subtree: true });
}

function request(frame, type, value) {
  const session = sessions.get(frame);
  if (!session || !frame.contentWindow) return Promise.reject(new Error("Planner is still loading."));
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      session.pending.delete(id);
      reject(new Error("The planner did not respond."));
    }, 5000);
    session.pending.set(id, { resolve, reject, timer });
    frame.contentWindow.postMessage({
      channel: "her-suite", id, type, value,
      editable: session.options.editable,
      advisorName: session.options.advisorName,
      gated: !!session.options.reservePdf,
    }, "*");
  });
}

export function captureClient(frame) {
  return request(frame, "capture");
}

export function loadClient(frame, data) {
  return request(frame, "load", data);
}
