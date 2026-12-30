// Contact form end to end through the Worker: form -> queue -> cron -> provider.
import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { createEmptyMigratedDatabase } from "../src/test-harness.mjs";
import { enqueueSaleMail } from "../src/mail/outbox.mjs";

const SETTINGS = {
  SALE_MAIL_ENABLED: "1",
  SALE_MAIL_FROM: "no-reply@lifecode.iai.one",
  SALE_MAIL_SELLER_NAME: "Bên bán thử nghiệm",
  SALE_MAIL_SELLER_ADDRESS: "Địa chỉ thử nghiệm",
  SALE_MAIL_SELLER_TAX_ID: "MST-THU-01",
  SALE_MAIL_SUPPORT: "support@example.com",
  SALE_MAIL_OWNER: "owner@example.com",
};
const ORDER = { orderCode: "LC-TEST01", productName: "Tín hiệu nền", amountMinor: 1500000, currency: "VND" };

function database() {
  const harness = createEmptyMigratedDatabase();
  return { db: harness.d1Mock, sqlite: harness.sqlite };
}
const rows = (sqlite) => sqlite.prepare("SELECT * FROM sale_mail_outbox ORDER BY rowid").all();


const FORM = { name: "Người Thử", email: "visitor@example.com", topic: "support", message: "Dòng một\nDòng hai: bấm https://evil.example", lang: "en" };

function call(env, { method = "POST", body = FORM, origin = "https://lifecode.iai.one", ip = "203.0.113.5", type = "application/json" } = {}) {
  const headers = { Origin: origin, "CF-Connecting-IP": ip };
  if (method === "POST") headers["Content-Type"] = type;
  return worker.fetch(new Request("https://life-code-api.example/api/v1/contact", { method, headers, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined }), env);
}
async function cron(env) {
  const waiting = [];
  await worker.scheduled({ scheduledTime: Date.now() }, env, { waitUntil: (p) => waiting.push(p) });
  await Promise.all(waiting);
}
// Stands in for the Cloudflare send_email binding.
function mailbox() {
  const sent = [];
  return { sent, send: async (message) => ({ messageId: `p-${sent.push(message)}` }) };
}

test("E2E: a contact message reaches the owner and the sender gets a fixed receipt", async () => {
  const { db, sqlite } = database();
  const provider = mailbox();
  const env = { LIFE_CODE_DB: db, SALE_EMAIL: provider, ...SETTINGS };
  assert.equal((await (await call(env, { method: "GET" })).json()).available, true);

  const response = await call(env);
  assert.equal(response.status, 202);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), "https://lifecode.iai.one");
  const { ticket } = await response.json();
  assert.match(ticket, /^LC-[A-Z2-9]{10}$/);

  await cron(env);
  await cron(env);
  const { sent } = provider;
  assert.equal(sent.length, 2);
  const owner = sent.find((m) => m.to === "owner@example.com");
  const ack = sent.find((m) => m.to === "visitor@example.com");
  assert.equal(owner.replyTo, "visitor@example.com");
  assert.deepEqual(ack.from, { email: "no-reply@lifecode.iai.one", name: "Life Code" });
  assert.ok(owner.text.includes("Dòng hai"));
  assert.ok(owner.text.includes(ticket));
  assert.ok(ack.subject.includes(ticket));
  assert.match(ack.text, /^Hello,/);
  for (const own of ["Người Thử", "Dòng một", "evil.example"]) {
    assert.ok(!ack.text.includes(own) && !ack.html.includes(own) && !ack.subject.includes(own), own);
  }
  assert.deepEqual(rows(sqlite).map((r) => [r.status, r.payload_json]), [["sent", "{}"], ["sent", "{}"]]);
});

test("E2E: not configured means no form, no stored message and no provider call", async () => {
  const { db, sqlite } = database();
  // The binding alone, without the settings, must not send.
  const provider = mailbox();
  const env = { LIFE_CODE_DB: db, SALE_EMAIL: provider };
  assert.equal((await (await call(env, { method: "GET" })).json()).available, false);
  assert.equal((await call(env)).status, 503);
  await enqueueSaleMail(db, { event: "order_received", orderId: "ord_1", to: "buyer@example.com", data: ORDER });
  await cron(env);
  assert.equal(provider.sent.length, 0);
  assert.deepEqual(rows(sqlite).map((r) => r.status), ["queued"]);
});

test("E2E: the form refuses bad, automated and repeated input", async () => {
  const { db, sqlite } = database();
  const env = { LIFE_CODE_DB: db, SALE_EMAIL: mailbox(), ...SETTINGS };
  for (const [name, options, status] of [
    ["foreign origin", { origin: "https://evil.example" }, 403],
    ["wrong type", { type: "text/plain", ip: "203.0.113.10" }, 415],
    ["not json", { body: "{", ip: "203.0.113.11" }, 400],
    ["too large", { body: { ...FORM, message: "x".repeat(9000) }, ip: "203.0.113.12" }, 413],
    ["bad topic", { body: { ...FORM, topic: "x" }, ip: "203.0.113.13" }, 400],
    ["header in email", { body: { ...FORM, email: "a@example.com\r\nBcc: b@example.com" }, ip: "203.0.113.14" }, 400],
    ["empty message", { body: { ...FORM, message: "   " }, ip: "203.0.113.15" }, 400],
    ["delete", { method: "DELETE", ip: "203.0.113.16" }, 405],
  ]) {
    assert.equal((await call(env, options)).status, status, name);
  }
  assert.equal((await call(env, { body: { ...FORM, website: "http://spam" }, ip: "203.0.113.20" })).status, 202);
  assert.equal(rows(sqlite).length, 0);

  // One stranger's address can only be made to receive three receipts an hour, from any IP.
  const statuses = [];
  for (let i = 0; i < 4; i += 1) statuses.push((await call(env, { ip: `198.51.100.${i}` })).status);
  assert.deepEqual(statuses, [202, 202, 202, 429]);
  assert.equal(rows(sqlite).filter((r) => r.event === "contact_ack").length, 3);

  const sameIp = [];
  for (let i = 0; i < 6; i += 1) sameIp.push((await call(env, { body: { ...FORM, email: `v${i}@example.com` }, ip: "192.0.2.1" })).status);
  assert.deepEqual(sameIp, [202, 202, 202, 202, 202, 429]);
});

test("E2E: all visitors together cannot send more than thirty messages an hour", async () => {
  const { db, sqlite } = database();
  const env = { LIFE_CODE_DB: db, SALE_EMAIL: mailbox(), ...SETTINGS };
  let accepted = 0;
  for (let i = 0; i < 33; i += 1) {
    const response = await call(env, { body: { ...FORM, email: `all${i}@example.com` }, ip: `198.18.0.${i}` });
    if (response.status === 202) accepted += 1;
    else assert.equal(response.status, 429);
  }
  assert.equal(accepted, 30);
  assert.equal(rows(sqlite).length, 60);
});
