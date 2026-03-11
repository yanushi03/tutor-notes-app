# ✦ Tutor Notes App

Turn your Notion notes + lecture slides into beautiful AI-powered study notes.

---

## 🚀 Setup (5 minutes)

### Prerequisites
- [Node.js](https://nodejs.org/) v18+ installed
- An [Anthropic API key](https://console.anthropic.com/)
- A [Notion Integration Token](https://www.notion.so/my-integrations)

---

### Step 1 — Install & run the backend

```bash
cd server
npm install
npm run dev
```

You should see: `✅ Server running on http://localhost:3001`

---

### Step 2 — Install & run the frontend (new terminal tab)

```bash
cd client
npm install
npm run dev
```

Open your browser at: **http://localhost:3000**

---

## 🔑 Getting your API keys

### Anthropic API Key (need to pay $5 to get extra credits)
1. Go to https://console.anthropic.com/
2. Click "API Keys" → "Create Key"
3. Copy the key (starts with `sk-ant-`)

### Notion Integration Token
1. Go to https://www.notion.so/my-integrations
2. Click "New integration" → give it a name
3. Copy the "Internal Integration Token" (starts with `secret_`)
4. **Important**: Go to each Notion page you want to use → click "..." → "Connect to" → select your integration

---

## 🎯 How to use

1. Paste your **Anthropic key** and **Notion token** in the app
2. Click **"Fetch My Pages"** → select the notes you want
3. Upload your **lecture slides** (PDF, DOCX, or TXT)
4. Pick a **note style** (Detailed / Concise / Exam Prep / Feynman)
5. Hit **Generate** and watch your tutor notes appear ✨

---

## 📁 Project structure

```
tutor-app/
├── server/         ← Node.js Express backend
│   ├── index.js    ← API routes (Notion, file upload, Claude)
│   └── package.json
└── client/         ← React frontend
    ├── src/
    │   ├── App.jsx ← Main UI
    │   └── main.jsx
    ├── index.html
    └── package.json
```

---

## 🛠 Customising the AI prompt

In `server/index.js`, find the `styleGuides` object and edit the prompts to match how you like to study.

## 💡 Tips

- Select multiple Notion pages (e.g. lecture notes + reading notes) for richer output
- The **Exam Prep** style generates mock questions — great for active recall
- Download your notes as `.md` and paste into Notion or Obsidian
