/*
  Luma Skin Co. demo assistant engine.
  Local knowledge base retrieval and rules only. No external APIs.
  To clone for a real brand, replace KB below. See README.md.
*/
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.LumaEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var KB = {
    brand: {
      name: "Luma Skin Co.",
      demo: true,
      supportEmail: "support@example.com",
      supportHours: "Monday to Friday, 9am to 5pm Eastern"
    },
    products: [
      {
        id: "cleanser",
        name: "Gentle Foaming Cleanser",
        price: 28,
        size: "150 ml",
        concerns: ["acne", "oily", "sensitive"],
        ingredients: ["panthenol", "glycerin", "green tea extract"],
        usage: "Massage onto damp skin for 60 seconds, morning and night, then rinse.",
        blurb: "A low foam daily cleanser that removes sunscreen and excess oil without a tight feeling."
      },
      {
        id: "clarifying-serum",
        name: "Clarifying Serum",
        price: 42,
        size: "30 ml",
        concerns: ["acne", "oily", "dark spots"],
        ingredients: ["2% salicylic acid", "niacinamide", "zinc PCA"],
        usage: "Apply 3 to 4 drops at night after cleansing. Start 3 nights a week and build up as tolerated.",
        blurb: "A targeted serum for breakouts, visible pores and post blemish marks."
      },
      {
        id: "hydrating-moisturizer",
        name: "Hydrating Moisturizer",
        price: 36,
        size: "50 ml",
        concerns: ["dry", "sensitive"],
        ingredients: ["ceramides", "squalane", "hyaluronic acid"],
        usage: "Apply a pea sized amount morning and night as the last step before sunscreen in the morning.",
        blurb: "A cushiony daily moisturizer for dry or reactive feeling skin."
      },
      {
        id: "vitamin-c-serum",
        name: "Vitamin C Brightening Serum",
        price: 48,
        size: "30 ml",
        concerns: ["dark spots", "aging", "dry"],
        ingredients: ["15% vitamin C", "vitamin E", "ferulic acid"],
        usage: "Apply 3 to 4 drops in the morning after cleansing, before moisturizer and sunscreen.",
        blurb: "A morning brightening serum for uneven tone and dull looking skin."
      },
      {
        id: "barrier-cream",
        name: "Barrier Repair Cream",
        price: 44,
        size: "50 ml",
        concerns: ["dry", "sensitive", "aging"],
        ingredients: ["ceramides", "colloidal oatmeal", "allantoin"],
        usage: "Apply at night as the final step. On very dry days, layer it over Hydrating Moisturizer.",
        blurb: "A richer night cream for skin that feels tight, flaky or over exfoliated."
      },
      {
        id: "daily-spf",
        name: "Daily SPF 30",
        price: 32,
        size: "50 ml",
        concerns: ["dark spots", "sensitive", "aging", "acne"],
        ingredients: ["zinc oxide", "niacinamide", "aloe"],
        usage: "Apply two finger lengths to face and neck every morning as the final step. Reapply every 2 hours in direct sun.",
        blurb: "A fragrance free mineral sunscreen with no white cast on most skin tones in our sample data."
      }
    ],
    faqs: {
      shipping: "Demo policy: orders ship in 1 to 2 business days. Standard shipping is $5.95 and free on orders over $60. Standard delivery takes 3 to 5 business days after dispatch within the continental US.",
      returns: "Demo policy: unopened products can be returned within 30 days of delivery. Opened products can be returned within 30 days if they caused irritation. Refunds go to the original payment method within 5 to 10 business days after the return arrives.",
      tracking: "I cannot look up a live order in this demo. In a live store setup, this step would connect to Shopify order data after the customer verifies their order email. For now, I can hand you to a human with a summary.",
      discount: "Demo offer: join the email list in the panel beside this chat and we will show a sample 10% welcome code. In a live setup, the code would be created in Shopify and sent by your email tool.",
      vegan: "Demo policy: every product in this sample range is vegan and cruelty free. The Daily SPF 30 is mineral only.",
      fragrance: "Demo policy: the sample range is fragrance free. The cleanser has a light natural scent from green tea extract.",
      routineOrder: "Demo routine order: cleanser first, then serum, then moisturizer, then SPF in the morning. At night, skip SPF and use Barrier Repair Cream as the final step if your skin feels dry.",
      pregnancy: "I do not know enough to answer pregnancy or medication safety questions, and I should not guess. Please check with your clinician, and I can hand you to a human for the full ingredient list."
    }
  };

  var CONCERN_KEYWORDS = [
    ["dark spots", ["dark spot", "dark spots", "hyperpigmentation", "uneven tone", "marks", "brighten"]],
    ["acne", ["acne", "breakout", "pimple", "blemish", "blackhead", "spots on my face"]],
    ["oily", ["oily", "greasy", "shine", "large pores", "visible pores"]],
    ["dry", ["dry", "flaky", "tight skin", "dehydrated"]],
    ["sensitive", ["sensitive", "reactive", "redness", "irritated", "stings"]],
    ["aging", ["aging", "ageing", "wrinkle", "fine line", "firmness"]]
  ];

  function normalize(text) {
    return String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

  function validateEmail(email) {
    var value = String(email || "").trim();
    if (!value) return { ok: false, reason: "Please enter an email address." };
    if (value.length > 254) return { ok: false, reason: "That email is too long. Please check it and try again." };
    var pattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!pattern.test(value)) return { ok: false, reason: "That does not look like a valid email. Please check for a missing @ or domain." };
    return { ok: true, email: value.toLowerCase() };
  }

  function extractEmail(text) {
    var match = String(text || "").match(/[^\s@]+@[^\s@]+\.[^\s@]{2,}/);
    return match ? match[0].replace(/[.,;]+$/, "") : null;
  }

  function detectConcern(text) {
    var t = normalize(text);
    for (var i = 0; i < CONCERN_KEYWORDS.length; i++) {
      var concern = CONCERN_KEYWORDS[i][0];
      var words = CONCERN_KEYWORDS[i][1];
      for (var j = 0; j < words.length; j++) {
        if (t.indexOf(words[j]) !== -1) return concern;
      }
    }
    return null;
  }

  function detectBudget(text) {
    var t = normalize(text).replace(/,/g, "");
    var patterns = [
      /(?:budget(?: is| of)?|under|below|max|up to|spend|around)\s*\$?\s*(\d{1,4})/,
      /\$\s*(\d{1,4})/
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = t.match(patterns[i]);
      if (m) {
        var value = parseInt(m[1], 10);
        if (value >= 10 && value <= 5000) return value;
      }
    }
    return null;
  }

  function findProduct(text) {
    var t = normalize(text);
    var aliases = {
      cleanser: ["cleanser", "face wash"],
      "clarifying-serum": ["clarifying serum", "salicylic"],
      "hydrating-moisturizer": ["hydrating moisturizer", "moisturizer", "moisturiser"],
      "vitamin-c-serum": ["vitamin c", "brightening serum"],
      "barrier-cream": ["barrier repair", "barrier cream", "night cream"],
      "daily-spf": ["spf", "sunscreen", "sun cream"]
    };
    for (var id in aliases) {
      for (var i = 0; i < aliases[id].length; i++) {
        if (t.indexOf(aliases[id][i]) !== -1) {
          return KB.products.filter(function (p) { return p.id === id; })[0];
        }
      }
    }
    return null;
  }

  function recommend(concern, budget) {
    var scored = KB.products.map(function (p) {
      var score = 0;
      if (concern && p.concerns.indexOf(concern) !== -1) score += 10;
      if (p.id === "daily-spf" && (concern === "dark spots" || concern === "aging")) score += 3;
      if (p.id === "cleanser") score += 1;
      return { product: p, score: score };
    }).filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score || a.product.price - b.product.price; });

    if (!scored.length) return { items: [], total: 0, overBudget: false };

    if (!budget) {
      var top = scored.slice(0, 3).map(function (x) { return x.product; });
      return { items: top, total: sum(top), overBudget: false };
    }

    var picked = [];
    var total = 0;
    scored.forEach(function (x) {
      if (picked.length < 3 && total + x.product.price <= budget) {
        picked.push(x.product);
        total += x.product.price;
      }
    });

    if (!picked.length) {
      var cheapest = scored.slice().sort(function (a, b) { return a.product.price - b.product.price; })[0].product;
      return { items: [cheapest], total: cheapest.price, overBudget: cheapest.price > budget };
    }
    return { items: picked, total: total, overBudget: false };
  }

  function sum(items) {
    return items.reduce(function (acc, p) { return acc + p.price; }, 0);
  }

  function money(value) { return "$" + value.toFixed(0); }

  function createState() {
    return {
      concern: null,
      budget: null,
      email: null,
      leadCaptured: false,
      awaitingEmail: false,
      recommendedIds: [],
      history: [],
      handoffRequested: false
    };
  }

  function handoffSummary(state) {
    var lines = ["Human handoff summary (demo)"];
    lines.push("Brand: " + KB.brand.name + " (fictional demo store)");
    lines.push("Skin concern: " + (state.concern || "not stated"));
    lines.push("Budget: " + (state.budget ? money(state.budget) : "not stated"));
    lines.push("Email captured: " + (state.email || "no"));
    var recs = KB.products.filter(function (p) { return state.recommendedIds.indexOf(p.id) !== -1; });
    lines.push("Recommended: " + (recs.length ? recs.map(function (p) { return p.name + " (" + money(p.price) + ")"; }).join(", ") : "none yet"));
    var questions = state.history.filter(function (h) { return h.role === "user"; }).map(function (h) { return h.text; });
    lines.push("Customer messages: " + (questions.length ? questions.join(" | ") : "none"));
    lines.push("Next step for human: reply during support hours (" + KB.brand.supportHours + ") and confirm any medical or order specific details directly.");
    return lines.join("\n");
  }

  function formatTranscript(state) {
    var lines = [
      KB.brand.name + " assistant demo transcript",
      "Demo/sample data only. No real order or customer record.",
      ""
    ];
    state.history.forEach(function (h) {
      lines.push((h.role === "user" ? "Customer: " : "Assistant: ") + h.text);
    });
    if (state.handoffRequested) {
      lines.push("");
      lines.push(handoffSummary(state));
    }
    return lines.join("\n");
  }

  function reply(state, userText, text, intent, extra) {
    var result = { text: text, intent: intent, recommendations: [], handoff: false };
    if (extra) {
      for (var k in extra) result[k] = extra[k];
    }
    state.history.push({ role: "user", text: userText });
    state.history.push({ role: "assistant", text: text });
    return result;
  }

  function respond(state, rawText) {
    var userText = String(rawText || "").trim();
    var t = normalize(userText);

    if (!userText) {
      return reply(state, userText, "Please type a question, or tap one of the suggested questions below.", "empty");
    }

    var emailInText = extractEmail(userText);
    if (emailInText) {
      var checked = validateEmail(emailInText);
      if (checked.ok) {
        state.email = checked.email;
        state.leadCaptured = true;
        state.awaitingEmail = false;
        return reply(state, userText,
          "Thanks, I saved " + checked.email + " for this demo. Your sample welcome code is LUMA10. In a live setup, this email would go to the brand email tool and the code would be created in Shopify. Nothing was sent from this demo page.",
          "lead_captured");
      }
    }
    if (state.awaitingEmail || t.indexOf("my email") !== -1 || t.indexOf("email is") !== -1) {
      var attempt = userText.replace(/my email is/i, "").trim();
      var result = validateEmail(attempt);
      if (!result.ok) {
        state.awaitingEmail = true;
        return reply(state, userText, result.reason + " Example: name@example.com", "lead_invalid");
      }
    }

    if (/(talk to|speak to|human|real person|agent|support team|handoff|hand off)/.test(t)) {
      state.handoffRequested = true;
      return reply(state, userText,
        "Of course. I have prepared a handoff summary for a human on the team. In this demo it stays on this page. In a live setup it would go to the brand inbox or help desk with the full transcript.",
        "handoff", { handoff: true, summary: handoffSummary(state) });
    }

    if (/(pregnan|breastfeed|medication|prescription|eczema|rosacea|allergic reaction|rash)/.test(t)) {
      state.handoffRequested = true;
      return reply(state, userText, KB.faqs.pregnancy, "medical_fallback", { handoff: true, summary: handoffSummary(state) });
    }

    if (/(where is my order|track.*order|order status|tracking number|my parcel|my package)/.test(t)) {
      return reply(state, userText, KB.faqs.tracking, "order_lookup_limit");
    }

    if (/(ship|shipping|delivery|deliver|how long.*arrive)/.test(t)) {
      return reply(state, userText, KB.faqs.shipping, "faq_shipping");
    }
    if (/(return|refund|exchange|money back)/.test(t)) {
      return reply(state, userText, KB.faqs.returns, "faq_returns");
    }
    if (/(discount|coupon|promo|code|offer|10%|welcome)/.test(t)) {
      state.awaitingEmail = true;
      return reply(state, userText, KB.faqs.discount + " What email should I save for the demo code?", "lead_prompt");
    }
    if (/(vegan|cruelty)/.test(t)) return reply(state, userText, KB.faqs.vegan, "faq_vegan");
    if (/(fragrance|perfume|scented)/.test(t)) return reply(state, userText, KB.faqs.fragrance, "faq_fragrance");
    if (/(routine order|what order|layer|layering|use first|apply first)/.test(t)) {
      return reply(state, userText, KB.faqs.routineOrder, "faq_routine");
    }

    var product = findProduct(userText);
    if (product && /(ingredient|contain|what is in|what's in|made of)/.test(t)) {
      return reply(state, userText,
        product.name + " (" + money(product.price) + ", " + product.size + ") sample ingredients: " + product.ingredients.join(", ") + ". " + product.blurb,
        "faq_ingredients", { recommendations: [product] });
    }
    if (product && /(how.*use|usage|apply|when.*use|directions)/.test(t)) {
      return reply(state, userText, "How to use " + product.name + ": " + product.usage, "faq_usage", { recommendations: [product] });
    }
    if (/(ingredient|contain)/.test(t)) {
      var concernForIngredients = detectConcern(userText) || state.concern;
      if (concernForIngredients) {
        var recForIngredients = recommend(concernForIngredients, state.budget);
        var first = recForIngredients.items[0];
        if (first) {
          state.concern = concernForIngredients;
          state.recommendedIds = recForIngredients.items.map(function (p) { return p.id; });
          return reply(state, userText,
            "For " + concernForIngredients + ", start with " + first.name + ". Its key sample ingredients are " + first.ingredients.join(", ") + ". " + first.usage,
            "faq_ingredients", { recommendations: recForIngredients.items });
        }
      }
      return reply(state, userText,
        "Which product or skin concern do you mean? For example: \"What ingredients help dark spots?\" or \"What is in the Clarifying Serum?\"",
        "faq_ingredients_clarify");
    }

    var concern = detectConcern(userText);
    var budget = detectBudget(userText);
    if (concern) state.concern = concern;
    if (budget) state.budget = budget;

    if (concern || budget || /(recommend|routine|what should i|help my skin|skincare|skin care|product for)/.test(t)) {
      if (!state.concern) {
        return reply(state, userText,
          "I can help with that. What is your main skin concern: acne, dark spots, dryness, sensitivity, oiliness, or fine lines? If you have a budget, add it too, for example \"acne, budget $60\".",
          "recommend_clarify");
      }
      var rec = recommend(state.concern, state.budget);
      state.recommendedIds = rec.items.map(function (p) { return p.id; });
      var list = rec.items.map(function (p) {
        return p.name + " (" + money(p.price) + "): " + p.blurb;
      }).join("\n");
      var budgetLine = state.budget
        ? (rec.overBudget
          ? "Your budget was " + money(state.budget) + ". The closest single option is " + money(rec.total) + ", so it sits above budget. I will not pretend otherwise."
          : "Total for this sample routine: " + money(rec.total) + ", within your " + money(state.budget) + " budget.")
        : "Total for this sample routine: " + money(rec.total) + ". Tell me a budget and I will trim it to fit.";
      return reply(state, userText,
        "For " + state.concern + ", I would start here:\n" + list + "\n" + budgetLine + "\nWant the usage order, or should I save your email for the sample welcome code?",
        "recommendation", { recommendations: rec.items });
    }

    if (/^(hi|hello|hey|good morning|good afternoon)\b/.test(t)) {
      return reply(state, userText,
        "Hi, I am the Luma Skin Co. demo assistant. Tell me your skin concern and budget, or ask about shipping, returns, ingredients or usage.",
        "greeting");
    }
    if (/(thank|thanks|great|perfect)/.test(t)) {
      return reply(state, userText,
        "You are welcome. If you want, I can export this transcript or prepare a handoff summary for a human.",
        "thanks");
    }
    if (/(price|cost|how much)/.test(t) && product) {
      return reply(state, userText, product.name + " is " + money(product.price) + " for " + product.size + " in this demo store.", "faq_price", { recommendations: [product] });
    }

    state.handoffRequested = true;
    return reply(state, userText,
      "I don't know the answer to that from the demo knowledge base, and I should not guess. Let me hand you to a human with a summary of this chat. You can also try asking about a skin concern, shipping, returns, ingredients or usage.",
      "unknown_fallback", { handoff: true, summary: handoffSummary(state) });
  }

  return {
    KB: KB,
    createState: createState,
    respond: respond,
    validateEmail: validateEmail,
    detectConcern: detectConcern,
    detectBudget: detectBudget,
    recommend: recommend,
    handoffSummary: handoffSummary,
    formatTranscript: formatTranscript
  };
});
