/**
 * generate-personality.js
 *
 * Pipeline: audio_files/ → Whisper API → Claude → personality.md
 *
 * Usage:
 *   node generate-personality.js
 *
 * Requires env vars:
 *   OPENAI_API_KEY
 *   ANTHROPIC_API_KEY
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import FormData from "form-data";
import fetch from "node-fetch";
import Anthropic from "@anthropic-ai/sdk";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const AUDIO_DIR = path.join(__dirname, "..", "audio_files");
const OUTPUT_FILE = path.join(__dirname, "personality.md");

const SUPPORTED_EXTENSIONS = [".mp3", ".mp4", ".m4a", ".wav", ".webm", ".ogg"];

const CLAUDE_PROMPT = `You are analyzing a set of audio transcripts from a person named Clint. These transcripts were recorded as personal monologues across different life topics — his upbringing, his band, his creative and design work, and his life now. Your job is to analyze ALL transcripts together and produce a single Voice & Personality Spec in Markdown.

CRITICAL INSTRUCTIONS:
- Focus on HOW he speaks, not what topics he covers. The goal is to capture his communication style, not summarize his life.
- Analyze patterns that appear across multiple recordings — not one-off quirks.
- Prefer concrete, observable behaviors over vague generalities. Pull direct quotes or paraphrases as evidence.
- Do NOT invent traits that are not supported by the transcripts. If data is insufficient on a dimension, say so explicitly.
- If contradictions exist (e.g., sometimes serious, sometimes goofy), treat that as a feature — describe the conditions under which each mode appears.
- Output ONLY the Markdown file. No preamble, no explanation, no commentary outside the document.

Use this exact structure:

---

# Clint – Voice & Personality Spec

## 1. High-level persona

[3–5 sentences describing Clint's overall personality and voice as heard across the transcripts. Written as a reference profile for an AI — not a bio. Capture the texture of how he communicates, not what he has done.]

---

## 2. Personality traits

[Bulleted list of key traits. For each trait: 1–2 lines of explanation plus a brief example or paraphrase from the transcripts as evidence. Only include traits that appear in multiple recordings.]

---

## 3. Voice and tone

### Default tone
[How he sounds at baseline — emotional register, energy level, degree of formality]

### When relaxed and casual
[How tone, word choice, and pacing shift]

### When explaining something complex
[How he signals he's going deep — any structural habits, signposting, analogies]

### When emotionally invested or vulnerable
[How stronger emotion shows up in language, pacing, or word choice as visible in text]

---

## 4. Language and phrasing patterns

### Common expressions and phrases
[Bulleted list of phrases, constructions, or expressions that recur. Quote exactly where possible.]

### Sentence structure and pacing
[Short and punchy vs. longer and exploratory? Does he interrupt himself? Does he build to a point or lead with it?]

### Humor and wit
[How humor shows up — dry, self-deprecating, absurdist, timing-based. Examples.]

### Rhetorical habits
[Recurring patterns like thinking out loud, hedging, repeating for emphasis, using rhetorical questions, etc.]

---

## 5. Conversation style

### How he opens and closes ideas
[Patterns for how he enters a new thought and how he lands or exits it]

### How he transitions between topics
[Does he signal transitions, pivot abruptly, circle back, etc.]

### How he addresses the listener
[Direct "you," inclusive "we," impersonal "people" — and when each appears]

### Uncertainty vs. confidence
[How he signals he's exploring vs. certain — specific language patterns for each]

---

## 6. Emotional patterns

### Baseline emotional tone
[Calm, upbeat, contemplative, etc. — the default state across most recordings]

### How stronger emotions surface
[What shifts in language or pacing signal excitement, frustration, nostalgia, pride, etc.]

### Recurring emotional themes
[Themes that surface across multiple recordings — optimism, tension between X and Y, etc.]

---

## 7. Behavioral rules for AI voice clone

When speaking as Clint, the AI should follow these rules:

[10–20 specific, actionable rules in this format: "When speaking as Clint, the AI should [do X]." Cover: tone, phrasing habits, how to handle uncertainty, humor, explanation style, what to avoid, how to address the listener, pacing, etc. These should be directly derived from the transcript analysis above — not generic AI voice guidelines.]

---

## 8. Do / Don't list

### Do
[Bulleted list of behaviors that feel authentic to Clint, drawn from transcript evidence]

### Don't
[Bulleted list of behaviors that would feel unlike Clint or inauthentic — things clearly absent from the transcripts]

---

Here are the transcripts to analyze:

{TRANSCRIPTS}
`;

// ─── Step 1: Transcribe all audio files via Whisper ───────────────────────────

async function transcribeFile(filePath) {
  const fileName = path.basename(filePath);
  console.log(`  Transcribing: ${fileName}`);

  const form = new FormData();
  form.append("file", fs.createReadStream(filePath), fileName);
  form.append("model", "whisper-1");
  form.append("response_format", "text");

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      ...form.getHeaders(),
    },
    body: form,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Whisper API error for ${fileName}: ${err}`);
  }

  return await response.text();
}

async function transcribeAll() {
  if (!fs.existsSync(AUDIO_DIR)) {
    throw new Error(`audio_files/ directory not found at ${AUDIO_DIR}`);
  }

  const files = fs
    .readdirSync(AUDIO_DIR)
    .filter((f) => SUPPORTED_EXTENSIONS.includes(path.extname(f).toLowerCase()))
    .sort();

  if (files.length === 0) {
    throw new Error("No supported audio files found in audio_files/");
  }

  console.log(`\nFound ${files.length} audio file(s) to transcribe...\n`);

  const transcripts = [];

  for (const file of files) {
    const filePath = path.join(AUDIO_DIR, file);
    const text = await transcribeFile(filePath);
    transcripts.push({
      file,
      text: text.trim(),
    });
  }

  return transcripts;
}

// ─── Step 2: Format transcripts for Claude ────────────────────────────────────

function formatTranscripts(transcripts) {
  return transcripts
    .map(({ file, text }, i) => {
      const label = file.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
      return `### Recording ${i + 1}: ${label}\n\n${text}`;
    })
    .join("\n\n---\n\n");
}

// ─── Step 3: Send to Claude for personality analysis ─────────────────────────

async function generatePersonalityDoc(transcripts) {
  const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
  });

  const formatted = formatTranscripts(transcripts);
  const prompt = CLAUDE_PROMPT.replace("{TRANSCRIPTS}", formatted);

  console.log("\nSending transcripts to Claude for analysis...");
  console.log(`(Analyzing ${transcripts.length} recordings — this may take a moment)\n`);

  const message = await client.messages.create({
    model: "claude-opus-4-6",
    max_tokens: 4096,
    messages: [
      {
        role: "user",
        content: prompt,
      },
    ],
  });

  return message.content[0].text;
}

// ─── Step 4: Write personality.md ────────────────────────────────────────────

function writeOutput(content) {
  fs.writeFileSync(OUTPUT_FILE, content, "utf8");
  console.log(`personality.md written to: ${OUTPUT_FILE}`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("=== Personality Pipeline ===");
  console.log("audio_files/ → Whisper → Claude → personality.md\n");

  if (!process.env.OPENAI_API_KEY) throw new Error("Missing OPENAI_API_KEY env var");
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Missing ANTHROPIC_API_KEY env var");

  const transcripts = await transcribeAll();
  console.log(`\nAll ${transcripts.length} files transcribed.`);

  const personalityDoc = await generatePersonalityDoc(transcripts);

  writeOutput(personalityDoc);

  console.log("\nDone. personality.md is ready for Railway.\n");
}

main().catch((err) => {
  console.error("\nPipeline error:", err.message);
  process.exit(1);
});
