# ✦ Tutor Notes App

Turn your Notion notes + lecture slides into beautiful AI-powered study notes using Claude AI.

---

## ✨ What it does

- 📓 **Connects to your Notion** — browse your pages and sub-pages, pick exactly what to include
- 📎 **Upload lecture slides** — supports PDF, DOCX, and TXT (intelligently cleans up messy PDF formatting)
- 🤖 **AI-powered synthesis** — combines all your sources into one clean, comprehensive set of tutor notes
- 4 note styles: **Detailed**, **Concise**, **Exam Prep**, and **Feynman Technique**
- Download your notes as a `.md` file

---

## 🖥 Prerequisites

Before you start, make sure you have:

- [Node.js](https://nodejs.org/) v18+ installed — check with `node --version`
- An [Anthropic API key](https://console.anthropic.com/) (see below)
- A [Notion Integration Token](https://www.notion.so/my-integrations) (see below)

---

## 🚀 Setup

### 1. Clone the repo

```bash
git clone https://github.com/YOUR-USERNAME/tutor-notes-app.git
cd tutor-notes-app
```

### 2. Run the backend

Open a terminal and run:

```bash
cd server
npm install
npm run dev
```

You should see: `Server running on http://localhost:3001`

### 3. Run the frontend

Open a **second terminal tab** and run:

```bash
cd client
npm install
npm run dev
```

Then open your browser at **http://localhost:3000** 🎉

---

## 🔑 Getting your API keys

### Anthropic API Key

The app uses Claude AI to generate your notes. The API is separate from a Claude.ai subscription and requires a small top-up.

1. Go to [console.anthropic.com](https://console.anthropic.com/)
2. Click **API Keys** → **Create Key**
3. Copy the key (starts with `sk-ant-`)
4. Go to **Billing** and add credits — **$5 is enough for 1000+ note generations** (the app uses the Haiku model which costs fractions of a cent per run)

### Notion Integration Token

1. Go to [notion.so/my-integrations](https://www.notion.so/my-integrations)
2. Click **New integration**
3. Give it any name (e.g. `tutor-app`), select your workspace, set type to **Internal**
4. Click **Save** and copy the token (starts with `ntn_` or `secret_`)
5. **Important:** For each Notion page you want to use, open it in Notion → click `...` (top right) → **Connections** → select your integration name

> You only need to do step 5 once per page. After that it's accessible every time.

---

## 🎯 How to use

1. Paste your **Anthropic key** and **Notion token** into the app
2. Click **Fetch My Pages** — your top-level Notion pages will appear
3. Click **▸** next to any page to expand and see its sub-pages (e.g. Week 1, Week 2)
4. **Check** the pages you want to include
5. Click **Import Pages** to load the content
6. Upload your **lecture slides** (PDF, DOCX, or TXT) — you can upload multiple files
7. Pick a **note style**:
   - 📚 **Detailed** — thorough notes with full explanations and examples
   - ⚡ **Concise** — short bullet-point summaries
   - 🎯 **Exam Prep** — key terms, definitions, Q&A, and memory tricks
   - 🧠 **Feynman** — everything explained simply, with analogies
8. Hit **Generate Tutor Notes** and watch them stream in live ✨
9. **Copy** or **Download** your notes as a `.md` file

---

## 📁 Project structure

```
tutor-app/
├── server/             ← Node.js Express backend
│   ├── index.js        ← API routes (Notion, file upload, Claude)
│   └── package.json
└── client/             ← React + Vite frontend
    ├── src/
    │   ├── App.jsx     ← Main UI
    │   └── main.jsx
    ├── index.html
    └── package.json
```

---

## 🛠 Customising

### Change the AI model
In `server/index.js`, find:
```js
model: "claude-haiku-4-5-20251001"
```
You can switch to `claude-sonnet-4-6` for higher quality notes (costs more), or keep Haiku for cheap fast generation.

### Edit the note styles
In `server/index.js`, find the `styleGuides` object and edit the prompts to match how you like to study.

---

## 💡 Tips

- Select multiple Notion pages (e.g. lecture notes + weekly readings) for richer, more complete notes
- PDFs with tables or columns get automatically cleaned up before being sent to AI
- The **Exam Prep** style generates mock questions with model answers — great for active recall
- Download as `.md` and paste straight into Notion or Obsidian
- Your API keys are **never stored** — they're entered in the UI each session and never written to any file

---

## ⚠️ Troubleshooting

**"Your credit balance is too low"** — Add credits at [console.anthropic.com](https://console.anthropic.com/) → Billing

**Notion pages not showing** — Make sure you connected your integration to each page via `...` → Connections in Notion

**PDF content looks garbled** — This is normal for slides with column layouts. The AI is instructed to reconstruct the meaning intelligently — the output notes will still be clean

**Server not starting** — Make sure you're running `npm run dev` from inside the `server/` folder, not the root
