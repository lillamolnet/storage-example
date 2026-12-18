const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const formatSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

const layout = (title, body) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
  :root { color-scheme: light dark; --muted: #6b7280; --line: #d1d5db; }
  body { font-family: system-ui, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; line-height: 1.5; }
  h1 { margin-bottom: 0.25rem; }
  .muted { color: var(--muted); }
  form.upload { display: grid; gap: 0.5rem; max-width: 420px; padding: 1rem; border: 1px solid var(--line); border-radius: 8px; margin: 1.5rem 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem; }
  figure { margin: 0; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
  figure img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
  figcaption { padding: 0.5rem 0.75rem; font-size: 0.9rem; }
  figcaption form { display: inline; }
  .error { padding: 0.75rem 1rem; border: 1px solid #dc2626; border-radius: 8px; }
</style>
</head>
<body>
${body}
</body>
</html>`;

export function indexPage({ images, total, maxImages, passwordRequired, error }) {
  const passwordField = passwordRequired
    ? `<label>Password <input type="password" name="password" required></label>`
    : "";

  const full = total >= maxImages;
  const uploadForm = full
    ? `<p class="muted">The gallery is full (${maxImages} images). Delete one to upload more.</p>`
    : `<form class="upload" method="post" action="/images" enctype="multipart/form-data">
  ${passwordField}
  <label>Image (JPEG, PNG, GIF or WebP, at most 5 MB)
    <input type="file" name="image" accept="image/jpeg,image/png,image/gif,image/webp" required></label>
  <label>Caption <input type="text" name="caption" maxlength="200"></label>
  <button type="submit">Upload</button>
</form>`;

  const cards = images
    .map(
      (img) => `<figure>
  <a href="${escape(img.url)}"><img src="${escape(img.url)}" alt="${escape(img.caption || img.filename)}" loading="lazy"></a>
  <figcaption>
    ${img.caption ? `<div>${escape(img.caption)}</div>` : ""}
    <div class="muted">${escape(img.filename)} · ${formatSize(img.size_bytes)}</div>
    <form method="post" action="/images/${escape(img.id)}/delete">
      ${passwordRequired ? `<input type="password" name="password" placeholder="Password" required size="10">` : ""}
      <button type="submit">Delete</button>
    </form>
  </figcaption>
</figure>`,
    )
    .join("\n");

  return layout(
    "Storage example",
    `<h1>Storage example</h1>
<p class="muted">Images are stored in a private bucket and listed from Postgres. Each image is shown through a link that works for five minutes.</p>
${error ? `<p class="error">${escape(error)}</p>` : ""}
${uploadForm}
${images.length ? `<div class="grid">${cards}</div>` : `<p class="muted">No images yet.</p>`}`,
  );
}
