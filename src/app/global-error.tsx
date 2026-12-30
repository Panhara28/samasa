"use client";

/** Clear the stored demo data, which is the usual cause when the whole app fails, and start over. */
function resetDemo() {
  try {
    localStorage.removeItem("cmdb-demo-db");
    localStorage.removeItem("cmdb-demo-session");
  } catch {
    // Storage blocked: reloading is still the best we can do.
  }
  // A full load, so the stores start again from the demo data.
  window.location.reload();
}

/** Shown when the root layout itself fails. It replaces the layout, so it carries its own styles. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const button = {
    padding: "8px 14px",
    borderRadius: 6,
    border: "1px solid #d4d4d8",
    background: "#fff",
    cursor: "pointer",
    font: "inherit",
  } as const;
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          color: "#18181b",
        }}
      >
        <title>Atlas CMDB: something went wrong</title>
        <main style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Atlas CMDB couldn&apos;t start</h1>
          <p style={{ margin: "0 0 20px", color: "#52525b" }}>
            Try again. If it keeps happening, reset the demo data. This clears only the demo data
            saved in this browser.
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button type="button" style={button} onClick={() => retry()}>
              Try again
            </button>
            <button
              type="button"
              style={{ ...button, background: "#18181b", color: "#fff", borderColor: "#18181b" }}
              onClick={resetDemo}
            >
              Reset demo data
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
