// Sale and contact mail: fake data, in-memory D1, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyMigratedDatabase } from "../src/test-harness.mjs";
import { readMailConfig } from "../src/mail/config.mjs";
import { dispatchSaleMail, enqueueOwnerMail, enqueueSaleMail } from "../src/mail/outbox.mjs";
import { createResendSender } from "../src/mail/resend.mjs";
import { BUYER_EVENTS, renderMail } from "../src/mail/templates.mjs";

const NOW = 1_800_000_000;
const SETTINGS = {
  SALE_MAIL_ENABLED: "1",
  RESEND_API_KEY: "test-key-not-real",
  SALE_MAIL_FROM: "no-reply@lifecode.iai.one",
  SALE_MAIL_SELLER_NAME: "Bên bán thử nghiệm",
  SALE_MAIL_SELLER_ADDRESS: "Địa chỉ thử nghiệm",
  SALE_MAIL_SELLER_TAX_ID: "MST-THU-01",
  SALE_MAIL_SUPPORT: "support@example.com",
  SALE_MAIL_OWNER: "owner@example.com",
};
const INSTRUCTIONS = {
  approvalId: "approval-0001",
  bankName: "Ngân hàng Thử",
  accountNumber: "0000000000",
  accountName: "TEN THU NGHIEM",
  transferContent: "LC TEST01",
};
const DATA = {
  order_received: { orderCode: "LC-TEST01", productName: "Tín hiệu nền", amountMinor: 1500000, currency: "VND" },
  payment_confirmed: { orderCode: "LC-TEST01", productName: "Tín hiệu nền", amountMinor: 1500000, currency: "VND", paidAt: "2026-12-30T10:00:00Z" },
  payment_problem: { orderCode: "LC-TEST01", problem: "underpaid" },
  report_ready: { orderCode: "LC-TEST01", productName: "Tín hiệu nền", reportUrl: "https://lifecode.iai.one/bao-cao-life-code?r=abc" },
  refund_requested: { orderCode: "LC-TEST01", amountMinor: 1999, currency: "USD" },
  refund_completed: { orderCode: "LC-TEST01", amountMinor: 1999, currency: "USD", refundedAt: "2026-12-31T10:00:00Z" },
  data_deletion_completed: { requestCode: "DEL-TEST01" },
  contact_ack: { ticketCode: "LC-ABCDEFGH23" },
};
const WHO = { seller: "Bên bán thử nghiệm", sellerAddress: "Địa chỉ thử nghiệm", sellerTaxId: "MST-THU-01", support: "support@example.com" };

function database() {
  const harness = createEmptyMigratedDatabase();
  return { db: harness.d1Mock, sqlite: harness.sqlite };
}
const rows = (sqlite) => sqlite.prepare("SELECT * FROM sale_mail_outbox ORDER BY rowid").all();
function recorder(outcomes = []) {
  const calls = [];
  const send = async (message) => {
    calls.push(message);
    return outcomes.shift() || { ok: true, id: `id-${calls.length}` };
  };
  return { calls, send };
}
const queue = (db, over = {}) =>
  enqueueSaleMail(db, { event: "order_received", orderId: "ord_1", to: "buyer@example.com", locale: "vi", data: DATA.order_received, now: NOW, ...over });

test("mail stays off unless every setting is present and well formed", () => {
  assert.equal(readMailConfig({}).reason, "disabled");
  assert.equal(readMailConfig({ ...SETTINGS, SALE_MAIL_ENABLED: "true" }).reason, "disabled");
  for (const name of ["RESEND_API_KEY", "SALE_MAIL_FROM", "SALE_MAIL_SELLER_NAME", "SALE_MAIL_SELLER_ADDRESS", "SALE_MAIL_SELLER_TAX_ID", "SALE_MAIL_SUPPORT", "SALE_MAIL_OWNER"]) {
    const config = readMailConfig({ ...SETTINGS, [name]: " " });
    assert.equal(config.ready, false, name);
    assert.deepEqual(config.missing, [name]);
  }
  assert.equal(readMailConfig({ ...SETTINGS, SALE_MAIL_FROM: "a@b.com\r\nBcc: x@y.com" }).reason, "invalid");
  assert.equal(readMailConfig(SETTINGS).ready, true);
});

