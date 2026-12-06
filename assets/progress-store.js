/*
 * Progress storage behind a small async interface.
 *
 * Today: LocalProgressStore keeps completed module ids in this browser (localStorage).
 * Later: an ApiProgressStore with the same methods will talk to our own server
 * (e.g. GET/PUT /api/v1/progress). Pages only use window.UAVProgress, so swapping the
 * implementation is a one-line change at the bottom of this file.
 *
 * Interface (all methods return Promises):
 *   getDone()                -> Promise<Set<string>>   ids of completed modules
 *   setDone(id, isDone)      -> Promise<void>
 *   getChecks(prefix)        -> Promise<Set<string>>   checked checklist items
 *   setCheck(id, isChecked)  -> Promise<void>
 *   getQuiz(moduleId)        -> Promise<{correct,total,ts}|null>  best quiz result
 *   setQuiz(moduleId, res)   -> Promise<void>                       keeps the best of old/new
 *   getAllQuiz()             -> Promise<{moduleId: result}>
 *   getTasks(moduleId)       -> Promise<{taskId: true}>              solved numeric tasks
 *   setTask(moduleId, taskId, solved) -> Promise<void>
 *   getAllTasks()            -> Promise<{moduleId: {taskId: true}}>
 *   addLabResult(summary)    -> Promise<boolean>  imported grader result (uav-lab-result/1 summary);
 *                                                  ticks summary.marks, false if already imported
 *   getLabResults()          -> Promise<Array>    imported grader results, newest first
 *   getEvidence()            -> Promise<{id: entry}>  evidence per lab criterion (docs/PROGRESS-STATUSES.md):
 *                                                  {src:"record", t?, v?, ts} or {src:"grader", key, ts}
 *   setEvidence(id, entry)   -> Promise<boolean>  saves a record for a criterion (entry null deletes it);
 *                                                  false if refused (bad id/entry, or a grader entry is there)
 *   getBlocks()              -> Promise<{blockId: {correct,total,ts,attempts,last}}>  practice control tests
 *   setBlock(blockId, res)   -> Promise<void>    keeps the best of old/new, counts attempts (docs/CONTROL-TESTS.md)
 *   getQuals()               -> Promise<{id: record}>  imported qualification records (docs/COMPETENCIES.md)
 *   addQual(rec)             -> Promise<string|null>  stores a record already checked by UAVCompetencies.normQual;
 *                                                  returns its id (the same file imported twice keeps one copy)
 *   removeQual(id)           -> Promise<void>
 *   reset()                  -> Promise<void>                       wipe everything (student asked)
 */
