"use strict";
/* Skills — v9.13.0. On-disk reusable skill store (%APPDATA%\Aura\skills.json),
   the portable slice of Hermes' "closed learning loop": after completing a
   repeatable multi-step task the agent saves a named skill (name, one-line
   description, ordered steps using its tools, and when to reuse it) and reads
   it back in later sessions instead of re-improvising. Hard bounds mirror both
   platforms so a runaway / prompt-injected model cannot grow the system prompt
   forever or fill the disk: max 30 skills, safe name 1..40 chars, desc<=200,
   steps<=4000, triggers<=200. Same-name saves overwrite; over-cap evicts the
   oldest (FIFO). */
const MAX_SKILLS = 30;
const MAX_NAME = 40;
const MAX_DESC = 200;
const MAX_STEPS = 4000;
const MAX_TRIGGERS = 200;
/* Persian/Arabic letters allowed so skill names stay readable for the model. */
const NAME_RE = /^[A-Za-z0-9\u0600-\u06FF_\-]{1,40}$/;

function cleanSkill(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    name: String(s.name || "").trim(),
    description: String(s.description || "").trim(),
    steps: String(s.steps || "").trim(),
    triggers: String(s.triggers || "").trim(),
  };
}

/* Return a bounded, de-duplicated, valid-only snapshot (does not mutate). */
function sanitizeSkills(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const s = cleanSkill(raw);
    if (!s.name || s.name.length > MAX_NAME || !NAME_RE.test(s.name)) continue;
    if (!s.description || s.description.length > MAX_DESC) continue;
    if (!s.steps || s.steps.length > MAX_STEPS) continue;
    s.triggers = s.triggers.slice(0, MAX_TRIGGERS);
    if (out.some(function (x) { return x.name.toLowerCase() === s.name.toLowerCase(); })) continue;
    out.push(s);
    if (out.length >= MAX_SKILLS) break;
  }
  return out;
}

/* Add (validate, same-name overwrite, FIFO-evict oldest) in place on `list`.
   Mirrors Android's SkillsStore.add: overwrite same-name, append the new
   skill, then evict the OLDEST while over the cap. */
function addSkill(list, raw) {
  const s = cleanSkill(raw);
  if (!s.name || s.name.length > MAX_NAME || !NAME_RE.test(s.name)) {
    return { ok: false, msg: "نام مهارت فقط حروف/عدد/_- می‌تواند باشد (حداکثر " + MAX_NAME + " نویسه)" };
  }
  if (!s.description || s.description.length > MAX_DESC) {
    return { ok: false, msg: "توضیح مهارت باید ۱ تا " + MAX_DESC + " نویسه باشد" };
  }
  if (!s.steps || s.steps.length > MAX_STEPS) {
    return { ok: false, msg: "مرحله‌ها باید ۱ تا " + MAX_STEPS + " نویسه باشند" };
  }
  s.triggers = s.triggers.slice(0, MAX_TRIGGERS);
  if (!list || !Array.isArray(list)) return { ok: false, msg: "مخزن مهارت در دسترس نیست" };
  const lower = s.name.toLowerCase();
  for (let i = list.length - 1; i >= 0; i--) {
    if (String(list[i].name || "").toLowerCase() === lower) list.splice(i, 1);
  }
  list.push(s);
  while (list.length > MAX_SKILLS) list.shift();
  return { ok: true, msg: "" };
}

function removeSkill(list, name) {
  if (!list || !Array.isArray(list)) return false;
  const n = String(name || "").trim();
  const idx = list.findIndex(function (s) { return s.name.toLowerCase() === n.toLowerCase(); });
  if (idx === -1) return false;
  list.splice(idx, 1);
  return true;
}

/* Compact, bounded text for the system prompt. */
function skillsPrompt(list) {
  const s = sanitizeSkills(list);
  if (!s.length) return "(مهارتی ذخیره نشده)";
  return s.map(function (x) {
    return "- " + x.name + ": " + x.description.slice(0, 80) +
      " (مراحل: " + String(x.steps).split(/\n/).filter(Boolean).length + ")";
  }).join("\n");
}

/* Full readable dump for list_skills / get_skill results. */
function fullSkillText(x) {
  return "نام: " + x.name + "\nتوضیح: " + x.description + "\nمراحل:\n" + x.steps + "\nکاربرد: " + x.triggers;
}

function getSkill(list, name) {
  const n = String(name || "").trim();
  if (!n) return null;
  return (Array.isArray(list) ? list : []).find(function (s) { return s.name.toLowerCase() === n.toLowerCase(); }) || null;
}

module.exports = {
  MAX_SKILLS, MAX_NAME, MAX_DESC, MAX_STEPS, MAX_TRIGGERS,
  cleanSkill, sanitizeSkills, addSkill, removeSkill, skillsPrompt, fullSkillText, getSkill,
};
