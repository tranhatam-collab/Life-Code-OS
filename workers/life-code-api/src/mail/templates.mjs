// Vietnamese and English text for every mail the sale can send.
// Rendering uses only the stored data and the configuration, never the clock,
// so a retry produces the same message and the provider can recognise it.
import { MailInputError, block, code, email, line, money, siteUrl, timestamp } from "./validate.mjs";

const DISCLAIMER = {
  vi: "Life Code không phải bói toán, không phải công cụ phán quyết định mệnh và không thay thế ý chí, lựa chọn hoặc trách nhiệm sống của con người.",
  en: "Life Code is not fortune-telling or a verdict on your destiny, and it does not replace your own will, choices or responsibility.",
};

const PROBLEMS = {
  underpaid: { vi: "số tiền nhận được thấp hơn số tiền của đơn", en: "the amount received is lower than the order amount" },
  overpaid: { vi: "số tiền nhận được cao hơn số tiền của đơn", en: "the amount received is higher than the order amount" },
  unmatched: { vi: "nội dung chuyển khoản không khớp mã đơn", en: "the transfer reference does not match the order code" },
  expired: { vi: "đơn đã quá hạn thanh toán", en: "the order passed its payment deadline" },
};

const L = (vi, en) => ({ vi, en });

function orderLines(data, lang) {
  const out = [`${lang === "vi" ? "Mã đơn" : "Order"}: ${code(data.orderCode, "orderCode")}`];
  if (data.productName !== undefined) out.push(`${lang === "vi" ? "Sản phẩm" : "Product"}: ${line(data.productName, "productName", 120)}`);
  if (data.amountMinor !== undefined) out.push(`${lang === "vi" ? "Số tiền" : "Amount"}: ${money(data.amountMinor, data.currency)}`);
  return out;
}

function requireFields(data, fields) {
  for (const field of fields) if (data[field] === undefined) throw new MailInputError(field);
}

/**
 * Money instructions appear only when the caller names the approval they rest on.
 * Without one the mail says they come later; a half-filled block is refused.
 */
function paymentLines(instructions, lang) {
  if (instructions === undefined || instructions === null) {
    return [
      lang === "vi"
        ? "Thư này chưa kèm hướng dẫn thanh toán. Xin đừng chuyển tiền cho đến khi bạn nhận được hướng dẫn chính thức từ chúng tôi."
        : "This email does not include payment instructions. Please do not send money until you receive official instructions from us.",
    ];
  }
  line(instructions.approvalId, "paymentInstructions.approvalId", 80);
  const vi = lang === "vi";
  return [
    vi ? "Thông tin chuyển khoản:" : "Bank transfer details:",
    `  ${vi ? "Ngân hàng" : "Bank"}: ${line(instructions.bankName, "paymentInstructions.bankName", 80)}`,
    `  ${vi ? "Số tài khoản" : "Account number"}: ${line(instructions.accountNumber, "paymentInstructions.accountNumber", 40)}`,
    `  ${vi ? "Chủ tài khoản" : "Account holder"}: ${line(instructions.accountName, "paymentInstructions.accountName", 120)}`,
    `  ${vi ? "Nội dung" : "Reference"}: ${line(instructions.transferContent, "paymentInstructions.transferContent", 80)}`,
  ];
}

