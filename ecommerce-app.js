(function () {
  "use strict";
  var engine = window.LumaEngine;
  var state = engine.createState();

  var messagesEl = document.getElementById("messages");
  var formEl = document.getElementById("chat-form");
  var inputEl = document.getElementById("chat-input");
  var productGridEl = document.getElementById("product-grid");
  var handoffEmptyEl = document.getElementById("handoff-empty");
  var handoffSummaryEl = document.getElementById("handoff-summary");
  var toolStatusEl = document.getElementById("tool-status");
  var leadFormEl = document.getElementById("lead-form");
  var leadEmailEl = document.getElementById("lead-email");
  var leadMessageEl = document.getElementById("lead-message");

  function money(value) { return "$" + value.toFixed(0); }

  function addMessage(role, text) {
    var wrap = document.createElement("div");
    wrap.className = "message " + role;
    var who = document.createElement("span");
    who.className = "who";
    who.textContent = role === "user" ? "You" : "Luma assistant";
    var body = document.createElement("span");
    body.textContent = text;
    wrap.appendChild(who);
    wrap.appendChild(body);
    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderProducts(recommendedIds) {
    var ids = recommendedIds || state.recommendedIds || [];
    productGridEl.innerHTML = "";
    engine.KB.products.forEach(function (product) {
      var card = document.createElement("article");
      card.className = "product" + (ids.indexOf(product.id) !== -1 ? " recommended" : "");
      var top = document.createElement("div");
      top.className = "product-top";
      var title = document.createElement("h4");
      title.textContent = product.name;
      var price = document.createElement("span");
      price.className = "price";
      price.textContent = money(product.price);
      top.appendChild(title);
      top.appendChild(price);
      var blurb = document.createElement("p");
      blurb.textContent = product.blurb;
      var tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = ids.indexOf(product.id) !== -1 ? "Recommended for you" : product.concerns.join(", ");
      card.appendChild(top);
      card.appendChild(blurb);
      card.appendChild(tag);
      productGridEl.appendChild(card);
    });
  }

  function showHandoff(summary) {
    if (!summary) return;
    handoffEmptyEl.hidden = true;
    handoffSummaryEl.hidden = false;
    handoffSummaryEl.textContent = summary;
  }

  function send(text) {
    var clean = String(text || "").trim();
    if (!clean) return;
    addMessage("user", clean);
    var result = engine.respond(state, clean);
    window.setTimeout(function () {
      addMessage("assistant", result.text);
      if (result.recommendations && result.recommendations.length) {
        renderProducts(result.recommendations.map(function (p) { return p.id; }));
      }
      if (result.handoff) showHandoff(result.summary || engine.handoffSummary(state));
      if (result.intent === "lead_captured") {
        leadMessageEl.className = "form-message success";
        leadMessageEl.textContent = "Saved in this demo page. Sample code: LUMA10. Nothing was sent.";
      }
    }, 180);
  }

  function welcome() {
    addMessage("assistant", "Hi, I am the Luma Skin Co. demo assistant. Tell me your skin concern and budget, or ask about shipping, returns, ingredients or usage. If I do not know, I will say so and offer a human.");
  }

  formEl.addEventListener("submit", function (event) {
    event.preventDefault();
    send(inputEl.value);
    inputEl.value = "";
    inputEl.focus();
  });

  document.querySelectorAll("[data-question]").forEach(function (button) {
    button.addEventListener("click", function () {
      send(button.getAttribute("data-question"));
      inputEl.focus();
    });
  });

  leadFormEl.addEventListener("submit", function (event) {
    event.preventDefault();
    var checked = engine.validateEmail(leadEmailEl.value);
    if (!checked.ok) {
      leadMessageEl.className = "form-message error";
      leadMessageEl.textContent = checked.reason;
      leadEmailEl.setAttribute("aria-invalid", "true");
      leadEmailEl.focus();
      return;
    }
    leadEmailEl.removeAttribute("aria-invalid");
    state.email = checked.email;
    state.leadCaptured = true;
    leadMessageEl.className = "form-message success";
    leadMessageEl.textContent = "Saved " + checked.email + " in this demo page. Sample code: LUMA10. Nothing was sent.";
    addMessage("assistant", "Thanks, I saved " + checked.email + " for this demo. Your sample welcome code is LUMA10. In a live setup, this would go to the brand email tool.");
    state.history.push({ role: "assistant", text: "Lead captured in demo for " + checked.email + ". Sample code LUMA10 shown. Nothing was sent." });
  });

  document.getElementById("handoff-button").addEventListener("click", function () {
    send("Talk to a human");
  });

  document.getElementById("export-button").addEventListener("click", function () {
    var text = engine.formatTranscript(state);
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "luma-demo-transcript.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 500);
    toolStatusEl.textContent = "Transcript downloaded.";
  });

  document.getElementById("copy-button").addEventListener("click", function () {
    var text = engine.formatTranscript(state);
    function done() { toolStatusEl.textContent = "Transcript copied."; }
    function failed() { toolStatusEl.textContent = "Copy was blocked by the browser. Use Export transcript instead."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, failed);
    } else {
      failed();
    }
  });

  document.getElementById("clear-button").addEventListener("click", function () {
    state = engine.createState();
    messagesEl.innerHTML = "";
    handoffSummaryEl.hidden = true;
    handoffSummaryEl.textContent = "";
    handoffEmptyEl.hidden = false;
    leadMessageEl.textContent = "";
    leadEmailEl.value = "";
    toolStatusEl.textContent = "Demo reset.";
    renderProducts([]);
    welcome();
    inputEl.focus();
  });

  renderProducts([]);
  welcome();
})();
