import fs from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express from "express";
import { ROOT_DIR, openDatabase } from "./db.js";
import { consentMiddleware, csrfProtection, securityHeaders, sessionMiddleware } from "./middleware.js";
import { accountsRouter } from "./routes/accounts.js";
import { assessmentsRouter } from "./routes/assessments.js";
import { dashboardRouter } from "./routes/dashboard.js";
import { mttRouter } from "./routes/mtt.js";
import { opportunitiesRouter } from "./routes/opportunities.js";
import { profilesRouter } from "./routes/profiles.js";
import { seedCatalogue } from "./seedCatalogue.js";

export function createApp({
  dbPath = process.env.SQLITE_PATH || path.join(ROOT_DIR, "gradmatch.sqlite"),
  privateMediaRoot = process.env.PRIVATE_MEDIA_ROOT || path.join(ROOT_DIR, "private_media"),
  maxUploadSize = 5 * 1024 * 1024,
  sendMail = ({ to, subject, text }) => {
    console.log(`\n--- EMAIL TO: ${to} ---\nSubject: ${subject}\n${text}\n----------------------\n`);
  },
  autoSeed = true,
} = {}) {
  const db = openDatabase(dbPath);
  if (autoSeed) {
    seedCatalogue(db);
  }

  const app = express();
  app.locals.db = db;

  app.use(securityHeaders);
  app.use(cookieParser());
  app.use(express.json({ limit: "6mb" }));
  app.use(sessionMiddleware(db));
  app.use(csrfProtection);
  app.use(consentMiddleware);

  const api = express.Router();
  api.use(accountsRouter(db, { sendMail, privateMediaRoot }));
  api.use(profilesRouter(db, { privateMediaRoot, maxUploadSize }));
  api.use(assessmentsRouter(db));
  api.use(opportunitiesRouter(db));
  api.use(mttRouter(db));
  api.use(dashboardRouter(db));

  app.use("/api", api);

  const distDir = path.join(ROOT_DIR, "dist");
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api/")) return next();
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) return res.sendFile(indexFile);
      return next();
    });
  }

  return app;
}