test("every buyer mail renders in Vietnamese and English with the seller and support address", () => {
  assert.deepEqual(Object.keys(DATA).sort(), [...BUYER_EVENTS].sort());
  for (const event of BUYER_EVENTS) {
    const vi = renderMail(event, { locale: "vi", data: DATA[event], ...WHO });
    const en = renderMail(event, { locale: "en", data: DATA[event], ...WHO });
    assert.notEqual(vi.subject, en.subject, event);
    for (const mail of [vi, en]) {
      assert.ok(mail.text.includes("support@example.com"), event);
      assert.ok(mail.text.includes("Bên bán thử nghiệm"), event);
      assert.ok(mail.text.includes("Địa chỉ thử nghiệm"), event);
      assert.ok(mail.text.includes("MST-THU-01"), event);
      assert.ok(mail.html.startsWith("<!doctype html>"), event);
    }
    assert.match(vi.text, /^Chào bạn,/);
    assert.match(en.text, /^Hello,/);
  }
  assert.match(renderMail("payment_confirmed", { locale: "vi", data: DATA.payment_confirmed, ...WHO }).text, /1\.500\.000 VND[\s\S]*không phải hóa đơn/);
  assert.match(renderMail("refund_completed", { locale: "en", data: DATA.refund_completed, ...WHO }).text, /19\.99 USD/);
  assert.match(renderMail("report_ready", { locale: "vi", data: DATA.report_ready, ...WHO }).text, /không phải bói toán/);
});

test("a mail with any required field missing is refused, not sent half empty", () => {
  for (const event of BUYER_EVENTS) {
    for (const field of Object.keys(DATA[event])) {
      const { [field]: removed, ...rest } = DATA[event];
      assert.throws(() => renderMail(event, { data: rest, ...WHO }), `${event} without ${field}`);
    }
  }
});

test("seller-only templates cannot be queued to an address chosen by the caller", async () => {
  const { db, sqlite } = database();
  await assert.rejects(queue(db, { event: "owner_order_notice", data: { orderCode: "LC-TEST01", kind: "payment_received" } }));
  await assert.rejects(queue(db, { event: "owner_contact_message", data: { ticketCode: "LC-ABCDEFGH23", name: "a", fromEmail: "a@example.com", topic: "support", message: "m" } }));
  assert.equal(rows(sqlite).length, 0);
});

test("a buyer mail cannot be rendered with part of the seller block missing", () => {
  for (const part of Object.keys(WHO)) {
    const { [part]: removed, ...rest } = WHO;
    for (const event of BUYER_EVENTS) assert.throws(() => renderMail(event, { data: DATA[event], ...rest }), `${event} without ${part}`);
  }
});

test("an order mail gives no money instructions unless they name an approval", () => {
  const without = renderMail("order_received", { locale: "vi", data: DATA.order_received, ...WHO }).text;
  assert.match(without, /đừng chuyển tiền/);
  assert.ok(!without.includes("0000000000"));
  const withApproval = renderMail("order_received", { locale: "vi", data: { ...DATA.order_received, paymentInstructions: INSTRUCTIONS }, ...WHO }).text;
  assert.ok(withApproval.includes("0000000000"));
  assert.ok(withApproval.includes("LC TEST01"));
  assert.ok(!withApproval.includes("đừng chuyển tiền"));
  for (const field of Object.keys(INSTRUCTIONS)) {
    const broken = { ...INSTRUCTIONS, [field]: "" };
    assert.throws(() => renderMail("order_received", { data: { ...DATA.order_received, paymentInstructions: broken }, ...WHO }), field);
  }
});

test("links, amounts and text that could mislead are refused", () => {
  for (const reportUrl of ["https://evil.example/x", "http://lifecode.iai.one/x", "https://lifecode.iai.one.evil.example/x", "https://a@lifecode.iai.one/x", "javascript:alert(1)"]) {
    assert.throws(() => renderMail("report_ready", { data: { ...DATA.report_ready, reportUrl }, ...WHO }), reportUrl);
  }
  for (const amountMinor of [0, -1, 1.5, "100"]) {
    assert.throws(() => renderMail("order_received", { data: { ...DATA.order_received, amountMinor }, ...WHO }), String(amountMinor));
  }
  assert.throws(() => renderMail("order_received", { data: { ...DATA.order_received, currency: "BTC" }, ...WHO }));
  assert.throws(() => renderMail("order_received", { data: { ...DATA.order_received, productName: "x\nSố tài khoản: 999" }, ...WHO }));
  assert.throws(() => renderMail("payment_problem", { data: { orderCode: "LC-TEST01", problem: "toString" }, ...WHO }));
  assert.throws(() => renderMail("constructor", { data: {}, ...WHO }));
  const html = renderMail("order_received", { data: { ...DATA.order_received, productName: "<img src=x onerror=1>" }, ...WHO }).html;
  assert.ok(!html.includes("<img"));
});

