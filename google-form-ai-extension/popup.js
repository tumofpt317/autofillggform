import { DEFAULT_SETTINGS, DEFAULT_USER_PROFILE, isProfileCompletelyEmpty } from "./mapper_core.js";

const statusEl = document.getElementById("status-bar");
const profileSelect = document.getElementById("sel-active-profile");

let profiles = [];
let activeProfileId = "profile_default";
let aiSettings = { ...DEFAULT_SETTINGS };

function setStatus(msg, color = "#38bdf8") {
  statusEl.style.color = color;
  statusEl.textContent = msg;
}

/**
 * Chuyển đổi các tab trên Popup
 */
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".pane").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`pane-${btn.dataset.tab}`).classList.add("active");
  });
});

/**
 * Gửi message tới Content Script trên tab đang mở; tự tiêm content_script.js nếu tab mở từ trước
 */
async function sendToActiveTab(payload) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("Không tìm thấy tab trình duyệt đang hoạt động.");

  try {
    return await chrome.tabs.sendMessage(tab.id, payload);
  } catch {
    // Tiêm bổ sung content_script.js nếu người dùng chưa tải lại trang sau khi cài Extension
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content_script.js"]
    });
    return await chrome.tabs.sendMessage(tab.id, payload);
  }
}

function updateProviderVisibility() {
  const prov = document.getElementById("ai-provider").value;
  document.getElementById("box-gemini").style.display = prov === "gemini" ? "block" : "none";
  document.getElementById("box-openai").style.display = prov === "openai" ? "block" : "none";
  document.getElementById("box-groq").style.display = prov === "groq" ? "block" : "none";

  const pill = document.getElementById("engine-pill");
  pill.textContent = prov === "offline" ? "OFFLINE" : prov.toUpperCase();
}

function renderProfileDropdown() {
  profileSelect.innerHTML = "";
  for (const p of profiles) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.profileName || "Hồ sơ không tên";
    if (p.id === activeProfileId) opt.selected = true;
    profileSelect.appendChild(opt);
  }
}

function fillQuickProfileInputs(profile) {
  const fields = [
    "fullName",
    "studentOrEmployeeId",
    "email",
    "phone",
    "dob",
    "age",
    "gender",
    "occupation",
    "monthlyIncome",
    "nationalId",
    "className",
    "organization",
    "majorOrRole",
    "currentAddress",
    "skills",
    "customNotes"
  ];
  for (const key of fields) {
    const el = document.getElementById(`pf-${key}`);
    if (el) el.value = profile[key] || "";
  }
}

async function initPopup() {
  const stored = await chrome.storage.local.get(["aiSettings", "profiles", "activeProfileId"]);
  aiSettings = { ...DEFAULT_SETTINGS, ...(stored.aiSettings || {}) };

  if (Array.isArray(stored.profiles) && stored.profiles.length > 0) {
    profiles = stored.profiles;
    if (profiles.length === 1 && isProfileCompletelyEmpty(profiles[0])) {
      profiles[0] = { id: profiles[0].id || "profile_default", ...DEFAULT_USER_PROFILE };
      await chrome.storage.local.set({ profiles });
    }
    activeProfileId = stored.activeProfileId || profiles[0].id;
  } else {
    profiles = [{ id: "profile_default", ...DEFAULT_USER_PROFILE }];
    activeProfileId = "profile_default";
    await chrome.storage.local.set({ profiles, activeProfileId });
  }

  renderProfileDropdown();
  const currentProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  fillQuickProfileInputs(currentProfile);

  // Đổ cài đặt AI
  document.getElementById("ai-provider").value = aiSettings.provider || "gemini";
  document.getElementById("ai-gemini-key").value = aiSettings.geminiApiKey || "";
  document.getElementById("ai-gemini-model").value = aiSettings.geminiModel || "gemini-2.5-flash";
  document.getElementById("ai-openai-key").value = aiSettings.openaiApiKey || "";
  document.getElementById("ai-openai-model").value = aiSettings.openaiModel || "gpt-4o-mini";
  document.getElementById("ai-groq-key").value = aiSettings.groqApiKey || "";
  document.getElementById("ai-groq-model").value = aiSettings.groqModel || "llama-3.3-70b-versatile";
  document.getElementById("ai-fallback").checked = aiSettings.useOfflineFallback !== false;
  document.getElementById("ai-show-hud").checked = aiSettings.showFloatingHud !== false;

  document.getElementById("chk-rand-persona").checked =
    aiSettings.randomizePersonaEachFill !== false;
  document.getElementById("chk-fill-unmatched").checked = aiSettings.fillUnmatchedSurvey !== false;
  document.getElementById("chk-auto-next").checked = Boolean(aiSettings.autoNextPage);
  document.getElementById("chk-auto-submit").checked = Boolean(aiSettings.autoSubmit);
  updateProviderVisibility();

  // Kiểm tra nhanh số trường câu hỏi trên tab hiện tại
  try {
    const ping = await sendToActiveTab({ action: "PING_CONTENT_SCRIPT" });
    const detText = document.getElementById("detected-text");
    if (ping?.fieldCount > 0) {
      detText.innerHTML = `📋 Phát hiện <strong>${ping.fieldCount}</strong> câu hỏi trên trang`;
    } else {
      detText.textContent = "Mở một trang Google Form để bắt đầu điền";
    }
  } catch {
    document.getElementById("detected-text").textContent =
      "Hãy mở trang Google Form (docs.google.com/forms)";
  }
}

