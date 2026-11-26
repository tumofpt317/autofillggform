import {
  DEFAULT_SETTINGS,
  DEFAULT_USER_PROFILE,
  buildCleanProfileObject
} from "./mapper_core.js";

const PROFILE_KEYS = [
  "profileName",
  "fullName",
  "gender",
  "dob",
  "age",
  "occupation",
  "monthlyIncome",
  "nationalId",
  "nationalIdIssueDate",
  "nationalIdIssuePlace",
  "hometown",
  "email",
  "phone",
  "permanentAddress",
  "currentAddress",
  "socialLinks",
  "studentOrEmployeeId",
  "educationLevel",
  "gpa",
  "organization",
  "department",
  "majorOrRole",
  "className",
  "courseYear",
  "skills",
  "languages",
  "customNotes",
  "customJson"
];

let profiles = [];
let activeProfileId = "profile_default";
let aiSettings = { ...DEFAULT_SETTINGS };

function showToast(msg, isError = false) {
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.style.background = isError ? "#7f1d1d" : "#065f46";
  t.style.borderColor = isError ? "#ef4444" : "#10b981";
  t.style.display = "block";
  setTimeout(() => {
    t.style.display = "none";
  }, 2600);
}

function readProfileFromInputs() {
  const obj = {};
  for (const k of PROFILE_KEYS) {
    const el = document.getElementById(`f-${k}`);
    if (el) obj[k] = el.value;
  }
  return obj;
}

function populateInputsFromProfile(profile) {
  for (const k of PROFILE_KEYS) {
    const el = document.getElementById(`f-${k}`);
    if (el) el.value = profile[k] ?? (k === "customJson" ? "{}" : "");
  }
  updateLivePreview();
}

function updateLivePreview() {
  const current = readProfileFromInputs();
  const jsonStatus = document.getElementById("json-status");
  if (current.customJson && current.customJson.trim()) {
    try {
      JSON.parse(current.customJson);
      jsonStatus.style.color = "#34d399";
      jsonStatus.textContent = "✓ Cú pháp JSON mở rộng hợp lệ.";
    } catch {
      jsonStatus.style.color = "#fbbf24";
      jsonStatus.textContent = "⚠ Chuỗi không phải JSON chuẩn — sẽ được đọc như ghi chú văn bản.";
    }
  }
  const clean = buildCleanProfileObject(current);
  document.getElementById("json-preview").textContent = JSON.stringify(clean, null, 2);
}

function renderProfileSelect() {
  const sel = document.getElementById("opt-profile-select");
  sel.innerHTML = "";
  for (const p of profiles) {
    const opt = document.createElement("option");
    opt.value = p.id;
    opt.textContent = p.profileName || "Hồ sơ chưa đặt tên";
    if (p.id === activeProfileId) opt.selected = true;
    sel.appendChild(opt);
  }
}

async function loadAll() {
  const stored = await chrome.storage.local.get(["aiSettings", "profiles", "activeProfileId"]);
  aiSettings = { ...DEFAULT_SETTINGS, ...(stored.aiSettings || {}) };

  if (Array.isArray(stored.profiles) && stored.profiles.length > 0) {
    profiles = stored.profiles;
    activeProfileId = stored.activeProfileId || profiles[0].id;
  } else {
    profiles = [{ id: "profile_default", ...DEFAULT_USER_PROFILE }];
    activeProfileId = "profile_default";
    await chrome.storage.local.set({ profiles, activeProfileId });
  }

  renderProfileSelect();
  const active = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  populateInputsFromProfile(active);

  // Cài đặt AI
  document.getElementById("s-provider").value = aiSettings.provider || "gemini";
  document.getElementById("s-geminiApiKey").value = aiSettings.geminiApiKey || "";
  document.getElementById("s-geminiModel").value = aiSettings.geminiModel || "gemini-2.5-flash";
  document.getElementById("s-openaiApiKey").value = aiSettings.openaiApiKey || "";
  document.getElementById("s-openaiModel").value = aiSettings.openaiModel || "gpt-4o-mini";
  document.getElementById("s-openaiBaseUrl").value =
    aiSettings.openaiBaseUrl || "https://api.openai.com/v1";
  document.getElementById("s-groqApiKey").value = aiSettings.groqApiKey || "";
  document.getElementById("s-randomizePersonaEachFill").checked =
    aiSettings.randomizePersonaEachFill !== false;
  document.getElementById("s-fillUnmatchedSurvey").checked =
    aiSettings.fillUnmatchedSurvey !== false;
  document.getElementById("s-useOfflineFallback").checked = aiSettings.useOfflineFallback !== false;
  document.getElementById("s-showFloatingHud").checked = aiSettings.showFloatingHud !== false;
  document.getElementById("s-highlightFields").checked = aiSettings.highlightFields !== false;
  document.getElementById("s-autoNextPage").checked = Boolean(aiSettings.autoNextPage);
  document.getElementById("s-autoSubmit").checked = Boolean(aiSettings.autoSubmit);
}

