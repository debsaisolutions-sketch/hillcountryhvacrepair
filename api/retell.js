/**
 * Server-side Retell bridge for the public lead-gen sites.
 * The Retell API key stays in RETELL_API_KEY and is never sent to the browser.
 */

const crypto = require("crypto");

const RETELL_API = "https://api.retellai.com";
const CHAT_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

const hits = new Map();

function siteConfig() {
  const allowedHosts = String(process.env.RETELL_ALLOWED_HOSTS || "")
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return {
    allowedHosts,
    chatAgentId: String(process.env.RETELL_CHAT_AGENT_ID || "").trim(),
    voiceAgentId: String(process.env.RETELL_VOICE_AGENT_ID || "").trim(),
    apiKey: String(process.env.RETELL_API_KEY || "").trim(),
    chatTokenSecret:
      String(process.env.RETELL_CHAT_TOKEN_SECRET || "").trim() ||
      String(process.env.RETELL_API_KEY || "").trim(),
  };
}

function header(req, name) {
  const headers = req.headers || {};
  const value = headers[name] || headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] || "";
  return value ? String(value) : "";
}

function hostnameFrom(value) {
  if (!value) return "";
  try {
    return new URL(value).hostname.toLowerCase();
  } catch (err) {
    return "";
  }
}

function requestHost(req) {
  const originHost = hostnameFrom(header(req, "origin"));
  if (originHost) return originHost;
  return hostnameFrom(header(req, "referer"));
}

function clientIp(req) {
  const forwarded = header(req, "x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return header(req, "x-real-ip") || "unknown";
}

function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body) {
    try {
      return JSON.parse(req.body);
    } catch (err) {
      return null;
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (err) {
    return null;
  }
}

async function retellFetch(apiKey, path, options) {
  const response = await fetch(RETELL_API + path, {
    method: options.method || "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      data = null;
    }
  }
  return { ok: response.ok, status: response.status, data };
}

function safeChatId(value) {
  return typeof value === "string" && /^[A-Za-z0-9_-]{8,128}$/.test(value);
}

function signChatToken(chatId, host, secret) {
  const payload = Buffer.from(
    JSON.stringify({
      chatId,
      host,
      exp: Date.now() + CHAT_TOKEN_TTL_MS,
    })
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return payload + "." + signature;
}

function readChatToken(token, host, secret) {
  if (typeof token !== "string" || !secret) return "";
  const splitAt = token.lastIndexOf(".");
  if (splitAt <= 0) return "";
  const payload = token.slice(0, splitAt);
  const signature = token.slice(splitAt + 1);
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return "";
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch (err) {
    return "";
  }
  if (!data || data.host !== host || !safeChatId(data.chatId)) return "";
  if (!Number.isFinite(data.exp) || Date.now() > data.exp) return "";
  return data.chatId;
}

module.exports = async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") {
    send(res, 405, { error: "Method not allowed." });
    return;
  }

  const config = siteConfig();
  const host = requestHost(req);
  if (!host || !config.allowedHosts.includes(host)) {
    send(res, 403, { error: "This page is not allowed to start a conversation." });
    return;
  }

  const ip = clientIp(req);
  if (!rateLimit(host + ":" + ip, 30, 10 * 60 * 1000)) {
    send(res, 429, { error: "Please wait a few minutes before trying again." });
    return;
  }

  if (!config.apiKey) {
    send(res, 503, { error: "The assistant is temporarily unavailable." });
    return;
  }

  const body = await readJson(req);
  if (!body || typeof body !== "object") {
    send(res, 400, { error: "Invalid request." });
    return;
  }

  const action = String(body.action || "");

  try {
    if (action === "web-call") {
      if (!config.voiceAgentId) {
        send(res, 503, { error: "Voice calling is not configured." });
        return;
      }
      if (!rateLimit("call:" + host + ":" + ip, 6, 10 * 60 * 1000)) {
        send(res, 429, { error: "Please wait a few minutes before starting another call." });
        return;
      }
      const created = await retellFetch(config.apiKey, "/v3/create-web-call", {
        body: { agent_id: config.voiceAgentId },
      });
      if (!created.ok || !created.data || !created.data.access_token) {
        send(res, 502, { error: "The voice assistant could not start." });
        return;
      }
      send(res, 200, {
        call_id: created.data.call_id,
        access_token: created.data.access_token,
        transport: created.data.transport,
        ice_servers: created.data.ice_servers,
      });
      return;
    }

    if (action === "chat-start") {
      if (!config.chatAgentId) {
        send(res, 503, { error: "Chat is not configured." });
        return;
      }
      if (!rateLimit("chat:" + host + ":" + ip, 8, 10 * 60 * 1000)) {
        send(res, 429, { error: "Please wait a few minutes before starting another chat." });
        return;
      }
      const created = await retellFetch(config.apiKey, "/create-chat", {
        body: { agent_id: config.chatAgentId },
      });
      if (!created.ok || !created.data || !created.data.chat_id) {
        send(res, 502, { error: "The chat assistant could not start." });
        return;
      }
      send(res, 200, {
        chat_id: created.data.chat_id,
        chat_token: signChatToken(created.data.chat_id, host, config.chatTokenSecret),
      });
      return;
    }

    if (action === "chat-message") {
      const chatId = readChatToken(body.chat_token, host, config.chatTokenSecret);
      const content = typeof body.content === "string" ? body.content.trim() : "";
      if (!chatId) {
        send(res, 403, { error: "This chat session is not valid." });
        return;
      }
      if (!content || content.length > 2000) {
        send(res, 400, { error: "Invalid chat message." });
        return;
      }
      if (body.chat_id && body.chat_id !== chatId) {
        send(res, 403, { error: "This chat session is not valid." });
        return;
      }
      if (!rateLimit("msg:" + host + ":" + ip, 20, 10 * 60 * 1000)) {
        send(res, 429, { error: "Please wait a few minutes before sending another message." });
        return;
      }
      const completion = await retellFetch(config.apiKey, "/create-chat-completion", {
        body: { chat_id: chatId, content: content },
      });
      if (!completion.ok || !completion.data) {
        send(res, 502, { error: "The chat assistant could not reply." });
        return;
      }
      const messages = Array.isArray(completion.data.messages) ? completion.data.messages : [];
      send(res, 200, {
        messages: messages
          .filter((item) => item && item.role === "agent" && typeof item.content === "string")
          .map((item) => ({ role: "agent", content: item.content })),
      });
      return;
    }

    if (action === "chat-end") {
      const chatId = readChatToken(body.chat_token, host, config.chatTokenSecret);
      if (!chatId || (body.chat_id && body.chat_id !== chatId)) {
        send(res, 403, { error: "This chat session is not valid." });
        return;
      }
      await retellFetch(config.apiKey, "/end-chat/" + encodeURIComponent(chatId), {
        method: "PATCH",
      });
      send(res, 200, { ok: true });
      return;
    }

    send(res, 400, { error: "Unknown action." });
  } catch (err) {
    send(res, 502, { error: "The assistant is temporarily unavailable." });
  }
};

module.exports._test = {
  requestHost,
  rateLimit,
  siteConfig,
  hits,
  signChatToken,
  readChatToken,
};
