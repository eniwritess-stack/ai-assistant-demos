'use strict';
/* Shared intake engine: runs in Node (Twilio relay + API) and in the browser.
   Rule based demo engine. No API keys. A production build can swap in an LLM
   behind the same guardrails and summary shape. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ReceptionistEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {

  const BUSINESSES = {
    clinic: {
      mode: 'clinic',
      name: 'BrightSmile Dental',
      label: 'Sample dental clinic',
      hours: 'Monday to Friday, 8am to 5pm',
      services: [
        ['cleaning', /\b(cleaning|clean my teeth|hygiene)\b/i],
        ['checkup', /\b(checkup|check-up|exam|examination|routine visit)\b/i],
        ['tooth pain appointment', /\b(tooth ?ache|tooth pain|pain in my tooth|hurts when i bite)\b/i],
        ['filling', /\bfilling\b/i],
        ['crown', /\bcrown\b/i],
        ['root canal', /\broot canal\b/i],
        ['extraction', /\b(extraction|pull (a|my) tooth|remove (a|my) tooth)\b/i],
        ['implant', /\bimplant\b/i],
        ['braces or aligners', /\b(braces|aligners|invisalign)\b/i],
        ['whitening', /\b(whitening|whiten)\b/i],
        ['chipped or broken tooth', /\b(chipped|broken tooth|cracked tooth)\b/i],
      ],
    },
    home: {
      mode: 'home',
      name: 'RapidFlow HVAC and Plumbing',
      label: 'Sample home services company',
      hours: 'Monday to Saturday, 7am to 7pm',
      services: [
        ['air conditioning repair', /\b(ac|a\/c|air conditioning|air conditioner).{0,40}(not cooling|broken|stopped|warm|not working|leaking)?\b/i],
        ['heating or furnace repair', /\b(furnace|heater|heating|no heat)\b/i],
        ['leak repair', /\b(leak|leaking|dripping)\b/i],
        ['drain or clog service', /\b(clog|clogged|blocked drain|slow drain|backed up)\b/i],
        ['water heater service', /\bwater heater\b/i],
        ['toilet repair', /\btoilet\b/i],
        ['pipe repair', /\b(pipe|burst pipe)\b/i],
        ['thermostat service', /\bthermostat\b/i],
        ['maintenance visit', /\b(maintenance|tune.?up|service visit)\b/i],
      ],
    },
  };

  const CLINIC_EMERGENCY = /\b(chest pain|trouble breathing|can'?t breathe|cannot breathe|difficulty breathing|severe bleeding|bleeding (a lot|heavily|won'?t stop)|fainted|passed out|unconscious|swelling.{0,30}(throat|closing|can'?t breathe)|throat (is )?closing|suicid|overdose|stroke|face drooping|seizure)\b/i;
  const HOME_DANGER = [
    { kind: 'gas', re: /\b(smell (of )?gas|gas leak|leaking gas|rotten egg smell)\b/i,
      say: 'That can be dangerous. Please leave the building now, do not touch light switches or anything electrical, and call emergency services or your gas utility from outside. I am flagging this for a human on our team right away.' },
    { kind: 'carbon monoxide', re: /\b(carbon monoxide|co alarm|co detector).{0,30}(going off|alarm|beeping)?\b/i,
      say: 'Please get everyone outside into fresh air now and call emergency services. Do not go back inside until they say it is safe. I am flagging this for a human on our team right away.' },
    { kind: 'electrical fire', re: /\b(sparks|sparking|electrical fire|burning smell.{0,20}(wire|outlet|panel)|outlet.{0,20}smoking)\b/i,
      say: 'Please keep clear of it, do not touch it with wet hands, and call emergency services if there is smoke or fire. If you can safely switch off the breaker, do that. I am flagging this for a human on our team right away.' },
    { kind: 'major flooding', re: /\b(burst pipe|flooding|flooded|water (is )?(pouring|gushing|everywhere)|pipe burst)\b/i,
      say: 'If you can do it safely, turn off the main water shutoff now, and keep clear of any electrical outlets near the water. I am flagging this as urgent for a human on our team right away.' },
  ];

  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  function validPhone(s) { const d = digits(s); return d.length >= 7 && d.length <= 15; }
  function formatPhone(s) {
    const d = digits(s);
    if (d.length === 10) return '(' + d.slice(0,3) + ') ' + d.slice(3,6) + '-' + d.slice(6);
    if (d.length === 11 && d[0] === '1') return '+1 (' + d.slice(1,4) + ') ' + d.slice(4,7) + '-' + d.slice(7);
    return d;
  }
  function extractPhone(text) {
    const m = String(text).match(/\+?\d[\d\s().-]{6,}\d/);
    return m && validPhone(m[0]) ? formatPhone(m[0]) : null;
  }
  function extractName(text) {
    const m = String(text).match(/\b(?:my name is|name is|this is|i am|i'm)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/);
    if (!m) return null;
    const stop = /^(Calling|Looking|Having|Trying|Hoping|Not|Just|Here|In|At|From)$/i;
    const first = m[1].split(' ')[0];
    return stop.test(first) ? null : m[1];
  }
  function extractTime(text) {
    const m = String(text).match(/\b(today|tonight|tomorrow(?:\s+(?:morning|afternoon|evening))?|this\s+(?:morning|afternoon|evening|week|weekend)|next\s+(?:week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+(?:morning|afternoon|evening))?(?:\s+at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?)?/i);
    if (m) return clean(m[0]).toLowerCase();
    const m2 = String(text).match(/\bat\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i);
    return m2 ? clean(m2[0]).toLowerCase() : null;
  }
  function extractUrgency(text) {
    if (/\b(urgent|emergency|asap|as soon as possible|right away|today|tonight|no heat|no cooling|in pain|hurts a lot|severe)\b/i.test(text)) return 'urgent, same day if possible';
    if (/\b(this week|soon|next few days)\b/i.test(text)) return 'soon, within a few days';
    if (/\b(no rush|routine|whenever|next week|not urgent)\b/i.test(text)) return 'routine, no rush';
    return null;
  }
  function extractLocation(text) {
    let m = String(text).match(/\b(?:in|near|at)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)(?:\s*,\s*([A-Z]{2}))?\b/);
    if (m && !/^(Pain|The|My|This|Town)$/i.test(m[1])) return clean(m[1] + (m[2] ? ', ' + m[2] : ''));
    m = String(text).match(/\bzip(?: code)?\s*(?:is\s*)?(\d{5})\b/i);
    if (m) return 'ZIP ' + m[1];
    m = String(text).match(/\b(\d{5})\b/);
    return m ? 'ZIP ' + m[1] : null;
  }

  class Receptionist {
    constructor(opts) {
      opts = opts || {};
      this.biz = BUSINESSES[opts.mode] || BUSINESSES.clinic;
      this.mode = this.biz.mode;
      this.afterHours = Boolean(opts.afterHours);
      this.stage = 'story';
      this.storyParts = [];
      this.data = { name: null, callback: null, service: null, preferredTime: null, urgency: null, location: null, notes: [] };
      this.transcript = [];
      this.silences = 0;
      this.phoneAttempts = 0;
      this.escalated = false;
      this.escalationReason = null;
      this.handoff = false;
      this.done = false;
      this.startedAt = new Date().toISOString();
    }

    greeting() {
      const base = this.afterHours
        ? 'Thanks for calling ' + this.biz.name + '. This is a demo of our AI receptionist, and our office is closed right now. Our hours are ' + this.biz.hours + '. I can take a message and have the team call you back, or flag anything urgent for a human.'
        : 'Thanks for calling ' + this.biz.name + '. This is a demo of our AI receptionist. I can help book a visit or pass a message to the team.';
      const ask = this.mode === 'clinic'
        ? ' Please tell me what is going on, in your own words. Take your time.'
        : ' Please tell me what is happening at home, in your own words. Take your time.';
      const text = base + ask;
      this.transcript.push({ who: 'assistant', text });
      return text;
    }

    reply(text, extra) {
      this.transcript.push({ who: 'assistant', text });
      return Object.assign({ replies: [text], stage: this.stage, done: this.done, escalated: this.escalated, handoff: this.handoff, summary: this.summary() }, extra || {});
    }

    handleSilence() {
      if (this.done) return this.reply('Thanks again for calling. Goodbye.');
      this.silences += 1;
      if (this.silences === 1) return this.reply('I am still here. Take your time, and tell me what you need when you are ready.');
      if (this.silences === 2) return this.reply('No rush at all. You can tell me the problem in a sentence, or say "human" and I will pass this to the team.');
      if (this.silences === 3) return this.reply('I do not want to keep you waiting. If you can, leave your name and callback number and the team will call you back. Or say "human" for a person.');
      return this.reply('I will leave this open for the team to follow up. If you are still there, just say what you need, or say "human".', { silenceCapReached: true });
    }

    detectEmergency(text) {
      if (this.mode === 'clinic' && CLINIC_EMERGENCY.test(text)) {
        this.escalated = true; this.handoff = true; this.done = true; this.stage = 'done';
        this.escalationReason = 'Possible medical emergency mentioned by caller';
        return 'That sounds like it could be an emergency. Please call emergency services now, 911 in the US, or go to your nearest emergency department. Do not wait for a callback from us. I am also flagging this for a human on our team right away.';
      }
      if (this.mode === 'home') {
        for (const d of HOME_DANGER) {
          if (d.re.test(text)) {
            this.escalated = true; this.handoff = true; this.done = true; this.stage = 'done';
            this.escalationReason = 'Home safety risk: ' + d.kind;
            return d.say;
          }
        }
      }
      return null;
    }

    guardrail(text) {
      const t = text.toLowerCase();
      if (this.mode === 'clinic') {
        if (/\b(should i take|what (medicine|medication|antibiotic)|diagnos|what is wrong with|is it infected|do i need (a )?root canal)\b/.test(t)) {
          return 'I cannot diagnose or give medical advice, and I do not want to guess with your health. A clinician needs to look at that. What I can do is book you in and note exactly what you told me, so the team is ready. Shall I take your details for an appointment?';
        }
        if (/\b(insurance|covered|coverage|copay|in network)\b/.test(t)) {
          return 'I cannot guarantee insurance coverage or what you would pay, because that depends on your plan and the treatment. The team can verify it before your visit. I will note your insurance question in the summary. Shall I take your details so they can check and call you back?';
        }
        if (/\b(how much|price|cost|quote|charge)\b/.test(t)) {
          return 'I cannot give an exact price before a clinician has examined you, because the right treatment can change the cost. The team can talk through options and costs at the visit, and I will note that you asked. Shall I book you in?';
        }
      } else {
        if (/\b(how much|price|cost|quote|charge|estimate)\b/.test(t)) {
          return 'I cannot give a fixed price over the phone, because it depends on what the technician finds on site, parts, and access. What I can do is book the visit, note that you want an estimate first, and the technician will confirm the price before any work starts. Shall I take your details?';
        }
        if (/\b(warranty|guarantee|guaranteed)\b/.test(t)) {
          return 'I cannot promise warranty terms here, because they depend on the job and parts. I will note your question for the team to confirm before work starts. Shall I take your details for a visit?';
        }
      }
      return null;
    }

    absorb(text) {
      const phone = extractPhone(text); if (phone) this.data.callback = phone;
      const name = extractName(text); if (name) this.data.name = name;
      const time = extractTime(text); if (time && !this.data.preferredTime) this.data.preferredTime = time;
      const urg = extractUrgency(text); if (urg && !this.data.urgency) this.data.urgency = urg;
      if (this.mode === 'home') { const loc = extractLocation(text); if (loc && !this.data.location) this.data.location = loc; }
      if (!this.data.service) {
        for (const [label, re] of this.biz.services) if (re.test(text)) { this.data.service = label; break; }
      }
    }

    nextQuestion() {
      const d = this.data;
      if (!d.service) { this.stage = 'service'; return this.mode === 'clinic'
        ? 'What would you like to book: a cleaning, a checkup, or help with a specific problem like pain or a chipped tooth?'
        : 'What do you need help with: heating or cooling, a leak, a clog, a water heater, or something else?'; }
      if (!d.urgency) { this.stage = 'urgency'; return 'How urgent is it: do you need someone today, within a few days, or is it routine with no rush?'; }
      if (!d.preferredTime) { this.stage = 'time'; return 'What time works best for you? For example, tomorrow morning, or Thursday afternoon.'; }
      if (this.mode === 'home' && !d.location) { this.stage = 'location'; return 'What area are you in? A suburb, town, or ZIP code is enough for now. We do not need your full address on this call.'; }
      if (!d.name) { this.stage = 'name'; return 'Can I take your name for the booking?'; }
      if (!d.callback) { this.stage = 'callback'; return 'And the best callback number for the team to reach you?'; }
      return this.confirm();
    }

    confirm() {
      this.stage = 'confirm';
      const d = this.data;
      const bits = [
        d.service ? 'a ' + d.service : 'a visit',
        d.preferredTime ? 'preferred time: ' + d.preferredTime : null,
        d.urgency ? 'urgency: ' + d.urgency : null,
        this.mode === 'home' && d.location ? 'area: ' + d.location : null,
        d.name ? 'name: ' + d.name : null,
        d.callback ? 'callback: ' + d.callback : null,
      ].filter(Boolean).join(', ');
      const when = this.afterHours ? 'The team will call you back when the office opens to confirm.' : 'The team will call to confirm the exact time.';
      return 'Let me check I have this right: ' + bits + '. ' + when + ' Is that correct? Say yes, or tell me what to change.';
    }

    finish(handoff) {
      this.done = true; this.stage = 'done'; this.handoff = Boolean(handoff);
      const d = this.data;
      const who = d.name ? ', ' + d.name.split(' ')[0] : '';
      const text = handoff
        ? 'Thank you' + who + '. I have passed your details and a summary of this call to a human on the team, and they will call you back' + (d.callback ? ' on ' + d.callback : '') + '. If things get worse before then, please call emergency services. Goodbye.'
        : 'Thank you' + who + '. Your request is noted and the team will call you back' + (d.callback ? ' on ' + d.callback : '') + ' to confirm. You will also get a summary of what we discussed. Goodbye.';
      return this.reply(text);
    }

    handle(raw) {
      const text = clean(raw);
      if (!text) return this.handleSilence();
      this.silences = 0;
      this.transcript.push({ who: 'caller', text });

      // Only a standalone goodbye ends the session. The same word inside a
      // longer story must never cut the caller off.
      if (/^(goodbye|bye|hang up|that is all,? goodbye)\.?$/i.test(text)) {
        if (this.storyParts.length && !this.done) return this.finish(this.handoff);
        this.done = true; this.stage = 'done';
        return this.reply('Thanks for calling ' + this.biz.name + '. Goodbye.');
      }

      const emergency = this.detectEmergency(text);
      if (emergency) { this.storyParts.push(text); this.absorb(text); return this.reply(emergency); }

      if (/^(human|real person|representative|operator)\.?$/i.test(text) || /\b(talk|speak) to (a )?(human|real person|someone|somebody)\b/i.test(text)) {
        this.handoff = true;
        if (!this.data.callback && !this.data.name) {
          this.stage = 'handoff-details';
          return this.reply('Of course. So the team can reach you, can I take your name and callback number? If you would rather not, just say "no" and I will still pass on what you told me.');
        }
        return this.finish(true);
      }
      if (this.stage === 'handoff-details') {
        this.absorb(text);
        return this.finish(true);
      }

      const guard = this.guardrail(text);
      if (guard) { this.data.notes.push('Caller asked: ' + text); this.absorb(text); this.stage = 'intake'; return this.reply(guard); }

      this.absorb(text);

      if (this.stage === 'story' || this.stage === 'story-more') {
        const doneCue = /\b(that'?s (all|it)|that is all|nothing else|no,? that'?s it|please book|book me|go ahead|yes please)\b/i.test(text);
        if (this.stage === 'story-more' && (doneCue || /^no\.?$/i.test(text))) {
          this.stage = 'intake';
          return this.reply('Thank you. Let me take a few details so the team can help. ' + this.nextQuestion());
        }
        this.storyParts.push(text);
        this.stage = 'story-more';
        const heard = text.length > 140 ? text.slice(0, 140).trim() + '...' : text;
        return this.reply('Thank you, I have that. You said: "' + heard + '" Is there anything else you want the team to know, or shall I take your details to book? Say "that is all" when you are ready.');
      }

      // Intake stages: accept the answer for the current question.
      if (this.stage === 'service' && !this.data.service) {
        this.data.service = text.toLowerCase().replace(/^(i need|i want|a|an|the)\s+/i, '').slice(0, 60);
      }
      if (this.stage === 'urgency' && !this.data.urgency) this.data.urgency = text.toLowerCase().slice(0, 60);
      if (this.stage === 'time' && !this.data.preferredTime) this.data.preferredTime = text.toLowerCase().slice(0, 60);
      if (this.stage === 'location' && !this.data.location) this.data.location = text.slice(0, 60);
      if (this.stage === 'name' && !this.data.name) {
        const n = text.replace(/^(my name is|name is|this is|i am|i'm)\s+/i, '').trim();
        if (/^[A-Za-z][A-Za-z' -]{1,40}$/.test(n)) this.data.name = n.replace(/\b\w/g, c => c.toUpperCase());
        else return this.reply('Sorry, I did not catch that name. Could you say your first and last name?');
      }
      if (this.stage === 'callback') {
        const phone = extractPhone(text);
        if (!phone) {
          this.phoneAttempts += 1;
          if (this.phoneAttempts >= 3) {
            this.data.notes.push('Callback number not captured after 3 attempts');
            this.stage = 'confirm';
            return this.reply('No problem, I could not get a valid callback number, so I will flag that for the team. ' + this.confirm());
          }
          return this.reply('That number does not look complete. Could you say the full callback number, including the area code?');
        }
        this.data.callback = phone;
      }
      if (this.stage === 'confirm') {
        if (/\b(yes|correct|that'?s right|sounds good|perfect)\b/i.test(text)) return this.finish(false);
        this.data.notes.push('Caller correction: ' + text);
        // Re-absorb may have updated fields above; ask again with new data.
        return this.reply('Thanks, I have updated that. ' + this.confirm());
      }
      this.stage = 'intake';
      return this.reply(this.nextQuestion());
    }

    summary() {
      const d = this.data;
      const story = this.storyParts.join(' ');
      const priority = this.escalated ? 'ESCALATED, human now' : (d.urgency && /urgent/.test(d.urgency) ? 'Urgent' : 'Normal');
      const obj = {
        business: this.biz.name + ' (' + this.biz.label + ', demo)',
        mode: this.mode,
        afterHours: this.afterHours,
        priority,
        escalated: this.escalated,
        escalationReason: this.escalationReason,
        handoffToHuman: this.handoff,
        callerStory: story || null,
        service: d.service, urgency: d.urgency, preferredTime: d.preferredTime,
        area: this.mode === 'home' ? d.location : undefined,
        name: d.name, callback: d.callback,
        notes: d.notes,
        startedAt: this.startedAt,
      };
      const lines = [
        'CALL SUMMARY, ' + obj.business,
        'Priority: ' + priority + (this.afterHours ? ' (after hours)' : ''),
        this.escalationReason ? 'Escalation: ' + this.escalationReason : null,
        'Caller said: ' + (story || 'not captured yet'),
        'Service: ' + (d.service || 'to confirm'),
        'Urgency: ' + (d.urgency || 'to confirm'),
        'Preferred time: ' + (d.preferredTime || 'to confirm'),
        this.mode === 'home' ? 'Area: ' + (d.location || 'to confirm') : null,
        'Name: ' + (d.name || 'to confirm'),
        'Callback: ' + (d.callback || 'to confirm'),
        d.notes.length ? 'Notes: ' + d.notes.join('; ') : null,
        'Next step: ' + (this.escalated ? 'Human calls back now. Caller was told to contact emergency services.' : 'Team calls back to confirm exact time.'),
      ].filter(Boolean);
      obj.text = lines.join('\n');
      obj.transcript = this.transcript.slice();
      return obj;
    }
  }

  return { Receptionist, BUSINESSES, validPhone, formatPhone, extractPhone };
});
