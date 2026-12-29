import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const handler = require("../api/retell.js");

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: "",
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(chunk) {
      this.body = chunk ? String(chunk) : "";
    },
  };
}

async function call(req) {
  const res = mockRes();
  await handler(req, res);
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null };
}

process.env.RETELL_ALLOWED_HOSTS = "example.com,www.example.com";
process.env.RETELL_CHAT_AGENT_ID = "agent_chat_test";
process.env.RETELL_VOICE_AGENT_ID = "agent_voice_test";
process.env.RETELL_API_KEY = "test-server-key";

const denied = await call({
  method: "POST",
  headers: { origin: "https://evil.example" },
  body: { action: "chat-start" },
});
assert.equal(denied.status, 403);

const missingKey = process.env.RETELL_API_KEY;
process.env.RETELL_API_KEY = "";
const unavailable = await call({
  method: "POST",
  headers: { origin: "https://example.com" },
  body: { action: "chat-start" },
});
assert.equal(unavailable.status, 503);
process.env.RETELL_API_KEY = missingKey;

let captured = null;
globalThis.fetch = async (url, options) => {
  captured = { url: String(url), options };
  return {
    ok: true,
    status: 201,
    text: async () => JSON.stringify({ chat_id: "chat_abc12345" }),
  };
};

const started = await call({
  method: "POST",
  headers: { origin: "https://www.example.com", "x-forwarded-for": "203.0.113.10" },
  body: { action: "chat-start" },
});
assert.equal(started.status, 200);
assert.equal(started.json.chat_id, "chat_abc12345");
assert.equal(typeof started.json.chat_token, "string");
assert.equal(started.json.chat_token.includes("test-server-key"), false);
assert.equal(captured.url, "https://api.retellai.com/create-chat");
assert.equal(captured.options.headers.Authorization, "Bearer test-server-key");
assert.equal(JSON.parse(captured.options.body).agent_id, "agent_chat_test");
assert.equal(JSON.stringify(started.json).includes("test-server-key"), false);

const missingToken = await call({
  method: "POST",
  headers: { origin: "https://www.example.com", "x-forwarded-for": "203.0.113.11" },
  body: { action: "chat-message", chat_id: "chat_abc12345", content: "hello" },
});
assert.equal(missingToken.status, 403);

const stolen = await call({
  method: "POST",
  headers: { origin: "https://example.com", "x-forwarded-for": "203.0.113.12" },
  body: { action: "chat-message", chat_token: started.json.chat_token, content: "hello" },
});
assert.equal(stolen.status, 403);

globalThis.fetch = async (url, options) => {
  captured = { url: String(url), options };
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ messages: [{ role: "agent", content: "How can I help?" }] }),
  };
};

const replied = await call({
  method: "POST",
  headers: { origin: "https://www.example.com", "x-forwarded-for": "203.0.113.10" },
  body: { action: "chat-message", chat_token: started.json.chat_token, content: "hello" },
});
assert.equal(replied.status, 200);
assert.equal(replied.json.messages[0].content, "How can I help?");
assert.equal(JSON.parse(captured.options.body).chat_id, "chat_abc12345");

console.log("retell api tests passed");