for (const k of PROFILE_KEYS) {
  document.getElementById(`f-${k}`)?.addEventListener("input", updateLivePreview);
}

document.getElementById("opt-profile-select").addEventListener("change", async (e) => {
  activeProfileId = e.target.value;
  await chrome.storage.local.set({ activeProfileId });
  const active = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  populateInputsFromProfile(active);
});

document.getElementById("btn-save-all").addEventListener("click", async () => {
  const idx = profiles.findIndex((p) => p.id === activeProfileId);
  if (idx === -1) return;
  const formVals = readProfileFromInputs();
  if (!formVals.profileName.trim()) formVals.profileName = "Hồ sơ cá nhân";
  profiles[idx] = { id: activeProfileId, ...formVals };
  await chrome.storage.local.set({ profiles, activeProfileId });
  renderProfileSelect();
  showToast("💾 Đã lưu hồ sơ cá nhân thành công!");
});

document.getElementById("btn-new-profile").addEventListener("click", async () => {
  const newId = "profile_" + Date.now();
  const newProf = {
    id: newId,
    ...DEFAULT_USER_PROFILE,
    profileName: `Hồ sơ mới (${profiles.length + 1})`
  };
  profiles.push(newProf);
  activeProfileId = newId;
  await chrome.storage.local.set({ profiles, activeProfileId });
  renderProfileSelect();
  populateInputsFromProfile(newProf);
  showToast("➕ Đã tạo hồ sơ mới!");
});

document.getElementById("btn-delete-profile").addEventListener("click", async () => {
  if (profiles.length <= 1) {
    showToast("Cần giữ lại ít nhất 1 hồ sơ!", true);
    return;
  }
  profiles = profiles.filter((p) => p.id !== activeProfileId);
  activeProfileId = profiles[0].id;
  await chrome.storage.local.set({ profiles, activeProfileId });
  renderProfileSelect();
  populateInputsFromProfile(profiles[0]);
  showToast("🗑️ Đã xóa hồ sơ.");
});

document.getElementById("btn-sample-profile").addEventListener("click", () => {
  populateInputsFromProfile({
    profileName: "Hồ sơ Mẫu (Sinh viên CNTT)",
    fullName: "Nguyễn Hoàng Minh",
    gender: "Nam",
    dob: "2003-08-15",
    nationalId: "079203008899",
    nationalIdIssueDate: "2021-05-10",
    nationalIdIssuePlace: "Cục Cảnh sát QLHC về TTXH",
    hometown: "Đà Nẵng",
    email: "hoangminh.dev@gmail.com",
    phone: "0918234567",
    permanentAddress: "45 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng",
    currentAddress: "268 Lý Thường Kiệt, Quận 10, TP. Hồ Chí Minh",
    socialLinks: "https://github.com/hoangminh-dev",
    studentOrEmployeeId: "21110888",
    educationLevel: "Đại học",
    gpa: "3.72",
    organization: "Trường Đại học Bách Khoa - ĐHQG TP.HCM",
    department: "Khoa Khoa học và Kỹ thuật Máy tính",
    majorOrRole: "Khoa học Máy tính",
    className: "MT21KHMT",
    courseYear: "K2021 (2021 - 2025)",
    skills: "JavaScript, Python, React, Node.js, SQL",
    languages: "Tiếng Việt, Tiếng Anh",
    customNotes: "Có thể tham gia ca sáng 08:30. Cỡ áo đồng phục: L. Đã có laptop cá nhân.",
    customJson: JSON.stringify(
      {
        "Cỡ áo": "L",
        "Khung giờ đăng ký": "08:30",
        "Phương tiện di chuyển": "Xe máy"
      },
      null,
      2
    )
  });
  showToast("✨ Đã nạp dữ liệu mẫu — bấm 'Lưu Toàn Bộ Hồ Sơ' để áp dụng!");
});

