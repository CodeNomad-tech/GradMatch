import express from "express";
import { withTransaction } from "../db.js";
import { requireSeeker } from "../middleware.js";
import { audit } from "../security.js";

const MAX_QUESTIONS = 10;
const GRACE_SECONDS = 120;

function cooldownUntil(db, userId, assessment) {
  const last = db
    .prepare(
      "SELECT completed_at FROM attempts WHERE user_id = ? AND assessment_id = ? AND completed_at IS NOT NULL ORDER BY started_at DESC LIMIT 1"
    )
    .get(userId, assessment.id);
  if (!last) return null;
  const untilMs = new Date(last.completed_at).getTime() + assessment.retake_cooldown_hours * 3600 * 1000;
  return untilMs > Date.now() ? new Date(untilMs) : null;
}

function levelFromScore(score) {
  if (score >= 90) return 4;
  if (score >= 75) return 3;
  return 2;
}

function seededShuffle(arr, seed) {
  const copy = [...arr];
  let s = seed >>> 0 || 1;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function assessmentsRouter(db) {
  const router = express.Router();

  router.get("/assessments/", requireSeeker, (req, res) => {
    const assessments = db
      .prepare(
        `SELECT a.*, s.name AS skill_name, sc.kind AS skill_kind
         FROM assessments a
         JOIN skills s ON s.id = a.skill_id
         JOIN skill_categories sc ON sc.id = s.category_id
         WHERE a.is_active = 1
         ORDER BY s.name`
      )
      .all();

    const best = new Map();
    const completed = db
      .prepare("SELECT * FROM attempts WHERE user_id = ? AND completed_at IS NOT NULL ORDER BY score ASC")
      .all(req.user.id);
    for (const att of completed) best.set(att.assessment_id, att);

    const prof = db.prepare("SELECT id FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
    const mySkillIds = new Set(
      db.prepare("SELECT skill_id FROM graduate_skills WHERE profile_id = ?").all(prof.id).map((r) => r.skill_id)
    );

    const rows = assessments.map((a) => {
      const b = best.get(a.id);
      const cd = cooldownUntil(db, req.user.id, a);
      const qCount = db.prepare("SELECT COUNT(*) AS c FROM questions WHERE assessment_id = ?").get(a.id).c;
      return {
        id: a.id,
        title: a.title,
        description: a.description,
        skill_id: a.skill_id,
        skill_name: a.skill_name,
        skill_kind_display: a.skill_kind === "technical" ? "Technical" : "Professional / Soft",
        question_count: qCount,
        time_limit_minutes: a.time_limit_minutes,
        pass_mark: a.pass_mark,
        on_profile: mySkillIds.has(a.skill_id),
        best: b ? { id: b.id, score: b.score, passed: Boolean(b.passed) } : null,
        cooldown_until: cd ? cd.toISOString() : null,
      };
    });
    rows.sort((a, b) => Number(b.on_profile) - Number(a.on_profile) || a.skill_name.localeCompare(b.skill_name));
    res.json({ rows });
  });

  router.get("/assessments/history/", requireSeeker, (req, res) => {
    const rows = db
      .prepare(
        `SELECT att.*, a.title AS assessment_title, s.name AS skill_name
         FROM attempts att
         JOIN assessments a ON a.id = att.assessment_id
         JOIN skills s ON s.id = a.skill_id
         WHERE att.user_id = ? AND att.completed_at IS NOT NULL
         ORDER BY att.started_at DESC`
      )
      .all(req.user.id)
      .map((t) => ({
        id: t.id,
        assessment_id: t.assessment_id,
        assessment_title: t.assessment_title,
        skill_name: t.skill_name,
        score: t.score,
        passed: Boolean(t.passed),
        completed_at: t.completed_at,
      }));
    res.json({ attempts: rows });
  });

  router.post("/assessments/:pk/start/", requireSeeker, (req, res) => {
    const a = db.prepare("SELECT * FROM assessments WHERE id = ? AND is_active = 1").get(Number(req.params.pk));
    if (!a) return res.status(404).json({ detail: "Not found." });
    const until = cooldownUntil(db, req.user.id, a);
    if (until) {
      return res.status(400).json({ detail: `You can retake this assessment after ${until.toISOString().slice(0, 16).replace("T", " ")}.` });
    }
    const openAttempt = db
      .prepare("SELECT * FROM attempts WHERE user_id = ? AND assessment_id = ? AND completed_at IS NULL ORDER BY started_at DESC LIMIT 1")
      .get(req.user.id, a.id);
    if (openAttempt && Date.now() < new Date(openAttempt.started_at).getTime() + a.time_limit_minutes * 60 * 1000) {
      return res.json({ attempt_id: openAttempt.id });
    }
    const qIds = db.prepare("SELECT id FROM questions WHERE assessment_id = ?").all(a.id).map((r) => r.id);
    if (!qIds.length) return res.status(400).json({ detail: "This assessment has no questions yet." });
    const picked = seededShuffle(qIds, Date.now()).slice(0, MAX_QUESTIONS);
    const info = db
      .prepare("INSERT INTO attempts (user_id, assessment_id, question_ids, started_at) VALUES (?, ?, ?, ?)")
      .run(req.user.id, a.id, JSON.stringify(picked), new Date().toISOString());
    audit(db, req, "assessment_started", `assessment=${a.id}`);
    return res.status(201).json({ attempt_id: Number(info.lastInsertRowid) });
  });

  router.all("/assessments/attempt/:pk/", requireSeeker, (req, res) => {
    const attempt = db.prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?").get(Number(req.params.pk), req.user.id);
    if (!attempt) return res.status(404).json({ detail: "Not found." });
    if (attempt.completed_at) return res.json({ completed: true, attempt_id: attempt.id });

    const a = db.prepare("SELECT * FROM assessments WHERE id = ?").get(attempt.assessment_id);
    const deadlineMs = new Date(attempt.started_at).getTime() + a.time_limit_minutes * 60 * 1000;
    const qIds = JSON.parse(attempt.question_ids || "[]");
    const qRows = qIds.length
      ? db.prepare(`SELECT * FROM questions WHERE id IN (${qIds.map(() => "?").join(",")})`).all(...qIds)
      : [];
    const qMap = new Map(qRows.map((q) => [q.id, q]));
    const ordered = qIds.map((id) => qMap.get(id)).filter(Boolean);

    if (req.method === "POST") {
      const submitted = req.body?.answers && typeof req.body.answers === "object" ? req.body.answers : req.body || {};
      const late = Date.now() > deadlineMs + GRACE_SECONDS * 1000;
      const answers = {};
      let correct = 0;

      for (const q of ordered) {
        const raw = submitted[String(q.id)] ?? submitted[`q${q.id}`];
        const choices = db.prepare("SELECT * FROM choices WHERE question_id = ?").all(q.id);
        const validMap = new Map(choices.map((c) => [c.id, c]));
        const cid = raw !== null && raw !== undefined && raw !== "" ? Number.parseInt(raw, 10) : null;
        const choice = !Number.isNaN(cid) ? validMap.get(cid) : null;
        const isCorrect = Boolean(choice && choice.is_correct);
        answers[String(q.id)] = { choice: choice ? choice.id : null, correct: isCorrect };
        if (isCorrect && !late) correct += 1;
      }

      const score = ordered.length ? Math.round((correct / ordered.length) * 100) : 0;
      const passed = score >= a.pass_mark ? 1 : 0;
      const now = new Date().toISOString();

      withTransaction(db, () => {
        db.prepare("UPDATE attempts SET answers = ?, score = ?, passed = ?, completed_at = ? WHERE id = ?").run(
          JSON.stringify(answers),
          score,
          passed,
          now,
          attempt.id
        );
        if (passed) {
          const prof = db.prepare("SELECT id FROM graduate_profiles WHERE user_id = ?").get(req.user.id);
          const gs = db
            .prepare("SELECT * FROM graduate_skills WHERE profile_id = ? AND skill_id = ?")
            .get(prof.id, a.skill_id);
          const newLvl = levelFromScore(score);
          if (!gs) {
            db.prepare(
              "INSERT INTO graduate_skills (profile_id, skill_id, level, verified_by_assessment, assessment_score) VALUES (?, ?, ?, 1, ?)"
            ).run(prof.id, a.skill_id, newLvl, score);
          } else if (!gs.assessment_score || score >= gs.assessment_score) {
            db.prepare(
              "UPDATE graduate_skills SET verified_by_assessment = 1, assessment_score = ?, level = ? WHERE id = ?"
            ).run(score, newLvl, gs.id);
          }
        }
      });

      audit(db, req, "assessment_completed", `assessment=${a.id} score=${score}`);
      const warning = late ? "Time limit exceeded — answers submitted after the deadline were not counted." : null;
      return res.json({ completed: true, attempt_id: attempt.id, warning });
    }

    const questions = ordered.map((q) => {
      const ch = db.prepare("SELECT id, text FROM choices WHERE question_id = ?").all(q.id);
      return { id: q.id, text: q.text, choices: seededShuffle(ch, attempt.id + q.id) };
    });

    return res.json({
      completed: false,
      attempt_id: attempt.id,
      assessment: { id: a.id, title: a.title, time_limit_minutes: a.time_limit_minutes, pass_mark: a.pass_mark },
      deadline_iso: new Date(deadlineMs).toISOString(),
      questions,
    });
  });

  router.get("/assessments/attempt/:pk/result/", requireSeeker, (req, res) => {
    const attempt = db
      .prepare(
        `SELECT att.*, a.title AS assessment_title, a.pass_mark, a.retake_cooldown_hours, a.skill_id, s.name AS skill_name
         FROM attempts att
         JOIN assessments a ON a.id = att.assessment_id
         JOIN skills s ON s.id = a.skill_id
         WHERE att.id = ? AND att.user_id = ? AND att.completed_at IS NOT NULL`
      )
      .get(Number(req.params.pk), req.user.id);
    if (!attempt) return res.status(404).json({ detail: "Not found." });

    const qIds = JSON.parse(attempt.question_ids || "[]");
    const qRows = qIds.length ? db.prepare(`SELECT id, text FROM questions WHERE id IN (${qIds.map(() => "?").join(",")})`).all(...qIds) : [];
    const qMap = new Map(qRows.map((q) => [q.id, q]));
    const answers = JSON.parse(attempt.answers || "{}");
    const review = Object.entries(answers)
      .filter(([qid]) => qMap.has(Number(qid)))
      .map(([qid, v]) => ({ question: qMap.get(Number(qid)).text, correct: Boolean(v.correct) }));

    const cd = cooldownUntil(db, req.user.id, {
      id: attempt.assessment_id,
      retake_cooldown_hours: attempt.retake_cooldown_hours,
    });

    res.json({
      attempt: {
        id: attempt.id,
        score: attempt.score,
        passed: Boolean(attempt.passed),
        completed_at: attempt.completed_at,
        assessment: {
          id: attempt.assessment_id,
          title: attempt.assessment_title,
          pass_mark: attempt.pass_mark,
          skill_id: attempt.skill_id,
          skill_name: attempt.skill_name,
        },
      },
      review,
      cooldown_until: cd ? cd.toISOString() : null,
    });
  });

  return router;
}
