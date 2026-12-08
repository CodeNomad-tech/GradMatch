import { EventEmitter } from "node:events";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { createApp } from "../app.js";

export const PW = "Str0ng#Passw0rd";

function buildMultipart(fieldName, fileName, contentType, buffer) {
  const boundary = "----GradMatchTestBoundary7MA4YWxkTrZu0gW";
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${fileName}"\r\nContent-Type: ${contentType}\r\n\r\n`,
    "utf8"
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  return {
    boundary,
    body: Buffer.concat([head, buffer, tail]),
  };
}

function invokeApp(app, { method, urlPath, headers, rawBody }) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = urlPath;
    req.headers = {};
    for (const [k, v] of Object.entries(headers || {})) {
      req.headers[k.toLowerCase()] = v;
    }
    if (rawBody) {
      req.headers["content-length"] = String(rawBody.length);
    }

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);
    const emitter = new EventEmitter();

    res.assignSocket(socket);
    res.write = (chunk, encoding, cb) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      return origWrite(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      if (chunk && typeof chunk !== "function") {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      }
      const r = origEnd(chunk, encoding, cb);
      emitter.emit("done");
      return r;
    };

    emitter.once("done", () => {
      const buf = Buffer.concat(chunks);
      const text = buf.toString("utf8");
      const rawHeaders = res.getHeaders();
      const hdrMap = new Map();
      for (const [k, v] of Object.entries(rawHeaders)) {
        hdrMap.set(k.toLowerCase(), Array.isArray(v) ? v.join(", ") : String(v));
      }
      const setCookieRaw = rawHeaders["set-cookie"];
      const setCookieList = Array.isArray(setCookieRaw) ? setCookieRaw : setCookieRaw ? [String(setCookieRaw)] : [];
      hdrMap.getSetCookie = () => setCookieList;
      resolve({ status: res.statusCode, headers: hdrMap, text });
    });

    app(req, res, (err) => {
      if (err) reject(err);
      else if (!res.writableEnded) {
        res.statusCode = 404;
        res.end("Not Found");
      }
    });

    if (rawBody) req.push(rawBody);
    req.push(null);
  });
}

export async function createTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "gradmatch-test-"));
  const outbox = [];
  const app = createApp({
    dbPath: path.join(tmpDir, "test.sqlite"),
    privateMediaRoot: path.join(tmpDir, "private_media"),
    sendMail: (msg) => outbox.push(msg),
    autoSeed: false,
  });

  const createClient = () => {
    let cookie = "";
    let csrfToken = "";

    const req = async (urlPath, { method = "GET", body = undefined, headers = {}, file = null } = {}) => {
      const m = method.toUpperCase();
      if (!["GET", "HEAD", "OPTIONS"].includes(m) && !csrfToken) {
        await req("/api/auth/csrf/");
      }
      const h = { ...headers };
      if (cookie) h.cookie = cookie;
      if (!["GET", "HEAD", "OPTIONS"].includes(m)) h["x-csrftoken"] = csrfToken;

      let rawBody = null;
      if (file) {
        const mp = buildMultipart(file.field || "cv", file.name || "cv.pdf", file.type || "application/pdf", file.buffer);
        h["content-type"] = `multipart/form-data; boundary=${mp.boundary}`;
        rawBody = mp.body;
      } else if (body !== undefined) {
        h["content-type"] = "application/json";
        rawBody = Buffer.from(JSON.stringify(body), "utf8");
      }

      const res = await invokeApp(app, { method: m, urlPath, headers: h, rawBody });
      const setCookie = res.headers.getSetCookie();
      if (setCookie.length) {
        cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
      }
      let json = null;
      try {
        json = JSON.parse(res.text);
        if (json?.csrfToken) csrfToken = json.csrfToken;
      } catch {
        // non-JSON
      }
      return { status: res.status, headers: res.headers, text: res.text, json };
    };

    return {
      get: (p, opts) => req(p, { ...opts, method: "GET" }),
      post: (p, body, opts) => req(p, { ...opts, method: "POST", body }),
      del: (p, opts) => req(p, { ...opts, method: "DELETE" }),
      postFile: (p, file) => req(p, { method: "POST", file }),
    };
  };

  return {
    app,
    db: app.locals.db,
    outbox,
    createClient,
    close: async () => {
      app.locals.db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}
