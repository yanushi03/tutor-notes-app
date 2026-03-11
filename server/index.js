import express from "express";
import cors from "cors";
import multer from "multer";
import Anthropic from "@anthropic-ai/sdk";
import { Client } from "@notionhq/client";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const upload = multer({ dest: "uploads/" });

// ── Helper: extract title from a Notion page object
function getPageTitle(p) {
  const titleProp =
    p.properties?.title ||
    p.properties?.Name ||
    Object.values(p.properties || {}).find((v) => v.type === "title");
  return (
    titleProp?.title?.[0]?.plain_text ||
    p.properties?.Name?.title?.[0]?.plain_text ||
    p.child_page?.title ||
    "Untitled"
  );
}

// ── Helper: get child pages of a given page
async function getChildPages(notion, pageId) {
  const blocks = await notion.blocks.children.list({ block_id: pageId, page_size: 100 });
  return blocks.results
    .filter((b) => b.type === "child_page")
    .map((b) => ({ id: b.id, title: b.child_page?.title || "Untitled" }));
}

// ── Notion: fetch top-level pages
app.post("/api/notion/pages", async (req, res) => {
  const { notionToken } = req.body;
  if (!notionToken) return res.status(400).json({ error: "Notion token required" });
  try {
    const notion = new Client({ auth: notionToken });
    const response = await notion.search({
      filter: { property: "object", value: "page" },
      page_size: 100,
    });
    
    // Only show top-level pages (parent is the workspace, not another page)
    const topLevel = response.results.filter(
      (p) => p.parent?.type === "workspace"
    );

    const simplified = topLevel.map((p) => ({
      id: p.id,
      title: getPageTitle(p),
      url: p.url,
      created: p.created_time,
    }));
    res.json({ pages: simplified });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Notion: fetch children of a specific page
app.post("/api/notion/children", async (req, res) => {
  const { notionToken, pageId } = req.body;
  if (!notionToken || !pageId) return res.status(400).json({ error: "Token and pageId required" });
  try {
    const notion = new Client({ auth: notionToken });
    const children = await getChildPages(notion, pageId);
    res.json({ children });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Notion: fetch full content of selected pages
app.post("/api/notion/content", async (req, res) => {
  const { notionToken, pageIds } = req.body;
  if (!notionToken || !pageIds?.length)
    return res.status(400).json({ error: "Token and pageIds required" });
  try {
    const notion = new Client({ auth: notionToken });
    let allText = "";
    for (const pageId of pageIds) {
      const blocks = await notion.blocks.children.list({ block_id: pageId, page_size: 100 });
      const pageText = blocks.results
        .map((block) => extractBlockText(block))
        .filter(Boolean)
        .join("\n");
      allText += `\n\n--- Notion Page ---\n${pageText}`;
    }
    res.json({ content: allText });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function extractBlockText(block) {
  const type = block.type;
  const data = block[type];
  if (!data?.rich_text) return "";
  const text = data.rich_text.map((t) => t.plain_text).join("");
  if (type === "heading_1") return `\n# ${text}`;
  if (type === "heading_2") return `\n## ${text}`;
  if (type === "heading_3") return `\n### ${text}`;
  if (type === "bulleted_list_item") return `- ${text}`;
  if (type === "numbered_list_item") return `1. ${text}`;
  if (type === "code") return `\`\`\`\n${text}\n\`\`\``;
  return text;
}

// ── Clean garbled PDF text from column/table layouts
function cleanPdfText(raw) {
  const lines = raw.split("\n");
  const cleaned = [];

  for (let line of lines) {
    const trimmed = line.trim();

    // Skip lines that are purely decorative (dashes, underscores, equals)
    if (/^[\s\-_|=]{3,}$/.test(trimmed)) continue;

    // If the line has pipe characters (table cells), rejoin them cleanly
    const pipeCount = (trimmed.match(/\|/g) || []).length;
    if (pipeCount >= 2) {
      const cells = trimmed.split("|").map((s) => s.trim()).filter(Boolean);
      cleaned.push(cells.join(" — "));
      continue;
    }

    // Handle hyphenated word-breaks across lines
    if (cleaned.length > 0 && cleaned[cleaned.length - 1].endsWith("-")) {
      cleaned[cleaned.length - 1] = cleaned[cleaned.length - 1].slice(0, -1) + trimmed;
      continue;
    }

    cleaned.push(trimmed);
  }

  // Collapse multiple blank lines
  return cleaned.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ── File upload: extract text from PDF, DOCX, TXT
app.post("/api/upload", upload.array("files"), async (req, res) => {
  try {
    let combinedText = "";
    for (const file of req.files) {
      const ext = path.extname(file.originalname).toLowerCase();
      let text = "";
      if (ext === ".pdf") {
        const buffer = fs.readFileSync(file.path);
        const data = await pdfParse(buffer);
        text = cleanPdfText(data.text);
      } else if (ext === ".docx") {
        const buffer = fs.readFileSync(file.path);
        const result = await mammoth.extractRawText({ buffer });
        text = result.value;
      } else if (ext === ".txt") {
        text = fs.readFileSync(file.path, "utf-8");
      } else {
        text = `[Could not parse ${file.originalname} — supported: PDF, DOCX, TXT]`;
      }
      combinedText += `\n\n--- File: ${file.originalname} ---\n${text}`;
      fs.unlinkSync(file.path);
    }
    res.json({ content: combinedText });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Generate tutor notes via Claude
app.post("/api/generate", async (req, res) => {
  const { anthropicKey, notionContent, slideContent, style, subject } = req.body;

  if (!anthropicKey) return res.status(400).json({ error: "Anthropic API key required" });
  if (!notionContent && !slideContent)
    return res.status(400).json({ error: "No content provided" });

  const styleGuides = {
    concise: "Write concise bullet-point study notes. Be brief and punchy. Use short sentences and focus on key facts only.",
    detailed: "Write thorough, detailed notes with full explanations, real-world examples, and rich context for every concept. Write in clear paragraphs under each heading — not just bullets.",
    exam: "Format as exam prep: key terms with definitions, likely exam questions with model answers, and memory tricks/mnemonics.",
    feynman: "Use the Feynman technique: explain every concept as if teaching a curious 12-year-old. Use analogies, stories, and simple language. Avoid jargon or define it immediately.",
  };

  const prompt = `You are an expert university tutor and professional note-taker. Your job is to read raw source material — which may include garbled text from PDFs, slide bullets, or rough notes — and produce EXCEPTIONAL, clean, well-structured tutor notes.

${subject ? `Subject/Topic: ${subject}\n` : ""}
Note Style: ${styleGuides[style] || styleGuides.detailed}

CRITICAL INSTRUCTIONS:
- The source material below may contain garbled text from PDF column/table layouts (words split awkwardly, pipe characters, repeated fragments, broken sentences). Use your intelligence to reconstruct the intended meaning — do NOT just copy the mess verbatim.
- Synthesize ALL sources (Notion notes + slides + documents) into ONE coherent set of notes. Do not treat them separately or just list what each source said.
- Fill in context and explanations where the slides are thin — expand on concepts so a student reading your notes alone would fully understand the topic without the lecture.
- Use clear Markdown formatting: # for main sections, ## for subsections, **bold** for key terms, bullet points for lists.
- Be comprehensive, accurate, and genuinely helpful.

=== SOURCE MATERIALS ===
${notionContent ? `[NOTION NOTES]\n${notionContent}\n\n` : ""}
${slideContent ? `[LECTURE SLIDES / DOCUMENTS — may contain PDF extraction artifacts, reconstruct intelligently]\n${slideContent}\n\n` : ""}
=== END OF SOURCE MATERIALS ===

Produce the tutor notes now, structured as:
1. **Overview** — 3-4 sentences explaining what this topic is about and why it matters
2. **Main Sections** — one ## heading per major concept/topic, with thorough explanation, examples, and context under each. This should be the bulk of the notes.
3. **Key Takeaways** — the 6-8 most important points to remember, as bullet points
4. **Test Yourself** — 5 exam-style questions with full model answers

Make these notes so complete and clear that a student who missed every lecture could still be fully exam-ready from them alone.`;

  try {
    const anthropic = new Anthropic({ apiKey: anthropicKey });

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    const stream = anthropic.messages.stream({
      model: "claude-opus-4-5",
      max_tokens: 6000,
      messages: [{ role: "user", content: prompt }],
    });

    stream.on("text", (text) => {
      res.write(`data: ${JSON.stringify({ text })}\n\n`);
    });

    stream.on("finalMessage", () => {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    });

    stream.on("error", (err) => {
      res.write(`data: ${JSON.stringify({ error: err.message })}\n\n`);
      res.end();
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