profileSelect.addEventListener("change", async () => {
  activeProfileId = profileSelect.value;
  await chrome.storage.local.set({ activeProfileId });
  const selected = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  fillQuickProfileInputs(selected);
  setStatus(`👤 Đã chuyển sang "${selected.profileName}"`, "#a5b4fc");
});

document.getElementById("ai-provider").addEventListener("change", updateProviderVisibility);

document.getElementById("btn-open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});
document.getElementById("btn-full-profile").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

const saveQuickToggles = async () => {
  aiSettings.randomizePersonaEachFill = document.getElementById("chk-rand-persona").checked;
  aiSettings.fillUnmatchedSurvey = document.getElementById("chk-fill-unmatched").checked;
  aiSettings.autoNextPage = document.getElementById("chk-auto-next").checked;
  aiSettings.autoSubmit = document.getElementById("chk-auto-submit").checked;
  await chrome.storage.local.set({ aiSettings });
};
document.getElementById("chk-rand-persona").addEventListener("change", saveQuickToggles);
document.getElementById("chk-fill-unmatched").addEventListener("change", saveQuickToggles);
document.getElementById("chk-auto-next").addEventListener("change", saveQuickToggles);
document.getElementById("chk-auto-submit").addEventListener("change", saveQuickToggles);

/**
 * Nút chính: Điền thông minh theo Hồ sơ hoặc Sinh người mới mỗi lượt
 */
document.getElementById("btn-smart-fill").addEventListener("click", async () => {
  const btn = document.getElementById("btn-smart-fill");
  btn.disabled = true;
  setStatus("⏳ Đang sinh dữ liệu mới và điền biểu mẫu...", "#38bdf8");

  try {
    const res = await sendToActiveTab({
      action: "RUN_SMART_AUTOFILL",
      options: {
        randomizePersonaEachFill: document.getElementById("chk-rand-persona").checked,
        fillUnmatchedSurvey: document.getElementById("chk-fill-unmatched").checked,
        autoNextPage: document.getElementById("chk-auto-next").checked,
        autoSubmit: document.getElementById("chk-auto-submit").checked
      }
    });

    if (res?.success) {
      const who = res.isRandomized && res.usedProfile?.fullName ? ` • ${res.usedProfile.fullName}` : "";
      let msg = `✅ Đã điền ${res.filledCount}/${res.totalFields} câu${who}`;
      if (res.skippedNullCount > 0) {
        msg += ` (${res.skippedNullCount} để trống/null)`;
      }
      if (res.pausedForRequired) {
        msg = `⚠️ Đã điền ${res.filledCount}/${res.totalFields}, còn ${res.missingRequiredCount} câu bắt buộc thiếu dữ liệu!`;
        setStatus(msg, "#fbbf24");
      } else {
        setStatus(msg, "#34d399");
      }
    } else {
      setStatus("❌ " + (res?.error || "Không thể điền biểu mẫu."), "#f87171");
    }
  } catch (err) {
    setStatus("❌ Lỗi: Hãy mở một tab Google Form hợp lệ (" + err.message + ")", "#f87171");
  } finally {
    btn.disabled = false;
  }
});

/**
 * Các nút điền khảo sát nhanh
 */
async function triggerSurveyFill(strategy) {
  const onlyUnfilled = document.getElementById("chk-only-unfilled").checked;
  setStatus("⏳ Đang điền các câu hỏi khảo sát...", "#38bdf8");
  try {
    const res = await sendToActiveTab({
      action: "RUN_SURVEY_FILL",
      strategy,
      onlyUnfilled
    });
    if (res?.success) {
      setStatus(`✨ Đã điền nhanh ${res.totalFilled} câu khảo sát!`, "#34d399");
    }
  } catch (err) {
    setStatus("❌ Không thể tương tác với trang hiện tại.", "#f87171");
  }
}

document
  .getElementById("btn-survey-pos")
  .addEventListener("click", () => triggerSurveyFill("natural_positive"));
document
  .getElementById("btn-survey-rand")
  .addEventListener("click", () => triggerSurveyFill("diverse_random"));
document
  .getElementById("btn-survey-alt")
  .addEventListener("click", () => triggerSurveyFill("alternating"));

document.getElementById("btn-clear-form").addEventListener("click", async () => {
  try {
    await sendToActiveTab({ action: "CLEAR_FORM" });
    setStatus("🧹 Đã xóa nội dung các trường đang điền.", "#94a3b8");
  } catch {
    setStatus("❌ Không thể xóa trên trang này.", "#f87171");
  }
});

/**
 * Lưu Hồ sơ nhanh từ Tab 2
 */
document.getElementById("btn-save-profile").addEventListener("click", async () => {
  const idx = profiles.findIndex((p) => p.id === activeProfileId);
  if (idx === -1) return;

  const updated = { ...profiles[idx] };
  const keys = [
    "fullName",
    "studentOrEmployeeId",
    "email",
    "phone",
    "dob",
    "age",
    "gender",
    "occupation",
    "monthlyIncome",
    "nationalId",
    "className",
    "organization",
    "majorOrRole",
    "currentAddress",
    "skills",
    "customNotes"
  ];
  for (const k of keys) {
    const el = document.getElementById(`pf-${k}`);
    if (el) updated[k] = el.value.trim();
  }
  // Nếu permanentAddress đang trống, đồng bộ từ currentAddress nếu cần hoặc giữ độc lập ở trang Options
  profiles[idx] = updated;
  await chrome.storage.local.set({ profiles });
  setStatus("💾 Đã lưu thông tin hồ sơ cá nhân!", "#34d399");
});

/**
 * Lưu & Kiểm tra kết nối AI từ Tab 3
 */
function readAiFormValues() {
  return {
    ...aiSettings,
    provider: document.getElementById("ai-provider").value,
    geminiApiKey: document.getElementById("ai-gemini-key").value.trim(),
    geminiModel: document.getElementById("ai-gemini-model").value.trim() || "gemini-2.5-flash",
    openaiApiKey: document.getElementById("ai-openai-key").value.trim(),
    openaiModel: document.getElementById("ai-openai-model").value.trim() || "gpt-4o-mini",
    groqApiKey: document.getElementById("ai-groq-key").value.trim(),
    groqModel: document.getElementById("ai-groq-model").value.trim() || "llama-3.3-70b-versatile",
    useOfflineFallback: document.getElementById("ai-fallback").checked,
    showFloatingHud: document.getElementById("ai-show-hud").checked
  };
}

document.getElementById("btn-save-ai").addEventListener("click", async () => {
  aiSettings = readAiFormValues();
  await chrome.storage.local.set({ aiSettings });
  updateProviderVisibility();
  setStatus("💾 Đã lưu cấu hình AI thành công!", "#34d399");
});

document.getElementById("btn-test-ai").addEventListener("click", async () => {
  const tempSettings = readAiFormValues();
  if (tempSettings.provider === "offline") {
    setStatus("✅ Chế độ Offline hoạt động sẵn sàng không cần mạng!", "#34d399");
    return;
  }
  setStatus("🔌 Đang gửi yêu cầu kiểm tra tới AI...", "#38bdf8");
  const res = await chrome.runtime.sendMessage({
    action: "TEST_AI_CONNECTION",
    aiSettings: tempSettings
  });
  if (res?.success) {
    setStatus(
      `✅ Kết nối AI thành công! Kết quả mẫu: Năm sinh = "${res.sampleOutput?.q_2}"`,
      "#34d399"
    );
  } else {
    setStatus("❌ Lỗi kết nối: " + (res?.error || "Kiểm tra lại API Key"), "#f87171");
  }
});

initPopup();