document.getElementById("btn-export-json").addEventListener("click", () => {
  const data = JSON.stringify({ profiles, activeProfileId }, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "google-form-ai-profiles.json";
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("btn-import-json").addEventListener("click", () => {
  document.getElementById("file-import").click();
});

document.getElementById("file-import").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
      profiles = parsed.profiles;
      activeProfileId = parsed.activeProfileId || profiles[0].id;
    } else if (typeof parsed === "object") {
      // Cho phép nhập trực tiếp 1 object user_profile đơn lẻ
      const id = "profile_" + Date.now();
      profiles.push({
        id,
        ...DEFAULT_USER_PROFILE,
        ...parsed,
        profileName: parsed.profileName || file.name.replace(/\.json$/i, "")
      });
      activeProfileId = id;
    }
    await chrome.storage.local.set({ profiles, activeProfileId });
    renderProfileSelect();
    populateInputsFromProfile(profiles.find((p) => p.id === activeProfileId) || profiles[0]);
    showToast("⬆️ Đã nhập dữ liệu JSON thành công!");
  } catch (err) {
    showToast("Lỗi đọc file JSON: " + err.message, true);
  }
});

function readAiSettingsFromDom() {
  return {
    provider: document.getElementById("s-provider").value,
    geminiApiKey: document.getElementById("s-geminiApiKey").value.trim(),
    geminiModel: document.getElementById("s-geminiModel").value.trim() || "gemini-2.5-flash",
    openaiApiKey: document.getElementById("s-openaiApiKey").value.trim(),
    openaiModel: document.getElementById("s-openaiModel").value.trim() || "gpt-4o-mini",
    openaiBaseUrl:
      document.getElementById("s-openaiBaseUrl").value.trim() || "https://api.openai.com/v1",
    groqApiKey: document.getElementById("s-groqApiKey").value.trim(),
    groqModel: "llama-3.3-70b-versatile",
    randomizePersonaEachFill: document.getElementById("s-randomizePersonaEachFill").checked,
    fillUnmatchedSurvey: document.getElementById("s-fillUnmatchedSurvey").checked,
    useOfflineFallback: document.getElementById("s-useOfflineFallback").checked,
    showFloatingHud: document.getElementById("s-showFloatingHud").checked,
    highlightFields: document.getElementById("s-highlightFields").checked,
    autoNextPage: document.getElementById("s-autoNextPage").checked,
    autoSubmit: document.getElementById("s-autoSubmit").checked
  };
}

document.getElementById("btn-save-settings").addEventListener("click", async () => {
  aiSettings = readAiSettingsFromDom();
  await chrome.storage.local.set({ aiSettings });
  showToast("💾 Đã lưu cấu hình AI & Tự động hóa!");
});

document.getElementById("btn-test-conn").addEventListener("click", async () => {
  const connMsg = document.getElementById("conn-msg");
  const temp = readAiSettingsFromDom();
  if (temp.provider === "offline") {
    connMsg.style.color = "#34d399";
    connMsg.textContent = "✓ Chế độ Offline sẵn sàng hoạt động ngay lập tức.";
    return;
  }
  connMsg.style.color = "#38bdf8";
  connMsg.textContent = "⏳ Đang kiểm tra kết nối tới " + temp.provider.toUpperCase() + "...";
  const res = await chrome.runtime.sendMessage({
    action: "TEST_AI_CONNECTION",
    aiSettings: temp
  });
  if (res?.success) {
    connMsg.style.color = "#34d399";
    connMsg.textContent = `✓ Thành công! Ánh xạ thử nghiệm: ${JSON.stringify(res.sampleOutput)}`;
  } else {
    connMsg.style.color = "#f87171";
    connMsg.textContent = "✕ Lỗi: " + (res?.error || "Không kết nối được API.");
  }
});

loadAll();