test("queuing is once per order event, and different content never replaces the first", async () => {
  const { db, sqlite } = database();
  const first = await queue(db);
  const again = await queue(db);
  assert.deepEqual([first.status, again.status, again.id], ["queued", "queued", first.id]);
  const changed = await queue(db, { data: { ...DATA.order_received, amountMinor: 1 } });
  assert.equal(changed.status, "conflict");
  assert.equal(rows(sqlite).length, 1);
  assert.ok(rows(sqlite)[0].payload_json.includes("1500000"));
  await queue(db, { sequence: 2 });
  assert.equal(rows(sqlite).length, 2);
  for (const bad of [{ to: "a@b.com\r\nBcc: c@d.com" }, { to: "not-an-address" }, { event: "owner_order_notice" }, { orderId: "a b" }, { sequence: 0 }, { data: {} }]) {
    await assert.rejects(queue(db, bad), JSON.stringify(bad));
  }
  assert.equal(rows(sqlite).length, 2);
});

test("switched off, nothing is sent and nothing is lost", async () => {
  const { db, sqlite } = database();
  await queue(db);
  const { calls, send } = recorder();
  const result = await dispatchSaleMail(db, { ...SETTINGS, SALE_MAIL_ENABLED: "0" }, { sender: send, now: NOW });
  assert.equal(result.skipped, "disabled");
  assert.equal(calls.length, 0);
  assert.equal(rows(sqlite)[0].status, "queued");
  assert.equal(rows(sqlite)[0].attempts, 0);
});

test("a queued mail is sent once and its content is cleared afterwards", async () => {
  const { db, sqlite } = database();
  await queue(db);
  const { calls, send } = recorder();
  assert.equal((await dispatchSaleMail(db, SETTINGS, { sender: send, now: NOW })).sent, 1);
  assert.equal((await dispatchSaleMail(db, SETTINGS, { sender: send, now: NOW + 3600 })).sent, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].to, "buyer@example.com");
  assert.equal(calls[0].from, "no-reply@lifecode.iai.one");
  assert.equal(calls[0].replyTo, "support@example.com");
  assert.equal(calls[0].idempotencyKey, "lifecode/order_received/ord_1/1");
  const [row] = rows(sqlite);
  assert.deepEqual([row.status, row.payload_json, row.provider_id, row.lease_owner], ["sent", "{}", "id-1", null]);
  // The same event arriving again after sending is still the same mail.
  assert.equal((await queue(db)).status, "queued");
  assert.equal(rows(sqlite).length, 1);
});

test("a temporary failure waits, then retries the same message under the same key", async () => {
  const { db, sqlite } = database();
  await queue(db);
  const { calls, send } = recorder([{ ok: false, retryable: true, error: "network" }]);
  assert.equal((await dispatchSaleMail(db, SETTINGS, { sender: send, now: NOW })).retried, 1);
  assert.equal((await dispatchSaleMail(db, SETTINGS, { sender: send, now: NOW + 59 })).sent, 0);
  assert.equal(calls.length, 1);
  assert.equal((await dispatchSaleMail(db, SETTINGS, { sender: send, now: NOW + 60 })).sent, 1);
  assert.deepEqual(calls[1], calls[0]);
  assert.equal(rows(sqlite)[0].attempts, 2);
});

test("permanent errors, too many attempts and an expired key window stop for a person to check", async () => {
  const permanent = database();
  await queue(permanent.db);
  await dispatchSaleMail(permanent.db, SETTINGS, { sender: recorder([{ ok: false, retryable: false, error: "http_422_validation_error" }]).send, now: NOW });
  assert.deepEqual([rows(permanent.sqlite)[0].status, rows(permanent.sqlite)[0].attempts], ["failed", 1]);
  assert.ok(rows(permanent.sqlite)[0].payload_json.includes("LC-TEST01"), "a failed mail keeps its content");

  const tired = database();
  await queue(tired.db);
  const down = recorder(Array.from({ length: 10 }, () => ({ ok: false, retryable: true, error: "http_500_unknown" })));
  let now = NOW;
  for (let i = 0; i < 10; i += 1) {
    await dispatchSaleMail(tired.db, SETTINGS, { sender: down.send, now });
    now += 6 * 3600 + 1;
    if (rows(tired.sqlite)[0].status === "failed") break;
  }
  assert.equal(rows(tired.sqlite)[0].status, "failed");
  // Attempts stop at the key window even before the attempt cap.
  assert.ok(down.calls.length <= 6, String(down.calls.length));

  const quick = database();
  await queue(quick.db);
  const flaky = recorder(Array.from({ length: 10 }, () => ({ ok: false, retryable: true, error: "network" })));
  now = NOW;
  for (let i = 0; i < 10; i += 1) {
    await dispatchSaleMail(quick.db, SETTINGS, { sender: flaky.send, now });
    now = Math.max(rows(quick.sqlite)[0].next_attempt_at, now + 1);
  }
  assert.equal(flaky.calls.length, 6);
  assert.equal(rows(quick.sqlite)[0].status, "failed");

  const stale = database();
  await queue(stale.db);
  const lost = recorder([{ ok: false, retryable: true, error: "network" }]);
  await dispatchSaleMail(stale.db, SETTINGS, { sender: lost.send, now: NOW });
  await dispatchSaleMail(stale.db, SETTINGS, { sender: lost.send, now: NOW + 24 * 3600 });
  assert.equal(lost.calls.length, 1);
  assert.equal(rows(stale.sqlite)[0].last_error, "idempotency_window_expired");
});

