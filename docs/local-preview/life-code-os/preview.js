const levels = [
  ["Self Signal", "Nhìn lại những dữ kiện đầu tiên, xác định một điều đáng quan sát và chọn trọng tâm cho 30 ngày.", "Review your starting inputs, choose a pattern to observe, and set a focus for the next 30 days."],
  ["Inner Architecture", "Sắp xếp những câu hỏi về giá trị, động lực và cách bạn thay đổi khi hoàn cảnh đổi khác.", "Organize questions about your values, motivations, and responses to change."],
  ["Behavior Code", "Nhìn lại cách bạn ra quyết định, làm việc và phục hồi từ những điều đã ghi nhận.", "Review decisions, work rhythms and recovery using observations you have recorded."],
  ["Work & Wealth Code", "Xem lại lựa chọn nghề nghiệp và thói quen quản lý nguồn lực qua những việc bạn đã trải qua.", "Reflect on work choices and resource habits through your own experience."],
  ["Relationship Field", "Ghi lại những tương tác quan trọng và điều bạn muốn thử thay đổi trong cách kết nối.", "Record important interactions and consider what you might change in how you connect."],
  ["Life Timeline", "Đặt những mốc đời sống đã ghi nhận cạnh nhau để nhìn rõ bối cảnh và diễn biến.", "Place recorded life events next to one another to see their context and sequence."],
  ["Body Intelligence", "Theo dõi những quan sát bạn tự ghi về nhịp sinh hoạt, vận động và nghỉ ngơi.", "Track your own observations about routines, movement, and rest."],
  ["Mission Path", "Làm rõ điều đáng dành thời gian và một hướng đóng góp bạn muốn thử theo đuổi.", "Clarify what deserves your time and a contribution you would like to explore."],
  ["Full Life Code", "Tổng hợp các góc nhìn thành một hồ sơ có thể đọc lại và cập nhật khi dữ kiện đổi.", "Bring the perspectives together in a profile you can revisit and update as inputs change."]
];

const profiles = [
  {name: "An Bình", nameTrace: "30 → 3", dateTrace: "22 → 4", vi: "Thử giữ một khung giờ học 20 phút và ghi lại số buổi thực hiện được trong tuần.", en: "Set aside a 20-minute study slot and record how many sessions you complete this week."},
  {name: "Lan", nameTrace: "9 → 9", dateTrace: "31 → 4", vi: "Thử ghi lại một việc đã ưu tiên mỗi ngày và xem lựa chọn đó giúp ích gì vào cuối tuần.", en: "Record one priority each day and review how those choices helped at the end of the week."}
];

const motion = matchMedia("(prefers-reduced-motion: reduce)");
const strings = [...document.querySelectorAll("[data-en]")].map(node => ({node, vi: node.textContent}));
const language = document.querySelector(".language");
const menu = document.querySelector(".menu-button");
const nav = document.querySelector("#nav");
const levelButtons = [...document.querySelectorAll("[data-level]")];
const profileButtons = [...document.querySelectorAll("[data-profile]")];
let locale = "vi";
let selectedLevel = 0;
let selectedProfile = 0;

function animate(panel) {
  if (motion.matches || !panel.animate) return;
  panel.getAnimations().forEach(animation => animation.cancel());
  panel.animate([{opacity: .55, transform: "translateY(5px)"}, {opacity: 1, transform: "none"}], {duration: 300, easing: "ease-out"});
}

function showLevel(index, withMotion = true) {
  selectedLevel = index;
  const [title, vi, en] = levels[index];
  levelButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  document.querySelector("#level-number").textContent = String(index + 1).padStart(2, "0");
  document.querySelector("#level-title").textContent = title;
  document.querySelector("#level-text").textContent = locale === "vi" ? vi : en;
  if (withMotion) animate(document.querySelector(".level-detail"));
}

function showProfile(index, withMotion = true) {
  selectedProfile = index;
  const profile = profiles[index];
  profileButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  document.querySelector("#report-name").textContent = profile.name;
  document.querySelector("#report-action").textContent = profile[locale];
  document.querySelector("#name-trace").textContent = profile.nameTrace;
  document.querySelector("#date-trace").textContent = profile.dateTrace;
  if (withMotion) animate(document.querySelector(".report-detail"));
}

levelButtons.forEach((button, i) => button.addEventListener("click", () => showLevel(i)));
profileButtons.forEach((button, i) => button.addEventListener("click", () => showProfile(i)));

language.addEventListener("click", () => {
  locale = locale === "vi" ? "en" : "vi";
  document.documentElement.lang = locale;
  strings.forEach(({node, vi}) => { node.textContent = locale === "vi" ? vi : node.dataset.en; });
  language.textContent = locale === "vi" ? "EN" : "VI";
  language.lang = locale === "vi" ? "en" : "vi";
  language.setAttribute("aria-label", locale === "vi" ? "Switch to English" : "Chuyển sang tiếng Việt");
  showLevel(selectedLevel, false);
  showProfile(selectedProfile, false);
});

function setMenu(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
nav.addEventListener("click", event => { if (event.target.closest("a")) setMenu(false); });
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});

if (!motion.matches && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("visible");
      observer.unobserve(entry.target);
    }
  }, {threshold: .12});
  document.documentElement.classList.add("motion-ready");
  document.querySelectorAll(".reveal").forEach(node => observer.observe(node));
}

const instrument = document.querySelector(".instrument");
const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
instrument.addEventListener("pointermove", event => {
  if (motion.matches || !finePointer.matches) return;
  const box = instrument.getBoundingClientRect();
  instrument.style.setProperty("--shift-x", ((event.clientX - box.left) / box.width - .5) * 20 + "px");
  instrument.style.setProperty("--shift-y", ((event.clientY - box.top) / box.height - .5) * 20 + "px");
});
instrument.addEventListener("pointerleave", () => {
  instrument.style.removeProperty("--shift-x");
  instrument.style.removeProperty("--shift-y");
});
