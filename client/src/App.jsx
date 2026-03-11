import { useState, useRef, useEffect } from "react";

const API = "http://localhost:3001";

function renderMarkdown(md) {
  if (!md) return "";

  // Handle tables first (before line-by-line processing)
  md = md.replace(/((^\|.+\|\n?)+)/gm, (tableBlock) => {
    const rows = tableBlock.trim().split("\n").filter(Boolean);
    if (rows.length < 2) return tableBlock;

    const parseRow = (row) =>
      row.split("|").slice(1, -1).map((c) => c.trim());

    const isSeparator = (row) => /^[\s|:\-]+$/.test(row);

    let html = '<div class="md-table-wrap"><table class="md-table">';
    let headerDone = false;

    for (let i = 0; i < rows.length; i++) {
      if (isSeparator(rows[i])) { headerDone = true; continue; }
      const cells = parseRow(rows[i]);
      const tag = !headerDone ? "th" : "td";
      html += "<tr>" + cells.map((c) => `<${tag}>${c}</${tag}>`).join("") + "</tr>";
      if (!headerDone && i === 0 && !isSeparator(rows[1] || "")) headerDone = true;
    }

    html += "</table></div>";
    return html;
  });

  return md
    .replace(/^# (.+)$/gm, '<h1 class="md-h1">$1</h1>')
    .replace(/^## (.+)$/gm, '<h2 class="md-h2">$1</h2>')
    .replace(/^### (.+)$/gm, '<h3 class="md-h3">$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>")
    .replace(/`(.+?)`/g, '<code class="md-code">$1</code>')
    .replace(/^---$/gm, '<hr class="md-hr" />')
    .replace(/^[-•] (.+)$/gm, '<li class="md-li">$1</li>')
    .replace(/^\d+\. (.+)$/gm, '<li class="md-oli">$1</li>')
    .replace(/^(?!<[htlci]).+$/gm, (line) =>
      line.trim() ? `<p class="md-p">${line}</p>` : ""
    )
    .replace(/\n{3,}/g, "\n\n");
}

function StepBadge({ n, label, active, done }) {
  return (
    <div className={`step-badge ${active ? "active" : ""} ${done ? "done" : ""}`}>
      <div className="step-circle">{done ? "✓" : n}</div>
      <span>{label}</span>
    </div>
  );
}

// A single row in the page tree (top-level or child)
function PageRow({ page, depth, selected, onToggleSelect, onToggleExpand, expandState }) {
  const isExpanded = !!expandState;
  const isLoading = expandState === "loading";
  const children = Array.isArray(expandState) ? expandState : [];

  return (
    <>
      <div
        className={`page-item ${selected ? "selected" : ""}`}
        style={{ paddingLeft: 14 + depth * 20 }}
      >
        {/* Expand arrow */}
        <button
          className="expand-btn"
          onClick={(e) => { e.stopPropagation(); onToggleExpand(page); }}
          title="Show sub-pages"
        >
          {isLoading ? "⏳" : isExpanded ? "▾" : "▸"}
        </button>

        {/* Checkbox */}
        <div
          className="page-check"
          onClick={() => onToggleSelect(page.id)}
        >
          {selected ? "✓" : ""}
        </div>

        {/* Title */}
        <span
          style={{ flex: 1, cursor: "pointer" }}
          onClick={() => onToggleSelect(page.id)}
        >
          {page.title || "Untitled"}
        </span>

        {page.created && (
          <span className="page-date">
            {new Date(page.created).toLocaleDateString()}
          </span>
        )}
      </div>

      {/* Children */}
      {isExpanded && !isLoading && children.map((child) => (
        <div
          key={child.id}
          className={`page-item ${selected ? "" : ""}`}
          style={{ paddingLeft: 14 + (depth + 1) * 20, cursor: "pointer" }}
          onClick={() => onToggleSelect(child.id)}
        >
          <span style={{ width: 20, display: "inline-block" }} />
          <div className="page-check" style={{ marginRight: 10 }}>
            {/* selected state passed via prop below */}
          </div>
          <ChildRow
            child={child}
            depth={depth + 1}
            onToggleSelect={onToggleSelect}
          />
        </div>
      ))}
    </>
  );
}

function ChildRow({ child, onToggleSelect, selectedPages }) {
  // This is rendered inline above, keeping component minimal
  return null;
}

export default function App() {
  const [anthropicKey, setAnthropicKey] = useState("");
  const [notionToken, setNotionToken] = useState("");
  const [subject, setSubject] = useState("");
  const [style, setStyle] = useState("detailed");

  const [notionPages, setNotionPages] = useState([]);
  const [selectedPages, setSelectedPages] = useState([]);
  const [expandedPages, setExpandedPages] = useState({}); // { pageId: 'loading' | [{id,title}] }
  const [notionContent, setNotionContent] = useState("");
  const [notionLoading, setNotionLoading] = useState(false);
  const [notionError, setNotionError] = useState("");
  const [notionFetched, setNotionFetched] = useState(false);

  const [files, setFiles] = useState([]);
  const [slideContent, setSlideContent] = useState("");
  const [fileLoading, setFileLoading] = useState(false);
  const [filesUploaded, setFilesUploaded] = useState(false);

  const [output, setOutput] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const outputRef = useRef(null);
  const fileInputRef = useRef(null);

  const step1done = anthropicKey && notionToken;
  const step2done = notionFetched || filesUploaded;
  const step3done = generated;

  useEffect(() => {
    if (outputRef.current && generating) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [output, generating]);

  async function fetchNotionPages() {
    setNotionLoading(true);
    setNotionError("");
    try {
      const res = await fetch(`${API}/api/notion/pages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notionToken }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setNotionPages(data.pages);
    } catch (e) {
      setNotionError(e.message);
    } finally {
      setNotionLoading(false);
    }
  }

  async function toggleExpand(page) {
    if (expandedPages[page.id] !== undefined) {
      setExpandedPages((prev) => { const n = { ...prev }; delete n[page.id]; return n; });
      return;
    }
    setExpandedPages((prev) => ({ ...prev, [page.id]: "loading" }));
    try {
      const res = await fetch(`${API}/api/notion/children`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notionToken, pageId: page.id }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setExpandedPages((prev) => ({ ...prev, [page.id]: data.children }));
    } catch (e) {
      setExpandedPages((prev) => { const n = { ...prev }; delete n[page.id]; return n; });
      setNotionError(e.message);
    }
  }

  function toggleSelect(id) {
    setSelectedPages((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function fetchNotionContent() {
    if (!selectedPages.length) return;
    setNotionLoading(true);
    try {
      const res = await fetch(`${API}/api/notion/content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notionToken, pageIds: selectedPages }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setNotionContent(data.content);
      setNotionFetched(true);
    } catch (e) {
      setNotionError(e.message);
    } finally {
      setNotionLoading(false);
    }
  }

  async function uploadFiles(e) {
    const selected = Array.from(e.target.files);
    setFiles(selected);
    setFileLoading(true);
    const form = new FormData();
    selected.forEach((f) => form.append("files", f));
    try {
      const res = await fetch(`${API}/api/upload`, { method: "POST", body: form });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setSlideContent(data.content);
      setFilesUploaded(true);
    } catch (e) {
      alert("Upload error: " + e.message);
    } finally {
      setFileLoading(false);
    }
  }

  async function generate() {
    setGenerating(true);
    setOutput("");
    setGenerated(false);

    const res = await fetch(`${API}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anthropicKey, notionContent, slideContent, style, subject }),
    });

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const json = JSON.parse(line.slice(6));
          if (json.text) setOutput((p) => p + json.text);
          if (json.done) setGenerated(true);
          if (json.error) alert("Error: " + json.error);
        } catch {}
      }
    }
    setGenerating(false);
  }

  function copyNotes() { navigator.clipboard.writeText(output); }
  function downloadNotes() {
    const blob = new Blob([output], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tutor-notes-${subject || "study"}.md`;
    a.click();
  }

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Mono:wght@400;500&family=Lato:wght@300;400;700&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        :root {
          --ink: #1a1a2e; --paper: #f5f0e8; --cream: #ede8dc;
          --amber: #c8922a; --amber-light: #f0c464; --green: #3a7d44;
          --red: #b84040; --muted: #7a7060; --border: #c8bfaa;
          --shadow: rgba(26,26,46,0.12);
        }
        body {
          background: var(--paper); color: var(--ink);
          font-family: 'Lato', sans-serif; font-weight: 300; min-height: 100vh;
          background-image: radial-gradient(circle at 10% 20%, rgba(200,146,42,0.06) 0%, transparent 50%),
            radial-gradient(circle at 90% 80%, rgba(58,125,68,0.05) 0%, transparent 50%);
        }
        body::before {
          content: ''; position: fixed; inset: 0; pointer-events: none; z-index: 0;
          background-image: repeating-linear-gradient(0deg, transparent, transparent 27px,
            rgba(200,146,42,0.07) 27px, rgba(200,146,42,0.07) 28px);
        }
        .app { position: relative; z-index: 1; max-width: 860px; margin: 0 auto; padding: 48px 24px 80px; }
        .header { text-align: center; margin-bottom: 56px; }
        .header-eyebrow { font-family: 'DM Mono', monospace; font-size: 11px; letter-spacing: 4px; text-transform: uppercase; color: var(--amber); margin-bottom: 12px; }
        .header h1 { font-family: 'DM Serif Display', serif; font-size: clamp(36px, 6vw, 58px); line-height: 1.1; margin-bottom: 12px; }
        .header h1 em { font-style: italic; color: var(--amber); }
        .header p { color: var(--muted); font-size: 16px; line-height: 1.6; }
        .steps { display: flex; gap: 8px; margin-bottom: 40px; flex-wrap: wrap; }
        .step-badge { display: flex; align-items: center; gap: 8px; padding: 8px 16px 8px 8px; border-radius: 100px; border: 1.5px solid var(--border); background: white; font-size: 13px; color: var(--muted); transition: all 0.3s; }
        .step-badge.active { border-color: var(--amber); color: var(--amber); background: #fffaf0; }
        .step-badge.done { border-color: var(--green); color: var(--green); background: #f0fff4; }
        .step-circle { width: 24px; height: 24px; border-radius: 50%; background: var(--cream); display: flex; align-items: center; justify-content: center; font-family: 'DM Mono', monospace; font-size: 11px; font-weight: 500; }
        .step-badge.active .step-circle { background: var(--amber); color: white; }
        .step-badge.done .step-circle { background: var(--green); color: white; }
        .card { background: white; border: 1.5px solid var(--border); border-radius: 16px; padding: 28px 32px; margin-bottom: 20px; box-shadow: 0 2px 12px var(--shadow); }
        .card-title { font-family: 'DM Serif Display', serif; font-size: 20px; margin-bottom: 6px; display: flex; align-items: center; gap: 10px; }
        .card-sub { font-size: 13px; color: var(--muted); margin-bottom: 20px; line-height: 1.5; }
        label { display: block; font-size: 12px; font-family: 'DM Mono', monospace; letter-spacing: 1.5px; text-transform: uppercase; color: var(--muted); margin-bottom: 6px; }
        input[type="text"], input[type="password"], select { width: 100%; padding: 11px 14px; border: 1.5px solid var(--border); border-radius: 8px; background: var(--paper); font-family: 'DM Mono', monospace; font-size: 13px; color: var(--ink); outline: none; transition: border-color 0.2s; margin-bottom: 16px; }
        input:focus, select:focus { border-color: var(--amber); }
        .input-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        @media(max-width: 600px) { .input-row { grid-template-columns: 1fr; } }
        .btn { display: inline-flex; align-items: center; gap: 8px; padding: 11px 22px; border-radius: 8px; border: none; cursor: pointer; font-family: 'DM Mono', monospace; font-size: 13px; font-weight: 500; transition: all 0.2s; white-space: nowrap; }
        .btn-primary { background: var(--ink); color: var(--paper); }
        .btn-primary:hover { background: #2d2d4e; transform: translateY(-1px); }
        .btn-amber { background: var(--amber); color: white; }
        .btn-amber:hover { background: #b07820; transform: translateY(-1px); }
        .btn-outline { background: transparent; color: var(--ink); border: 1.5px solid var(--border); }
        .btn-outline:hover { border-color: var(--ink); }
        .btn:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }
        .btn-row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }

        /* Page tree */
        .pages-list { border: 1.5px solid var(--border); border-radius: 8px; overflow: hidden; margin: 12px 0; max-height: 260px; overflow-y: auto; }
        .page-item { display: flex; align-items: center; gap: 8px; padding: 9px 14px; border-bottom: 1px solid var(--cream); transition: background 0.15s; font-size: 14px; }
        .page-item:last-child { border-bottom: none; }
        .page-item:hover { background: var(--cream); }
        .page-item.selected { background: #fffaf0; }
        .expand-btn { background: none; border: none; cursor: pointer; font-size: 12px; color: var(--muted); padding: 2px 4px; border-radius: 4px; line-height: 1; flex-shrink: 0; transition: color 0.15s; }
        .expand-btn:hover { color: var(--amber); }
        .page-check { width: 18px; height: 18px; border-radius: 4px; border: 1.5px solid var(--border); display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: all 0.15s; font-size: 11px; cursor: pointer; }
        .page-item.selected .page-check { background: var(--amber); border-color: var(--amber); color: white; }
        .child-row { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border-bottom: 1px solid var(--cream); font-size: 13px; transition: background 0.15s; cursor: pointer; }
        .child-row:last-child { border-bottom: none; }
        .child-row:hover { background: var(--cream); }
        .child-row.selected { background: #fffaf0; }
        .child-row .page-check { width: 16px; height: 16px; border-radius: 3px; }
        .child-row.selected .page-check { background: var(--amber); border-color: var(--amber); color: white; }
        .page-date { font-family: 'DM Mono', monospace; font-size: 11px; color: var(--muted); margin-left: auto; flex-shrink: 0; }
        .indent-line { width: 1px; background: var(--border); height: 100%; margin-right: 6px; flex-shrink: 0; }

        .drop-area { border: 2px dashed var(--border); border-radius: 12px; padding: 32px; text-align: center; cursor: pointer; transition: all 0.2s; color: var(--muted); }
        .drop-area:hover { border-color: var(--amber); background: #fffaf0; color: var(--ink); }
        .drop-area .drop-icon { font-size: 32px; margin-bottom: 8px; }
        .drop-area p { font-size: 14px; }
        .drop-area small { font-family: 'DM Mono', monospace; font-size: 11px; }
        .file-chips { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
        .file-chip { background: var(--cream); border: 1px solid var(--border); border-radius: 100px; padding: 4px 12px; font-family: 'DM Mono', monospace; font-size: 12px; color: var(--green); }
        .style-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 16px; }
        @media(max-width: 500px) { .style-grid { grid-template-columns: 1fr; } }
        .style-card { border: 1.5px solid var(--border); border-radius: 10px; padding: 12px 14px; cursor: pointer; transition: all 0.15s; }
        .style-card:hover { border-color: var(--amber); }
        .style-card.selected { border-color: var(--amber); background: #fffaf0; }
        .style-card-title { font-weight: 700; font-size: 14px; margin-bottom: 2px; }
        .style-card-desc { font-size: 12px; color: var(--muted); }
        .generate-btn { width: 100%; padding: 18px; border-radius: 12px; background: var(--ink); color: var(--paper); border: none; font-family: 'DM Serif Display', serif; font-size: 22px; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 8px; }
        .generate-btn:hover:not(:disabled) { background: #2d2d4e; transform: translateY(-2px); box-shadow: 0 6px 20px var(--shadow); }
        .generate-btn:disabled { opacity: 0.4; cursor: not-allowed; }
        .output-card { background: white; border: 1.5px solid var(--border); border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px var(--shadow); margin-top: 24px; animation: slideUp 0.4s ease; }
        @keyframes slideUp { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        .output-header { background: var(--ink); color: var(--paper); padding: 16px 24px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; }
        .output-header h3 { font-family: 'DM Serif Display', serif; font-size: 18px; }
        .output-header .btn-outline { color: var(--paper); border-color: rgba(255,255,255,0.3); font-size: 12px; padding: 7px 14px; }
        .output-header .btn-outline:hover { border-color: var(--paper); }
        .output-body { padding: 32px; max-height: 600px; overflow-y: auto; line-height: 1.7; font-size: 15px; }
        .cursor-blink { display: inline-block; width: 2px; height: 1em; background: var(--amber); margin-left: 2px; animation: blink 1s step-end infinite; vertical-align: text-bottom; }
        @keyframes blink { 50% { opacity: 0; } }
        .md-h1 { font-family: 'DM Serif Display', serif; font-size: 26px; color: var(--ink); margin: 28px 0 12px; border-bottom: 2px solid var(--amber-light); padding-bottom: 6px; }
        .md-h2 { font-family: 'DM Serif Display', serif; font-size: 20px; color: var(--ink); margin: 22px 0 8px; }
        .md-h3 { font-family: 'Lato', sans-serif; font-weight: 700; font-size: 16px; color: var(--ink); margin: 16px 0 6px; }
        .md-p { margin-bottom: 10px; color: #2a2a3e; }
        .md-li { margin-left: 20px; margin-bottom: 4px; color: #2a2a3e; }
        .md-oli { margin-left: 20px; margin-bottom: 4px; color: #2a2a3e; }
        .md-code { background: var(--cream); border: 1px solid var(--border); border-radius: 4px; padding: 2px 6px; font-family: 'DM Mono', monospace; font-size: 13px; }
        .md-hr { border: none; border-top: 1.5px solid var(--cream); margin: 20px 0; }
        .tag { display: inline-block; padding: 3px 10px; border-radius: 100px; font-family: 'DM Mono', monospace; font-size: 11px; }
        .tag-green { background: #e8f5ea; color: var(--green); border: 1px solid #b5d8ba; }
        .tag-amber { background: #fff8e6; color: var(--amber); border: 1px solid #f0d090; }
        .spinner { display: inline-block; width: 14px; height: 14px; border: 2px solid rgba(255,255,255,0.3); border-top-color: white; border-radius: 50%; animation: spin 0.7s linear infinite; }
        @keyframes spin { to { transform: rotate(360deg); }}
        /* Table styles */
        .md-table-wrap {
          overflow-x: auto;
          margin: 16px 0;
          border-radius: 10px;
          border: 1.5px solid var(--border);
          box-shadow: 0 2px 8px var(--shadow);
        }
        .md-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 14px;
        }
        .md-table th {
          background: var(--ink);
          color: var(--paper);
          font-family: 'DM Mono', monospace;
          font-size: 12px;
          letter-spacing: 0.5px;
          padding: 10px 16px;
          text-align: left;
          font-weight: 500;
        }
        .md-table td {
          padding: 9px 16px;
          border-bottom: 1px solid var(--cream);
          color: #2a2a3e;
          line-height: 1.5;
        }
        .md-table tr:last-child td { border-bottom: none; }
        .md-table tr:nth-child(even) td { background: #faf7f2; }
        .md-table tr:hover td { background: #fff8e6; transition: background 0.15s; }
      `}</style>

      <div className="app">
        <div className="header">
          <div className="header-eyebrow">✦ AI Study Tool</div>
          <h1>Your Personal<br /><em>Tutor Notes</em></h1>
          <p>Connect Notion, upload your slides, and get beautifully synthesized study notes.</p>
        </div>

        <div className="steps">
          <StepBadge n={1} label="API Keys" active={!step1done} done={step1done} />
          <StepBadge n={2} label="Load Content" active={step1done && !step2done} done={step2done} />
          <StepBadge n={3} label="Generate" active={step2done && !step3done} done={step3done} />
        </div>

        {/* Step 1: Keys */}
        <div className="card">
          <div className="card-title"><span>🔑</span> API Keys & Settings</div>
          <div className="card-sub">Your keys stay in your browser and are never stored.</div>
          <div className="input-row">
            <div>
              <label>Anthropic API Key</label>
              <input type="password" placeholder="sk-ant-..." value={anthropicKey} onChange={(e) => setAnthropicKey(e.target.value)} />
            </div>
            <div>
              <label>Notion Integration Token</label>
              <input type="password" placeholder="ntn_..." value={notionToken} onChange={(e) => setNotionToken(e.target.value)} />
            </div>
          </div>
          <div>
            <label>Subject / Topic (optional)</label>
            <input type="text" placeholder="e.g. French — Week 1 & 2" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
        </div>

        {/* Step 2a: Notion */}
        <div className="card">
          <div className="card-title"><span>📓</span> Notion Notes</div>
          <div className="card-sub">
            Click <strong>▸</strong> to expand a page and see sub-pages. Check any pages you want included.{" "}
            <a href="https://www.notion.so/my-integrations" target="_blank" rel="noreferrer" style={{ color: "var(--amber)" }}>
              Get integration token →
            </a>
          </div>

          <div className="btn-row">
            <button className="btn btn-primary" onClick={fetchNotionPages} disabled={!notionToken || notionLoading}>
              {notionLoading ? <><span className="spinner" style={{ borderTopColor: "#ccc" }} /> Loading…</> : "🔍 Fetch My Pages"}
            </button>
          </div>

          {notionError && <p style={{ color: "var(--red)", fontSize: 13, marginTop: 10 }}>⚠ {notionError}</p>}

          {notionPages.length > 0 && (
            <>
              <div className="pages-list" style={{ marginTop: 16 }}>
                {notionPages.map((page) => {
                  const expanded = expandedPages[page.id];
                  const isLoading = expanded === "loading";
                  const children = Array.isArray(expanded) ? expanded : [];
                  const isParentSelected = selectedPages.includes(page.id);

                  return (
                    <div key={page.id}>
                      {/* Parent row */}
                      <div className={`page-item ${isParentSelected ? "selected" : ""}`}>
                        <button className="expand-btn" onClick={() => toggleExpand(page)}>
                          {isLoading ? "⏳" : expanded !== undefined ? "▾" : "▸"}
                        </button>
                        <div className="page-check" onClick={() => toggleSelect(page.id)}>
                          {isParentSelected ? "✓" : ""}
                        </div>
                        <span style={{ flex: 1, cursor: "pointer" }} onClick={() => toggleSelect(page.id)}>
                          {page.title || "Untitled"}
                        </span>
                        {page.created && (
                          <span className="page-date">{new Date(page.created).toLocaleDateString()}</span>
                        )}
                      </div>

                      {/* Child rows */}
                      {Array.isArray(expanded) && children.map((child) => {
                        const isChildSelected = selectedPages.includes(child.id);
                        return (
                          <div
                            key={child.id}
                            className={`child-row ${isChildSelected ? "selected" : ""}`}
                            style={{ paddingLeft: 46 }}
                            onClick={() => toggleSelect(child.id)}
                          >
                            <span style={{ color: "var(--border)", marginRight: 6, fontSize: 16 }}>└</span>
                            <div className="page-check" style={{ width: 16, height: 16, borderRadius: 3, marginRight: 8 }}>
                              {isChildSelected ? "✓" : ""}
                            </div>
                            <span>{child.title || "Untitled"}</span>
                          </div>
                        );
                      })}

                      {isLoading && (
                        <div style={{ paddingLeft: 46, padding: "8px 14px 8px 46px", fontSize: 12, color: "var(--muted)" }}>
                          Loading sub-pages…
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="btn-row" style={{ marginTop: 12 }}>
                <button className="btn btn-amber" onClick={fetchNotionContent} disabled={!selectedPages.length || notionLoading}>
                  {notionLoading ? "Importing…" : `Import ${selectedPages.length} Page${selectedPages.length !== 1 ? "s" : ""}`}
                </button>
                {notionFetched && <span className="tag tag-green">✓ Notion imported</span>}
                {selectedPages.length > 0 && !notionFetched && (
                  <span className="tag tag-amber">{selectedPages.length} selected</span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Step 2b: Slides */}
        <div className="card">
          <div className="card-title"><span>📎</span> Upload Slides & Docs</div>
          <div className="card-sub">Upload lecture slides or any documents. Supports PDF, DOCX, TXT.</div>
          <div className="drop-area" onClick={() => fileInputRef.current.click()}>
            <div className="drop-icon">📂</div>
            <p>Click to upload files</p>
            <small>PDF · DOCX · TXT</small>
          </div>
          <input ref={fileInputRef} type="file" multiple accept=".pdf,.docx,.txt" style={{ display: "none" }} onChange={uploadFiles} />
          {fileLoading && <p style={{ marginTop: 10, color: "var(--muted)", fontSize: 13 }}>⏳ Extracting text…</p>}
          {files.length > 0 && (
            <div className="file-chips">
              {files.map((f) => <span key={f.name} className="file-chip">📄 {f.name}</span>)}
              {filesUploaded && <span className="tag tag-green">✓ Parsed</span>}
            </div>
          )}
        </div>

        {/* Step 3: Style */}
        <div className="card">
          <div className="card-title"><span>✨</span> Note Style</div>
          <div className="card-sub">How do you want your tutor notes formatted?</div>
          <div className="style-grid">
            {[
              { id: "detailed", label: "📚 Detailed", desc: "Thorough with context & examples" },
              { id: "concise", label: "⚡ Concise", desc: "Bullet-point quick reference" },
              { id: "exam", label: "🎯 Exam Prep", desc: "Key terms, Q&A, memory aids" },
              { id: "feynman", label: "🧠 Feynman", desc: "Explain like I'm 12, with analogies" },
            ].map((s) => (
              <div key={s.id} className={`style-card ${style === s.id ? "selected" : ""}`} onClick={() => setStyle(s.id)}>
                <div className="style-card-title">{s.label}</div>
                <div className="style-card-desc">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>

        <button className="generate-btn" onClick={generate} disabled={generating || !anthropicKey || (!notionContent && !slideContent)}>
          {generating ? <><span className="spinner" /> Generating your notes…</> : <><span>✦</span> Generate Tutor Notes</>}
        </button>

        {(output || generating) && (
          <div className="output-card">
            <div className="output-header">
              <h3>📖 Your Tutor Notes {subject && `— ${subject}`}</h3>
              {generated && (
                <div className="btn-row">
                  <button className="btn btn-outline" onClick={copyNotes}>📋 Copy</button>
                  <button className="btn btn-outline" onClick={downloadNotes}>⬇ Download .md</button>
                </div>
              )}
            </div>
            <div
              className="output-body"
              ref={outputRef}
              dangerouslySetInnerHTML={{
                __html: renderMarkdown(output) + (generating ? '<span class="cursor-blink"></span>' : ""),
              }}
            />
          </div>
        )}
      </div>
    </>
  );
}