const BUYER = {
  order_received: {
    required: ["orderCode", "productName", "amountMinor"],
    subject: (d) => L(`Life Code đã nhận đơn ${d.orderCode}`, `Life Code received order ${d.orderCode}`),
    body: (d, lang) => [
      lang === "vi" ? "Chúng tôi đã nhận đơn của bạn." : "We have received your order.",
      "",
      ...orderLines(d, lang),
      "",
      ...paymentLines(d.paymentInstructions, lang),
    ],
  },
  payment_confirmed: {
    required: ["orderCode", "productName", "amountMinor", "paidAt"],
    subject: (d) => L(`Đã nhận thanh toán cho đơn ${d.orderCode}`, `Payment received for order ${d.orderCode}`),
    body: (d, lang) => [
      lang === "vi" ? "Chúng tôi đã xác nhận khoản thanh toán của bạn." : "We have confirmed your payment.",
      "",
      ...orderLines(d, lang),
      `${lang === "vi" ? "Thời điểm" : "Received"}: ${timestamp(d.paidAt, "paidAt")}`,
      "",
      lang === "vi" ? "Thư này là xác nhận đã nhận tiền, không phải hóa đơn giá trị gia tăng." : "This email confirms receipt of payment. It is not a VAT invoice.",
    ],
  },
  payment_problem: {
    required: ["orderCode", "problem"],
    subject: (d) => L(`Cần kiểm tra thanh toán của đơn ${d.orderCode}`, `Payment for order ${d.orderCode} needs checking`),
    body: (d, lang) => {
      const problem = Object.hasOwn(PROBLEMS, d.problem) ? PROBLEMS[d.problem] : null;
      if (!problem) throw new MailInputError("problem");
      return [
        lang === "vi" ? `Đơn của bạn chưa hoàn tất vì ${problem.vi}.` : `Your order is not complete because ${problem.en}.`,
        "",
        ...orderLines(d, lang),
        "",
        lang === "vi"
          ? "Xin đừng chuyển thêm tiền. Hãy trả lời thư này để chúng tôi cùng bạn đối chiếu."
          : "Please do not send another payment. Reply to this email so we can check it with you.",
      ];
    },
  },
  report_ready: {
    required: ["orderCode", "productName", "reportUrl"],
    subject: (d) => L(`Báo cáo Life Code của bạn đã sẵn sàng (${d.orderCode})`, `Your Life Code report is ready (${d.orderCode})`),
    body: (d, lang) => [
      lang === "vi" ? "Báo cáo của bạn đã sẵn sàng. Mở tại:" : "Your report is ready. Open it here:",
      siteUrl(d.reportUrl, "reportUrl"),
      "",
      ...orderLines(d, lang),
      "",
      lang === "vi" ? "Liên kết này dành riêng cho bạn, xin đừng chuyển tiếp." : "This link is personal to you. Please do not forward it.",
    ],
  },
  refund_requested: {
    required: ["orderCode", "amountMinor"],
    subject: (d) => L(`Đã nhận yêu cầu hoàn tiền cho đơn ${d.orderCode}`, `Refund request received for order ${d.orderCode}`),
    body: (d, lang) => [
      lang === "vi"
        ? "Chúng tôi đã nhận yêu cầu hoàn tiền của bạn. Đây chưa phải xác nhận đã hoàn tiền; chúng tôi sẽ báo kết quả bằng thư."
        : "We have received your refund request. This does not mean the money has been returned yet. We will email you the outcome.",
      "",
      ...orderLines(d, lang),
    ],
  },
  refund_completed: {
    required: ["orderCode", "amountMinor", "refundedAt"],
    subject: (d) => L(`Đã hoàn tiền cho đơn ${d.orderCode}`, `Refund sent for order ${d.orderCode}`),
    body: (d, lang) => [
      lang === "vi" ? "Chúng tôi đã hoàn tiền cho bạn." : "We have sent your refund.",
      "",
      ...orderLines(d, lang),
      `${lang === "vi" ? "Thời điểm" : "Sent"}: ${timestamp(d.refundedAt, "refundedAt")}`,
      "",
      lang === "vi" ? "Thời gian tiền về tài khoản tùy ngân hàng của bạn." : "When it reaches your account depends on your bank.",
    ],
  },
  data_deletion_completed: {
    required: ["requestCode"],
    subject: () => L("Đã xóa dữ liệu Life Code theo yêu cầu của bạn", "Your Life Code data has been deleted as requested"),
    body: (d, lang) => [
      lang === "vi" ? "Yêu cầu xóa dữ liệu của bạn đã hoàn tất." : "Your data deletion request is complete.",
      "",
      `${lang === "vi" ? "Mã yêu cầu" : "Request"}: ${code(d.requestCode, "requestCode")}`,
    ],
  },
  // Sent to an address nobody has verified: it must carry none of the sender's own words.
  contact_ack: {
    required: ["ticketCode"],
    subject: (d) => L(`Life Code đã nhận liên hệ ${d.ticketCode}`, `Life Code received your message ${d.ticketCode}`),
    body: (d, lang) => [
      lang === "vi"
        ? "Chúng tôi đã nhận một lời nhắn gửi từ biểu mẫu liên hệ trên lifecode.iai.one với địa chỉ email này."
        : "We received a message sent with this email address through the contact form on lifecode.iai.one.",
      "",
      `${lang === "vi" ? "Mã tiếp nhận" : "Reference"}: ${code(d.ticketCode, "ticketCode")}`,
      "",
      lang === "vi" ? "Nếu bạn không gửi, hãy bỏ qua thư này." : "If you did not send it, you can ignore this email.",
    ],
  },
};

