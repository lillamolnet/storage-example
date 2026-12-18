import { test } from "node:test";
import assert from "node:assert/strict";
// pg's own parser, installed with pg, so the test checks what pg will do.
import { parse } from "pg-connection-string";
import { poolConfig } from "../src/db.js";

const base = "postgres://u:p@db.example:6432/app";
const sslOf = (url) => parse(poolConfig(url).connectionString).ssl;

test("sslmode=require encrypts and verifies the certificate", () => {
  assert.deepEqual(sslOf(`${base}?sslmode=require`), {});
});

test("the URL is passed to pg as it is", () => {
  const url = `${base}?sslmode=require&application_name=x`;
  assert.equal(poolConfig(url).connectionString, url);
});
