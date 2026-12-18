// Recognises an image from its first bytes, not from what the browser says.
// The stored Content-Type then always matches the file, so nobody can upload
// an HTML page that the storage serves as text/html. SVG is left out on
// purpose: it can carry scripts.
const signatures = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  {
    type: "image/png",
    ext: "png",
    test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  { type: "image/gif", ext: "gif", test: (b) => ["GIF87a", "GIF89a"].includes(b.toString("latin1", 0, 6)) },
  {
    type: "image/webp",
    ext: "webp",
    test: (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  },
];

export function detectImage(buffer) {
  if (!buffer || buffer.length < 12) return null;
  const match = signatures.find((s) => s.test(buffer));
  return match ? { type: match.type, ext: match.ext } : null;
}