(function () {
  "use strict";

  var KEY = "uav-student:progress:v1";

  var EVIDENCE_ID = /^[a-z0-9-]{1,64}:(lab|cap):\d{1,2}$/;

  function graderEvidence(ev, id, key) {
    if (typeof id !== "string" || !EVIDENCE_ID.test(id) || (ev[id] && ev[id].src === "grader")) return;
    ev[id] = { src: "grader", key: String(key || ""), ts: 0 };
  }

  // a record as the student entered it: text (3-300 characters) and/or numeric values; null if unusable
  function cleanRecord(e) {
    if (!e || typeof e !== "object") return null;
    var out = { src: "record", ts: Date.now() };
    if (typeof e.t === "string" && e.t.trim().length >= 3) out.t = e.t.trim().slice(0, 300);
    if (e.v && typeof e.v === "object") {
      var v = {}, n = 0;
      Object.keys(e.v).slice(0, 12).forEach(function (k) {
        if (/^[a-z][a-z0-9_]{0,31}$/.test(k) && typeof e.v[k] === "number" && isFinite(e.v[k])) { v[k] = e.v[k]; n++; }
      });
      if (n) out.v = v;
    }
    return out.t || out.v ? out : null;
  }

  function LocalProgressStore() {}

  LocalProgressStore.prototype._read = function () {
    try {
      var raw = window.localStorage.getItem(KEY);
      var data = raw ? JSON.parse(raw) : {};
      var out = { done: data.done || [], checks: data.checks || [], quiz: data.quiz || {}, tasks: data.tasks || {},
                  labs: data.labs || [], quals: (data.quals && typeof data.quals === "object" && !Array.isArray(data.quals)) ? data.quals : {}, blocks: (data.blocks && typeof data.blocks === "object" && !Array.isArray(data.blocks)) ? data.blocks : {}, evidence: (data.evidence && typeof data.evidence === "object" && !Array.isArray(data.evidence)) ? data.evidence : {} };
      // documents written before evidence existed: imported grader marks become grader evidence (idempotent)
      out.labs.forEach(function (l) { (l && l.marks || []).forEach(function (m) { graderEvidence(out.evidence, m, l.key); }); });
      return out;
    } catch (e) {
      return { done: [], checks: [], quiz: {}, tasks: {}, labs: [], quals: {}, blocks: {}, evidence: {} };
    }
  };

  LocalProgressStore.prototype._write = function (data) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      /* private mode or storage disabled: progress simply isn't remembered */
    }
  };

  LocalProgressStore.prototype.getDone = function () {
    return Promise.resolve(new Set(this._read().done));
  };

  LocalProgressStore.prototype.setDone = function (id, isDone) {
    var data = this._read();
    var set = new Set(data.done);
    if (isDone) set.add(id); else set.delete(id);
    data.done = Array.from(set);
    this._write(data);
    return Promise.resolve();
  };

  LocalProgressStore.prototype.getChecks = function (prefix) {
    var all = this._read().checks;
    return Promise.resolve(new Set(all.filter(function (c) { return c.indexOf(prefix) === 0; })));
  };

  LocalProgressStore.prototype.setCheck = function (id, isChecked) {
    var data = this._read();
    var set = new Set(data.checks);
    if (isChecked) set.add(id); else set.delete(id);
    data.checks = Array.from(set);
    this._write(data);
    return Promise.resolve();
  };

  LocalProgressStore.prototype.getQuiz = function (moduleId) {
    return Promise.resolve(this._read().quiz[moduleId] || null);
  };

  LocalProgressStore.prototype.setQuiz = function (moduleId, result) {
    var data = this._read();
    var old = data.quiz[moduleId];
    var better = !old || (result.correct / result.total) >= (old.correct / old.total);
    if (better) data.quiz[moduleId] = result;
    data.quiz[moduleId].attempts = (old && old.attempts ? old.attempts : 0) + 1;
    data.quiz[moduleId].last = result.ts;
    this._write(data);
    return Promise.resolve();
  };

  LocalProgressStore.prototype.getAllQuiz = function () {
    return Promise.resolve(this._read().quiz);
  };

  LocalProgressStore.prototype.getTasks = function (moduleId) {
    return Promise.resolve(this._read().tasks[moduleId] || {});
  };

  LocalProgressStore.prototype.setTask = function (moduleId, taskId, solved) {
    var data = this._read();
    var m = data.tasks[moduleId] || {};
    if (solved) m[taskId] = true; else delete m[taskId];
    data.tasks[moduleId] = m;
    this._write(data);
    return Promise.resolve();
  };

  LocalProgressStore.prototype.getAllTasks = function () {
    return Promise.resolve(this._read().tasks);
  };

  LocalProgressStore.prototype.addLabResult = function (r) {
    var data = this._read();
    var key = r.grader + "|" + r.labs.join(",") + "|" + r.sha256;
    if (data.labs.some(function (x) { return x.key === key; })) return Promise.resolve(false);
    data.labs.unshift(Object.assign({ key: key }, r));
    var set = new Set(data.checks);
    r.marks.forEach(function (m) { set.add(m); graderEvidence(data.evidence, m, key); });
    data.checks = Array.from(set);
    this._write(data);
    return Promise.resolve(true);
  };

  LocalProgressStore.prototype.getLabResults = function () {
    return Promise.resolve(this._read().labs);
  };

  LocalProgressStore.prototype.getEvidence = function () {
    return Promise.resolve(this._read().evidence);
  };

  LocalProgressStore.prototype.setEvidence = function (id, entry) {
    if (typeof id !== "string" || !EVIDENCE_ID.test(id)) return Promise.resolve(false);
    var data = this._read();
    if (data.evidence[id] && data.evidence[id].src === "grader") return Promise.resolve(false);   // a log outranks a record
    if (entry === null) delete data.evidence[id];
    else {
      var rec = cleanRecord(entry);
      if (!rec) return Promise.resolve(false);
      data.evidence[id] = rec;
    }
    this._write(data);
    return Promise.resolve(true);
  };

  LocalProgressStore.prototype.getBlocks = function () {
    return Promise.resolve(this._read().blocks);
  };

  LocalProgressStore.prototype.setBlock = function (blockId, result) {
    if (!/^[a-z0-9-]{1,64}$/.test(String(blockId)) || !result || !(result.total > 0)) return Promise.resolve();
    var data = this._read();
    var old = data.blocks[blockId];
    var res = { correct: result.correct, total: result.total, ts: result.ts || Date.now() };
    var better = !old || (res.correct / res.total) >= (old.correct / old.total);
    var next = better ? res : { correct: old.correct, total: old.total, ts: old.ts };
    next.attempts = (old && old.attempts ? old.attempts : 0) + 1;
    next.last = res.ts;
    data.blocks[blockId] = next;
    this._write(data);
    return Promise.resolve();
  };

  var QUAL_MAX = 30;
  function qualId(r) {
    return [r.direction, r.mode, r.date, String(r.reviewer || "").toLowerCase().replace(/[^a-z0-9\u0400-\u04ff]+/g, "-")].join(":").slice(0, 160);
  }
  LocalProgressStore.prototype.getQuals = function () {
    return Promise.resolve(this._read().quals);
  };
  LocalProgressStore.prototype.addQual = function (rec) {
    if (!rec || typeof rec !== "object" || !rec.direction) return Promise.resolve(null);
    var data = this._read(), id = qualId(rec);
    if (!data.quals[id] && Object.keys(data.quals).length >= QUAL_MAX) return Promise.resolve(null);
    data.quals[id] = rec;
    this._write(data);
    return Promise.resolve(id);
  };
  LocalProgressStore.prototype.removeQual = function (id) {
    var data = this._read();
    delete data.quals[id];
    this._write(data);
    return Promise.resolve();
  };

  LocalProgressStore.prototype.reset = function () {
    try { window.localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    return Promise.resolve();
  };

  window.UAVProgress = new LocalProgressStore();
})();
