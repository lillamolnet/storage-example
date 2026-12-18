import { randomUUID, createHash, timingSafeEqual } from "node:crypto";
import express from "express";
import multer from "multer";
import { createPool, migrate, listImages, countImages, getImage, insertImage, deleteImage } from "./db.js";
import { createStorage } from "./storage.js";
import { detectImage } from "./images.js";
import { indexPage } from "./views.js";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_CAPTION = 200;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set. See the README for the variables this app needs.`);
    process.exit(1);
  }
  return value;
}

const port = Number(process.env.PORT || 4000);
const databaseUrl = requireEnv("DATABASE_URL");
const bucket = requireEnv("BUCKET_NAME");
const uploadPassword = process.env.UPLOAD_PASSWORD || "";
const maxImages = Number(process.env.MAX_IMAGES || 100);

const pool = createPool(databaseUrl);
const storage = createStorage(bucket);

await migrate(pool);

const app = express();
app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 5, fieldSize: 1024 },
});

const sha256 = (s) => createHash("sha256").update(s).digest();

function passwordOk(given) {
  if (!uploadPassword) return true;
  return timingSafeEqual(sha256(String(given || "")), sha256(uploadPassword));
}

async function renderIndex(res, { status = 200, error } = {}) {
  const [rows, total] = await Promise.all([listImages(pool), countImages(pool)]);
  const images = await Promise.all(
    rows.map(async (row) => ({ ...row, url: await storage.signedUrl(row.object_key) })),
  );
  res
    .status(status)
    .type("html")
    .send(indexPage({ images, total, maxImages, passwordRequired: Boolean(uploadPassword), error }));
}

app.get("/", async (_req, res) => {
  await renderIndex(res);
});

app.post("/images", upload.single("image"), async (req, res) => {
  if (!passwordOk(req.body.password)) return renderIndex(res, { status: 403, error: "Wrong password." });

  if ((await countImages(pool)) >= maxImages) {
    return renderIndex(res, { status: 409, error: "The gallery is full. Delete an image first." });
  }

  const detected = detectImage(req.file?.buffer);
  if (!detected) {
    return renderIndex(res, { status: 400, error: "Only JPEG, PNG, GIF and WebP images can be uploaded." });
  }

  const id = randomUUID();
  const objectKey = `images/${id}.${detected.ext}`;
  const caption = String(req.body.caption || "").trim().slice(0, MAX_CAPTION);
  const filename = String(req.file.originalname || `image.${detected.ext}`).slice(0, 200);

  // The file first and then the row, so a row never points at a missing file.
  // If the row can't be saved, the file is removed again.
  await storage.put(objectKey, req.file.buffer, detected.type);
  try {
    await insertImage(pool, {
      id,
      objectKey,
      caption,
      filename,
      contentType: detected.type,
      sizeBytes: req.file.size,
    });
  } catch (err) {
    await storage.remove(objectKey).catch(() => {});
    throw err;
  }

  console.log(`uploaded ${objectKey} (${req.file.size} bytes)`);
  res.redirect(303, "/");
});

app.post("/images/:id/delete", async (req, res) => {
  if (!passwordOk(req.body.password)) return renderIndex(res, { status: 403, error: "Wrong password." });

  const image = /^[0-9a-f-]{36}$/.test(req.params.id) ? await getImage(pool, req.params.id) : undefined;
  if (image) {
    // Deleting an object that is already gone counts as success in S3, so a
    // delete that stopped halfway can be run again.
    await storage.remove(image.object_key);
    await deleteImage(pool, image.id);
    console.log(`deleted ${image.object_key}`);
  }
  res.redirect(303, "/");
});

// Healthy only when both the database and the bucket answer, so that a
// missing or wrong connection stops the deploy instead of showing up later
// in the browser.
const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

app.get("/health", async (_req, res) => {
  const checks = await Promise.allSettled([
    withTimeout(pool.query("SELECT 1"), 3000),
    withTimeout(storage.check(), 3000),
  ]);
  // A HEAD answer has no body, so the SDK only knows the HTTP status.
  const describe = (err) => {
    const name = err?.Code || err?.code || (err?.name && !["Error", "Unknown"].includes(err.name) ? err.name : err?.message);
    const status = err?.$metadata?.httpStatusCode;
    return [name || "unknown", status && `HTTP ${status}`].filter(Boolean).join(", ");
  };
  const [db, s3] = checks.map((c) => (c.status === "fulfilled" ? "ok" : `error: ${describe(c.reason)}`));
  const healthy = db === "ok" && s3 === "ok";
  if (!healthy) console.error(`health check failed: database ${db}, bucket ${s3}`);
  res.status(healthy ? 200 : 503).json({ database: db, bucket: s3 });
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? "The image is larger than 5 MB." : "The upload was not accepted.";
    return renderIndex(res, { status: 400, error: message }).catch(() => res.status(400).send(message));
  }
  console.error(err);
  res.status(500).type("text").send("Something went wrong. See the app's logs.");
});

const server = app.listen(port, () => console.log(`storage-example listening on port ${port}, bucket ${bucket}`));

// On a deploy the old container gets SIGTERM. Finish the requests in flight,
// then close the database connections.
process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down");
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 10_000).unref();
});