// Internal mail to the seller. Vietnamese only, and no card or bank data.
const OWNER = {
  owner_order_notice: {
    required: ["orderCode", "kind"],
    subject: (d) => `[Life Code] ${line(d.kind, "kind", 40)}: ${d.orderCode}`,
    body: (d) => [`Việc: ${line(d.kind, "kind", 40)}`, ...orderLines(d, "vi"), "", "Kiểm tra trong trang quản trị trước khi xử lý tiền."],
  },
  owner_contact_message: {
    required: ["ticketCode", "name", "fromEmail", "topic", "message"],
    subject: (d) => `[Life Code] Liên hệ ${code(d.ticketCode, "ticketCode")}`,
    body: (d) => [
      `Mã: ${d.ticketCode}`,
      `Người gửi: ${line(d.name, "name", 80)}`,
      `Email: ${email(d.fromEmail, "fromEmail")} (chưa xác minh)`,
      `Chủ đề: ${line(d.topic, "topic", 60)}`,
      "",
      "Nội dung người dùng gửi:",
      block(d.message, "message"),
    ],
  },
};

export const BUYER_EVENTS = Object.freeze(Object.keys(BUYER));
export const OWNER_EVENTS = Object.freeze(Object.keys(OWNER));

const escapeHtml = (value) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function toHtml(lines, linkLine) {
  const rows = lines.map((row) => {
    if (row === "") return "<br>";
    if (row === linkLine) return `<p style="margin:0"><a href="${escapeHtml(row)}">${escapeHtml(row)}</a></p>`;
    return `<p style="margin:0;white-space:pre-wrap">${escapeHtml(row)}</p>`;
  });
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">${rows.join("")}</body></html>`;
}

/** @returns {{subject: string, text: string, html: string}} */
export function renderMail(event, { locale: lang = "vi", data, seller, sellerAddress, sellerTaxId, support }) {
  const buyer = Object.hasOwn(BUYER, event) ? BUYER[event] : null;
  const owner = Object.hasOwn(OWNER, event) ? OWNER[event] : null;
  const template = buyer || owner;
  if (!template) throw new MailInputError("event");
  if (!data || typeof data !== "object") throw new MailInputError("data");
  requireFields(data, template.required);

  if (owner) {
    const lines = owner.body(data);
    return { subject: owner.subject(data), text: lines.join("\n"), html: toHtml(lines) };
  }

  const language = lang === "en" ? "en" : "vi";
  const body = buyer.body(data, language);
  const lines = [
    language === "vi" ? "Chào bạn," : "Hello,",
    "",
    ...body,
    "",
    ...(event === "contact_ack" || event === "data_deletion_completed" ? [] : [DISCLAIMER[language], ""]),
    line(seller, "seller", 160),
    line(sellerAddress, "sellerAddress", 240),
    `${language === "vi" ? "Mã số thuế" : "Tax ID"}: ${line(sellerTaxId, "sellerTaxId", 40)}`,
    `${language === "vi" ? "Hỗ trợ" : "Support"}: ${email(support, "support")}`,
  ];
  const link = data.reportUrl ? siteUrl(data.reportUrl, "reportUrl") : undefined;
  return { subject: buyer.subject(data)[language], text: lines.join("\n"), html: toHtml(lines, link) };
}
