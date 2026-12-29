/**
 * Browser widget for Grace. Talks only to this site's /api/retell endpoint.
 * No Retell API key is present in this file.
 */
(function () {
  if (typeof document === "undefined") return;

  var ENDPOINT = "/api/retell";
  var EMITTER_SRC = "https://cdn.jsdelivr.net/npm/eventemitter3@5.0.1/dist/eventemitter3.umd.min.js";
  var EMITTER_SRI = "sha384-EKPSn5YgH1WO3FSv595+ao25nCdyVqcObsCDGm5d/zWEEjX+5QTZPbDtUSZMTEgX";
  var SDK_SRC = "https://cdn.jsdelivr.net/npm/retell-client-js-sdk@3.0.5/dist/index.umd.js";
  var SDK_SRI = "sha384-40L2za7zJj6JuUi51OYhSGozmf+puNjEp/T+01GJOy4bRFsPWJ6ZiV5dOZrUnn1C";
  var chatId = "";
  var chatToken = "";
  var callClient = null;
  var sdkPromise = null;

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      if (key === "text") node.textContent = attrs[key];
      else if (key === "html") node.innerHTML = attrs[key];
      else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) {
      node.appendChild(child);
    });
    return node;
  }

  function post(payload) {
    return fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then(function (res) {
      return res.json().then(function (data) {
        return { ok: res.ok, status: res.status, data: data || {} };
      });
    });
  }

  function loadScript(src, integrity) {
    return new Promise(function (resolve, reject) {
      var existing = document.querySelector('script[src="' + src + '"]');
      if (existing) {
        resolve();
        return;
      }
      var script = document.createElement("script");
      script.src = src;
      script.integrity = integrity;
      script.crossOrigin = "anonymous";
      script.async = true;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        reject(new Error("Voice calling could not load. Please use the phone number on this page."));
      };
      document.head.appendChild(script);
    });
  }

  function loadSdk() {
    if (window.retellClientJsSdk && window.retellClientJsSdk.RetellWebClient) {
      return Promise.resolve();
    }
    if (sdkPromise) return sdkPromise;
    sdkPromise = loadScript(EMITTER_SRC, EMITTER_SRI)
      .then(function () {
        window.eventemitter3 = window.eventemitter3 || window.EventEmitter3;
        return loadScript(SDK_SRC, SDK_SRI);
      })
      .then(function () {
        if (!(window.retellClientJsSdk && window.retellClientJsSdk.RetellWebClient)) {
          throw new Error("Voice calling could not load. Please use the phone number on this page.");
        }
      });
    return sdkPromise;
  }

  function addMessage(list, role, text) {
    var item = el("div", { class: "grace-msg grace-msg-" + role, text: text });
    list.appendChild(item);
    list.scrollTop = list.scrollHeight;
  }

  function mount() {
    if (document.getElementById("grace-widget-root")) return;

    var style = el("style", {
      text:
        "#grace-widget-root{position:fixed;right:16px;bottom:16px;z-index:9999;font-family:inherit}" +
        "#grace-fab{background:#0b1f3a;color:#fff;border:0;border-radius:999px;padding:12px 16px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.2)}" +
        "#grace-panel{display:none;width:min(360px,calc(100vw - 24px));height:460px;background:#fff;border-radius:16px;box-shadow:0 16px 40px rgba(0,0,0,.25);overflow:hidden;flex-direction:column}" +
        "#grace-panel.open{display:flex}" +
        "#grace-head{background:#0b1f3a;color:#fff;padding:12px 14px;display:flex;justify-content:space-between;align-items:center}" +
        "#grace-head button{background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer}" +
        "#grace-tabs{display:flex;border-bottom:1px solid #e5e7eb}" +
        "#grace-tabs button{flex:1;border:0;background:#f8fafc;padding:10px;cursor:pointer;font-weight:600}" +
        "#grace-tabs button.active{background:#fff;color:#0b1f3a}" +
        "#grace-chat,#grace-voice{display:none;flex:1;flex-direction:column;min-height:0}" +
        "#grace-chat.active,#grace-voice.active{display:flex}" +
        "#grace-log{flex:1;overflow:auto;padding:12px;background:#f8fafc}" +
        ".grace-msg{margin:0 0 8px;padding:8px 10px;border-radius:10px;max-width:90%;white-space:pre-wrap}" +
        ".grace-msg-agent{background:#fff;border:1px solid #e5e7eb}" +
        ".grace-msg-user{background:#f59e0b;margin-left:auto}" +
        "#grace-form{display:flex;gap:8px;padding:10px;border-top:1px solid #e5e7eb}" +
        "#grace-form input{flex:1;padding:8px;border:1px solid #cbd5e1;border-radius:8px}" +
        "#grace-form button,#grace-call,#grace-hang{border:0;border-radius:8px;padding:8px 12px;font-weight:700;cursor:pointer}" +
        "#grace-form button,#grace-call{background:#f59e0b}" +
        "#grace-hang{background:#0b1f3a;color:#fff}" +
        "#grace-voice{align-items:center;justify-content:center;gap:12px;padding:20px;text-align:center}" +
        "#grace-status{color:#334155;min-height:1.4em}",
    });

    var fab = el("button", { id: "grace-fab", type: "button", text: "Chat or call" });
    var closeBtn = el("button", { type: "button", "aria-label": "Close", text: "×" });
    var head = el("div", { id: "grace-head" }, [
      el("strong", { text: "Chat with Grace" }),
      closeBtn,
    ]);
    var chatTab = el("button", { type: "button", class: "active", text: "Chat" });
    var voiceTab = el("button", { type: "button", text: "Call" });
    var tabs = el("div", { id: "grace-tabs" }, [chatTab, voiceTab]);
    var log = el("div", { id: "grace-log" });
    var input = el("input", {
      type: "text",
      maxlength: "2000",
      placeholder: "Type your message",
      "aria-label": "Message",
    });
    var sendBtn = el("button", { type: "submit", text: "Send" });
    var form = el("form", { id: "grace-form" }, [input, sendBtn]);
    var chatPane = el("div", { id: "grace-chat", class: "active" }, [log, form]);
    var status = el("div", { id: "grace-status", text: "Talk with Grace in your browser." });
    var callBtn = el("button", { id: "grace-call", type: "button", text: "Start call" });
    var hangBtn = el("button", { id: "grace-hang", type: "button", text: "Hang up" });
    hangBtn.style.display = "none";
    var voicePane = el("div", { id: "grace-voice" }, [status, callBtn, hangBtn]);
    var panel = el("div", { id: "grace-panel" }, [head, tabs, chatPane, voicePane]);
    var root = el("div", { id: "grace-widget-root" }, [panel, fab]);

    document.head.appendChild(style);
    document.body.appendChild(root);

    function showPanel(open) {
      panel.classList.toggle("open", open);
      fab.style.display = open ? "none" : "inline-block";
    }

    function showTab(which) {
      var chat = which === "chat";
      chatTab.classList.toggle("active", chat);
      voiceTab.classList.toggle("active", !chat);
      chatPane.classList.toggle("active", chat);
      voicePane.classList.toggle("active", !chat);
    }

    fab.addEventListener("click", function () {
      showPanel(true);
    });
    closeBtn.addEventListener("click", function () {
      showPanel(false);
    });
    chatTab.addEventListener("click", function () {
      showTab("chat");
    });
    voiceTab.addEventListener("click", function () {
      showTab("voice");
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var text = String(input.value || "").trim();
      if (!text) return;
      input.value = "";
      addMessage(log, "user", text);
      sendBtn.disabled = true;
      var start = chatToken
        ? Promise.resolve({ ok: true, data: { chat_id: chatId, chat_token: chatToken } })
        : post({ action: "chat-start" });
      start
        .then(function (started) {
          if (!started.ok || !started.data.chat_id || !started.data.chat_token) {
            throw new Error(started.data.error || "Chat could not start.");
          }
          chatId = started.data.chat_id;
          chatToken = started.data.chat_token;
          return post({ action: "chat-message", chat_token: chatToken, content: text });
        })
        .then(function (reply) {
          if (!reply.ok) throw new Error(reply.data.error || "No reply.");
          (reply.data.messages || []).forEach(function (message) {
            addMessage(log, "agent", message.content);
          });
        })
        .catch(function (err) {
          addMessage(log, "agent", err.message || "Please call us and we will help right away.");
        })
        .then(function () {
          sendBtn.disabled = false;
          input.focus();
        });
    });

    callBtn.addEventListener("click", function () {
      callBtn.disabled = true;
      status.textContent = "Connecting…";
      Promise.all([loadSdk(), post({ action: "web-call" })])
        .then(function (results) {
          var started = results[1];
          if (!started.ok || !started.data.access_token) {
            throw new Error(started.data.error || "The call could not start.");
          }
          callClient = new window.retellClientJsSdk.RetellWebClient();
          callClient.on("call_ended", function () {
            status.textContent = "Call ended.";
            callBtn.style.display = "inline-block";
            hangBtn.style.display = "none";
            callBtn.disabled = false;
          });
          callClient.on("error", function () {
            status.textContent = "The call ended unexpectedly. Please use the phone number on this page.";
            callBtn.style.display = "inline-block";
            hangBtn.style.display = "none";
            callBtn.disabled = false;
          });
          return callClient.startCall({
            callId: started.data.call_id,
            accessToken: started.data.access_token,
            transport: started.data.transport,
            iceServers: started.data.ice_servers,
          });
        })
        .then(function () {
          status.textContent = "Call connected. Allow the microphone if asked.";
          callBtn.style.display = "none";
          hangBtn.style.display = "inline-block";
        })
        .catch(function (err) {
          status.textContent = err.message || "Please use the phone number on this page.";
          callBtn.disabled = false;
        });
    });

    hangBtn.addEventListener("click", function () {
      if (callClient) callClient.stopCall();
      status.textContent = "Call ended.";
      callBtn.style.display = "inline-block";
      hangBtn.style.display = "none";
      callBtn.disabled = false;
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
})();
