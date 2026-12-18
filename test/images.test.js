import { test } from "node:test";
import assert from "node:assert/strict";
import { detectImage } from "../src/images.js";

const pad = (bytes) => Buffer.concat([Buffer.from(bytes), Buffer.alloc(16)]);

test("recognises JPEG, PNG, GIF and WebP from their bytes", () => {
  assert.equal(detectImage(pad([0xff, 0xd8, 0xff, 0xe0])).type, "image/jpeg");
  assert.equal(detectImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).type, "image/png");
  assert.equal(detectImage(pad([...Buffer.from("GIF89a")])).type, "image/gif");
  assert.equal(detectImage(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")).type, "image/webp");
});

test("rejects HTML, SVG and short files", () => {
  assert.equal(detectImage(Buffer.from("<html><script>alert(1)</script></html>")), null);
  assert.equal(detectImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
  assert.equal(detectImage(Buffer.from([0xff, 0xd8])), null);
  assert.equal(detectImage(undefined), null);
});