test("with a staging allow list, other addresses are never handed to the provider", async () => {
  const { db, sqlite } = database();
  await queue(db);
  await queue(db, { orderId: "ord_2", to: "Allowed@example.com" });
  const { calls, send } = recorder();
  await dispatchSaleMail(db, { ...SETTINGS, SALE_MAIL_ALLOWLIST: "allowed@example.com" }, { sender: send, now: NOW });
  assert.deepEqual(calls.map((c) => c.to), ["Allowed@example.com"]);
  assert.equal(rows(sqlite).find((r) => r.to_address === "buyer@example.com").last_error, "not_in_allowlist");
});

test("sale mail is sent before contact mail that was queued earlier", async () => {
  const { db } = database();
  await queue(db, { event: "contact_ack", orderId: "LC-ABCDEFGH23", to: "visitor@example.com", data: DATA.contact_ack, now: NOW - 100 });
  await queue(db);
  const { calls, send } = recorder();
  await dispatchSaleMail(db, SETTINGS, { sender: send, now: NOW, limit: 1 });
  assert.deepEqual(calls.map((c) => c.to), ["buyer@example.com"]);
});

test("two cron runs at the same moment send one mail", async () => {
  const { db } = database();
  await queue(db);
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  const calls = [];
  const slow = async (message) => {
    calls.push(message);
    await gate;
    return { ok: true, id: "id" };
  };
  const one = dispatchSaleMail(db, SETTINGS, { sender: slow, now: NOW, workerId: "one" });
  const two = dispatchSaleMail(db, SETTINGS, { sender: slow, now: NOW, workerId: "two" });
  setTimeout(release, 20);
  const results = await Promise.all([one, two]);
  assert.equal(calls.length, 1);
  assert.equal(results[0].sent + results[1].sent, 1);
});

test("the provider adapter sends the idempotency key and keeps only an error code", async () => {
  const seen = [];
  const reply = (status, body) => async (url, init) => {
    seen.push({ url, init });
    return new Response(body === undefined ? "not json" : JSON.stringify(body), { status });
  };
  const message = { from: "no-reply@lifecode.iai.one", fromName: "Life Code", to: "buyer@example.com", replyTo: "support@example.com", subject: "s", text: "t", html: "h", idempotencyKey: "lifecode/x/1/1" };
  const send = (status, body) => createResendSender({ apiKey: "test-key-not-real", fetchImpl: reply(status, body) })(message);

  assert.deepEqual(await send(200, { id: "abc" }), { ok: true, id: "abc" });
  assert.equal(seen[0].url, "https://api.resend.com/emails");
  assert.equal(seen[0].init.headers["Idempotency-Key"], "lifecode/x/1/1");
  assert.equal(seen[0].init.headers.Authorization, "Bearer test-key-not-real");
  assert.deepEqual(JSON.parse(seen[0].init.body), { from: "Life Code <no-reply@lifecode.iai.one>", to: ["buyer@example.com"], reply_to: "support@example.com", subject: "s", text: "t", html: "h" });

  assert.equal((await send(200, undefined)).retryable, true);
  assert.deepEqual(await send(422, { name: "validation_error", message: "buyer@example.com is bad" }), { ok: false, retryable: false, error: "http_422_validation_error" });
  for (const status of [408, 429, 500, 503]) assert.equal((await send(status, { name: "x" })).retryable, true, String(status));
  assert.equal((await send(409, { name: "concurrent_idempotent_requests" })).retryable, true);
  assert.equal((await send(409, { name: "invalid_idempotent_request" })).retryable, false);
  const down = createResendSender({ apiKey: "k", fetchImpl: async () => { throw new Error("secret detail"); } });
  assert.deepEqual(await down(message), { ok: false, retryable: true, error: "network" });
});

test("owner mail goes only to the configured owner", async () => {
  const { db, sqlite } = database();
  await enqueueOwnerMail(db, SETTINGS, { event: "owner_order_notice", refId: "ord_1", data: { orderCode: "LC-TEST01", kind: "payment_received" }, now: NOW });
  assert.equal(rows(sqlite)[0].to_address, "owner@example.com");
  await assert.rejects(enqueueOwnerMail(db, {}, { event: "owner_order_notice", refId: "ord_2", data: { orderCode: "LC-TEST01", kind: "x" } }));
  await assert.rejects(enqueueOwnerMail(db, SETTINGS, { event: "contact_ack", refId: "ord_2", data: DATA.contact_ack }));
});
