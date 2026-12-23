import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../config/env.js";

// The API key is read only from process.env on the server. It is never sent
// to, or accepted from, the frontend in any request payload.
const genAI = new GoogleGenerativeAI(env.ai.apiKey);

const SYSTEM_PROMPT =
  "You are a helpful, concise AI assistant embedded in a chat product. " +
  "Format code using markdown fenced code blocks with a language tag.";

function getModel() {
  return genAI.getGenerativeModel({
    model: env.ai.model, // e.g. "gemini-3.6-flash"
    systemInstruction: SYSTEM_PROMPT,
  });
}

// Gemini occasionally returns 503 ("model overloaded, try again") or 429
// (rate limited) during demand spikes — these are transient, not bugs in our
// code, so retry a few times with increasing delay before giving up.
async function withRetry(fn, { retries = 3, baseDelayMs = 1000 } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const retryable = err?.status === 503 || err?.status === 429;
      if (!retryable || attempt === retries) throw err;
      const delay = baseDelayMs * 2 ** attempt; // 1s, 2s, 4s
      console.warn(
        `[aiService] Gemini returned ${err.status}, retrying in ${delay}ms (attempt ${attempt + 1}/${retries})`
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastErr;
}

// Gemini uses role "model" for assistant turns (not "assistant"), and
// requires the conversation to start on a "user" turn.
function toGeminiContents(history) {
  return history.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));
}

/**
 * history: array of { role: "user" | "assistant", content: string }
 * attachment (optional): { mimeType: string, data: base64 string } — a
 * single image or PDF attached to the latest user turn.
 * Returns the full assistant reply as a string.
 */
export async function getChatCompletion(history, attachment) {
  const model = getModel();
  const contents = toGeminiContents(history);

  if (attachment && contents.length > 0) {
    const lastTurn = contents[contents.length - 1];
    lastTurn.parts.push({
      inlineData: { mimeType: attachment.mimeType, data: attachment.data },
    });
  }

  const result = await withRetry(() => model.generateContent({ contents }));
  return result.response.text();
}

/**
 * Generates an image from a text prompt using a Gemini image-capable model.
 * Calls the REST API directly (rather than through the SDK) so this keeps
 * working regardless of which SDK version is installed — image generation
 * support is newer than the rest of this SDK's typed helpers.
 *
 * Returns { text, imageBase64, mimeType } — text is any accompanying caption
 * Gemini returns, imageBase64/mimeType describe the generated image.
 * Throws if no image was returned.
 */
export async function generateImage(prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.ai.imageModel}:generateContent?key=${env.ai.apiKey}`;

  const doFetch = () =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
      }),
    }).then(async (res) => {
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const err = new Error(body?.error?.message || `HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      return res.json();
    });

  const data = await withRetry(doFetch);
  const parts = data?.candidates?.[0]?.content?.parts || [];

  let text = "";
  let imageBase64 = null;
  let mimeType = null;
  for (const part of parts) {
    if (part.text) text += part.text;
    if (part.inlineData) {
      imageBase64 = part.inlineData.data;
      mimeType = part.inlineData.mimeType;
    }
  }

  if (!imageBase64) {
    throw new Error("The model didn't return an image. Try rephrasing your prompt.");
  }

  return { text, imageBase64, mimeType };
}
