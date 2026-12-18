import pg from "pg";

// DATABASE_URL from lilla molnet ends in ?sslmode=require, and the database
// server has a certificate from Let's Encrypt for the name in the URL. pg
// encrypts the connection and verifies the certificate without any changes.
export function poolConfig(databaseUrl) {
  return { connectionString: databaseUrl, max: 5 };
}

export function createPool(databaseUrl) {
  const pool = new pg.Pool(poolConfig(databaseUrl));
  // An idle connection that drops (a database restart, for example) must not
  // crash the app. The next query gets a new connection.
  pool.on("error", (err) => console.error("database connection lost:", err.message));
  return pool;
}

// Runs at every start. Plain SQL that can run again, so no migration tool is
// needed for a single table.
export async function migrate(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS images (
      id          uuid PRIMARY KEY,
      object_key  text NOT NULL UNIQUE,
      caption     text NOT NULL DEFAULT '',
      filename    text NOT NULL,
      content_type text NOT NULL,
      size_bytes  integer NOT NULL,
      created_at  timestamptz NOT NULL DEFAULT now()
    )
  `);
}

export async function listImages(pool, limit = 50) {
  const { rows } = await pool.query(
    "SELECT * FROM images ORDER BY created_at DESC LIMIT $1",
    [limit],
  );
  return rows;
}

export async function countImages(pool) {
  const { rows } = await pool.query("SELECT count(*)::int AS n FROM images");
  return rows[0].n;
}

export async function getImage(pool, id) {
  const { rows } = await pool.query("SELECT * FROM images WHERE id = $1", [id]);
  return rows[0];
}

export async function insertImage(pool, image) {
  await pool.query(
    `INSERT INTO images (id, object_key, caption, filename, content_type, size_bytes)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [image.id, image.objectKey, image.caption, image.filename, image.contentType, image.sizeBytes],
  );
}

export async function deleteImage(pool, id) {
  await pool.query("DELETE FROM images WHERE id = $1", [id]);
}
