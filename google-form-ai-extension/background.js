/**
 * Google Form AI Auto-Filler - Background Service Worker (Manifest V3)
 */
import {
  DEFAULT_SETTINGS,
  DEFAULT_USER_PROFILE,
  isProfileCompletelyEmpty,
  mapFormFieldsWithEngine
} from "./mapper_core.js";
import { generateUniqueVietnamesePersona } from "./persona_generator.js";

const MAX_USED_NAMES_HISTORY = 400;

/**
 * Đọc cấu hình AI và hồ sơ đang chọn; tự nâng cấp nếu hồ sơ mặc định cũ đang rỗng
 */
async function getStorageData() {
  const stored = await chrome.storage.local.get([
    "aiSettings",
    "profiles",
    "activeProfileId",
    "usedPersonaNames"
  ]);

  const aiSettings = { ...DEFAULT_SETTINGS, ...(stored.aiSettings || {}) };
  const usedPersonaNames = Array.isArray(stored.usedPersonaNames) ? stored.usedPersonaNames : [];

  let profiles = Array.isArray(stored.profiles) ? stored.profiles : [];
  let activeProfileId = stored.activeProfileId || "profile_default";
  let needPersist = false;

  if (profiles.length === 0) {
    profiles = [{ id: "profile_default", ...DEFAULT_USER_PROFILE }];
    activeProfileId = "profile_default";
    needPersist = true;
  } else if (profiles.length === 1 && isProfileCompletelyEmpty(profiles[0])) {
    profiles[0] = {
      id: profiles[0].id || "profile_default",
      ...DEFAULT_USER_PROFILE
    };
    needPersist = true;
  }

  if (needPersist) {
    await chrome.storage.local.set({ profiles, activeProfileId });
  }

  const found = profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const activeProfile = { ...DEFAULT_USER_PROFILE, ...found };

  return { aiSettings, activeProfile, profiles, activeProfileId, usedPersonaNames };
}

/**
 * Sinh danh tính mới không trùng lặp và ghi nhận vào lịch sử chrome.storage.local
 */
async function createAndRecordFreshPersona() {
  const { usedPersonaNames } = await getStorageData();
  const persona = generateUniqueVietnamesePersona(usedPersonaNames);
  const updatedHistory = [...usedPersonaNames, persona.fullName].slice(-MAX_USED_NAMES_HISTORY);
  await chrome.storage.local.set({ usedPersonaNames: updatedHistory });
  return { persona, generatedCount: updatedHistory.length };
}

chrome.runtime.onInstalled.addListener(async () => {
  await getStorageData();
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!request || !request.action) return false;

  if (request.action === "OPEN_OPTIONS_PAGE") {
    chrome.runtime.openOptionsPage();
    sendResponse({ success: true });
    return true;
  }

  if (request.action === "GET_AGENT_STATE") {
    getStorageData()
      .then(({ aiSettings, activeProfile, profiles, activeProfileId, usedPersonaNames }) => {
        sendResponse({
          success: true,
          aiSettings,
          activeProfile,
          profiles,
          activeProfileId,
          generatedCount: usedPersonaNames.length
        });
      })
      .catch((err) => {
        sendResponse({ success: false, error: err.message });
      });
    return true;
  }

  if (request.action === "GENERATE_NEW_PERSONA") {
    createAndRecordFreshPersona()
      .then(({ persona, generatedCount }) => {
        sendResponse({ success: true, persona, generatedCount });
      })
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === "SAVE_QUICK_PROFILE_FROM_HUD") {
    getStorageData()
      .then(async ({ profiles, activeProfileId }) => {
        const idx = profiles.findIndex((p) => p.id === activeProfileId);
        const targetIdx = idx >= 0 ? idx : 0;
        profiles[targetIdx] = {
          ...profiles[targetIdx],
          ...(request.profileUpdates || {})
        };
        await chrome.storage.local.set({ profiles });
        sendResponse({ success: true, activeProfile: profiles[targetIdx] });
      })
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === "UPDATE_QUICK_TOGGLES") {
    chrome.storage.local
      .get(["aiSettings"])
      .then(async (stored) => {
        const nextSettings = {
          ...DEFAULT_SETTINGS,
          ...(stored.aiSettings || {}),
          ...(request.updates || {})
        };
        await chrome.storage.local.set({ aiSettings: nextSettings });
        sendResponse({ success: true, aiSettings: nextSettings });
      })
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (request.action === "MAP_FORM_FIELDS") {
    (async () => {
      try {
        const { aiSettings, activeProfile } = await getStorageData();
        const effectiveSettings = request.overrideSettings
          ? { ...aiSettings, ...request.overrideSettings }
          : aiSettings;

        // Xác định nguồn hồ sơ cho lượt điền này:
        // 1. Nếu content_script truyền sẵn sessionPersona (khi đang chuyển sang trang 2, 3 của cùng 1 lượt nộp) -> giữ nguyên người đó!
        // 2. Nếu bật randomizePersonaEachFill -> tự sinh một người hoàn toàn mới không trùng tên cũ!
        // 3. Ngược lại -> dùng Hồ sơ cá nhân cố định đã lưu.
        let profileToUse = activeProfile;
        let isRandomized = false;

        if (request.sessionPersona && typeof request.sessionPersona === "object") {
          profileToUse = request.sessionPersona;
          isRandomized = true;
        } else if (effectiveSettings.randomizePersonaEachFill) {
          const { persona } = await createAndRecordFreshPersona();
          profileToUse = persona;
          isRandomized = true;
        }

        const { mappedValues, modeUsed, warning } = await mapFormFieldsWithEngine(
          effectiveSettings,
          profileToUse,
          request.formFields || [],
          request.formContext || {}
        );

        sendResponse({
          success: true,
          mappedValues,
          modeUsed,
          warning: warning || null,
          usedProfile: profileToUse,
          isRandomized,
          profileName: profileToUse.profileName || "Hồ sơ mặc định"
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err.message || "Lỗi không xác định khi ánh xạ dữ liệu."
        });
      }
    })();
    return true;
  }

  if (request.action === "TEST_AI_CONNECTION") {
    (async () => {
      try {
        const testSettings = {
          ...DEFAULT_SETTINGS,
          ...(request.aiSettings || {}),
          useOfflineFallback: false
        };
        const sampleProfile = {
          fullName: "Nguyễn Văn A",
          dob: "1998-05-20",
          email: "nguyenvana@example.com"
        };
        const sampleFields = [
          { id: "q_1", label: "Họ và tên", type: "text" },
          { id: "q_2", label: "Năm sinh", type: "text" }
        ];
        const res = await mapFormFieldsWithEngine(testSettings, sampleProfile, sampleFields, {
          title: "Kiểm tra kết nối AI"
        });
        sendResponse({
          success: true,
          modeUsed: res.modeUsed,
          sampleOutput: res.mappedValues
        });
      } catch (err) {
        sendResponse({
          success: false,
          error: err.message || "Không thể kết nối AI API."
        });
      }
    })();
    return true;
  }

  return false;
});
