/**
 * Google Form AI Auto-Filler - Content Script v2.2.0
 * Hỗ trợ:
 * 1. Đổi danh tính người mới mỗi lần điền (Tên, Email, SĐT, Tuổi, Nghề nghiệp... không bao giờ trùng nhau)
 * 2. Hoặc điền cố định theo Hồ sơ cá nhân của người dùng
 * 3. Tự động chọn câu khảo sát ngoài hồ sơ + Tự bấm "Tiếp" (nhiều trang) + Auto-Submit ("Gửi")
 */

(function () {
  if (window.__GF_AI_AGENT_V221_LOADED__) return;
  window.__GF_AI_AGENT_V221_LOADED__ = true;

  // Xóa HUD phiên bản cũ nếu vừa bấm Reload tiện ích
  document.getElementById("gf-ai-agent-hud")?.remove();
  document.getElementById("ai-form-agent-hud")?.remove();

  const AUTO_FLOW_KEY = "GF_AI_AUTO_FLOW_STATE";
  const LAST_COMMENT_KEY = "GF_AI_LAST_COMMENT_IDX";
  const MAX_AUTO_PAGES = 20;

  const fieldDomRegistry = new Map();
  let autoSubmitTimer = null;

  const DIVERSE_SURVEY_COMMENTS = [
    "Nội dung khảo sát rất thiết thực, sát với nhu cầu thực tế hiện nay.",
    "Chất lượng sản phẩm và dịch vụ nhìn chung đáp ứng tốt kỳ vọng của người dùng.",
    "Trải nghiệm sử dụng thuận tiện, giao diện thân thiện và dễ thao tác.",
    "Mức giá hợp lý so với chất lượng mang lại, sẽ tiếp tục ủng hộ trong tương lai.",
    "Rất hài lòng với quy trình hỗ trợ khách hàng nhanh chóng và rõ ràng.",
    "Hy vọng thương hiệu có thêm nhiều chương trình ưu đãi dành cho khách hàng thân thiết.",
    "Thông tin cung cấp minh bạch, giúp người tiêu dùng dễ dàng đưa ra lựa chọn.",
    "Không có ý kiến đóng góp gì thêm, chúc nhóm nghiên cứu hoàn thành tốt đề tài.",
    "Dịch vụ giao nhận và chăm sóc sau bán hàng hoạt động ổn định, đáng tin cậy.",
    "Cần đẩy mạnh truyền thông hơn nữa để nhiều người biết đến các tính năng hữu ích.",
    "Sản phẩm có tính ứng dụng cao trong học tập cũng như công việc hằng ngày.",
    "Đánh giá tích cực về sự cải tiến chất lượng trong thời gian gần đây."
  ];

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function isGoogleFormPage() {
    const host = location.hostname || "";
    const path = location.pathname || "";
    if (host.includes("google.com") && path.includes("/forms/")) return true;
    if (document.documentElement?.getAttribute("data-google-form-mock") === "true") return true;
    if (document.querySelector(".freebirdFormviewerViewFormContentWrapper, div[role='listitem'] .M7eMe")) {
      return true;
    }
    return false;
  }

  function isConfirmationPage() {
    if (document.querySelector(".vHW8K, .freebirdFormviewerViewResponseConfirmationMessage")) {
      return true;
    }
    if (location.pathname.endsWith("/formResponse") && !document.querySelector("div[role='listitem']")) {
      return true;
    }
    return false;
  }

  function cleanLabelText(raw) {
    if (!raw) return "";
    return raw.replace(/\s*\*\s*$/, "").replace(/\s+/g, " ").trim();
  }

  function normalizeViSimple(str) {
    if (!str) return "";
    return String(str)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .trim();
  }

  function setNativeInputValue(el, value) {
    if (!el) return false;
    try {
      el.focus();
      const proto =
        el.tagName === "TEXTAREA"
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype;
      const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      if (nativeSetter) {
        nativeSetter.call(el, value);
      } else {
        el.value = value;
      }

      el.dispatchEvent(
        new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          data: String(value),
          inputType: "insertText"
        })
      );
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
      el.blur();
      return true;
    } catch (err) {
      console.warn("[GF AI Agent] Lỗi setNativeInputValue:", err);
      return false;
    }
  }

  function triggerWizClick(el) {
    if (!el) return false;
    try {
      el.scrollIntoView({ block: "nearest", behavior: "instant" });
      if (typeof el.focus === "function") el.focus();

      const rect = el.getBoundingClientRect();
      const clientX = rect.left + rect.width / 2;
      const clientY = rect.top + rect.height / 2;
      const eventInit = {
        view: window,
        bubbles: true,
        cancelable: true,
        clientX,
        clientY,
        button: 0,
        buttons: 1
      };

      if (typeof PointerEvent === "function") {
        el.dispatchEvent(new PointerEvent("pointerdown", eventInit));
        el.dispatchEvent(new PointerEvent("pointerup", eventInit));
      }
      el.dispatchEvent(new MouseEvent("mousedown", eventInit));
      el.dispatchEvent(new MouseEvent("mouseup", eventInit));
      el.dispatchEvent(new MouseEvent("click", eventInit));
      return true;
    } catch {
      try {
        el.click();
        return true;
      } catch {
        return false;
      }
    }
  }

  /**
   * Chọn Radio trên Google Forms có kiểm chứng aria-checked === "true"
   */
  async function selectGoogleRadioVerified(radioEl) {
    if (!radioEl) return false;
    if (radioEl.getAttribute("aria-checked") === "true") return true;

    radioEl.scrollIntoView({ block: "nearest", behavior: "instant" });

    radioEl.click();
    await sleep(30);
    if (radioEl.getAttribute("aria-checked") === "true") return true;

    const labelWrap = radioEl.closest("label, .docssharedWizToggleLabeledContainer, .nWQGrd");
    if (labelWrap) {
      labelWrap.click();
      await sleep(30);
      if (radioEl.getAttribute("aria-checked") === "true") return true;
    }

    triggerWizClick(radioEl);
    await sleep(35);
    return radioEl.getAttribute("aria-checked") === "true";
  }

  /**
   * Đặt trạng thái Checkbox trên Google Forms có kiểm chứng aria-checked
   */
  async function setGoogleCheckboxVerified(checkboxEl, shouldCheck) {
    if (!checkboxEl) return false;
    const targetAttr = shouldCheck ? "true" : "false";
    if (checkboxEl.getAttribute("aria-checked") === targetAttr) return true;

    checkboxEl.scrollIntoView({ block: "nearest", behavior: "instant" });

    checkboxEl.click();
    await sleep(30);
    if (checkboxEl.getAttribute("aria-checked") === targetAttr) return true;

    const labelWrap = checkboxEl.closest("label, .docssharedWizToggleLabeledContainer, .eBFwI");
    if (labelWrap) {
      labelWrap.click();
      await sleep(30);
      if (checkboxEl.getAttribute("aria-checked") === targetAttr) return true;
    }

    triggerWizClick(checkboxEl);
    await sleep(35);
    return checkboxEl.getAttribute("aria-checked") === targetAttr;
  }

  function getChoiceOptionText(choiceEl, block) {
    if (!choiceEl) return "";
    const dataAnswer = choiceEl.getAttribute("data-answer-value");
    if (dataAnswer && dataAnswer !== "__other_option__") return dataAnswer.trim();

    const dataVal = choiceEl.getAttribute("data-value");
    if (dataVal && dataVal !== "__other_option__") return dataAnswer || dataVal.trim();

    const ariaLabel = choiceEl.getAttribute("aria-label");
    if (ariaLabel) return ariaLabel.trim();

    const rowContainer =
      choiceEl.closest(".docssharedWizToggleLabeledContainer, .nWQGrd, .eBFwI, label") ||
      choiceEl.parentElement;
    if (rowContainer && block && block.contains(rowContainer)) {
      const span = rowContainer.querySelector(".aDTYNe, .ulDsOb, .snByac, .vRMGwf");
      if (span && span.innerText.trim()) return span.innerText.trim();
    }

    return (choiceEl.innerText || "").trim();
  }

  function isOtherOption(choiceEl) {
    const dv = choiceEl.getAttribute("data-value") || choiceEl.getAttribute("data-answer-value") || "";
    if (dv === "__other_option__") return true;
    const txt = normalizeViSimple(choiceEl.getAttribute("aria-label") || choiceEl.innerText || "");
    return txt === "muc khac:" || txt === "muc khac" || txt === "other:" || txt === "other";
  }

  function extractGoogleFormFields() {
    fieldDomRegistry.clear();
    const formFields = [];
    let fieldCounter = 0;

    const titleEl = document.querySelector(".F9yp7e, [role='heading'][aria-level='1']");
    const descEl = document.querySelector(".cBGGJ");
    const formContext = {
      title: titleEl ? titleEl.innerText.trim() : document.title,
      description: descEl ? descEl.innerText.trim() : ""
    };

    const standaloneEmailInput = document.querySelector(
      "input[type='email'].whsOnd, input[autocomplete='email'].whsOnd"
    );
    if (standaloneEmailInput && !standaloneEmailInput.closest("div[role='listitem']")) {
      const id = `field_${++fieldCounter}`;
      const container =
        standaloneEmailInput.closest(".Qr7Oae, .freebirdFormviewerViewNotificationsEmailcollectField") ||
        standaloneEmailInput.parentElement;
      formFields.push({
        id,
        label: "Email",
        type: "text",
        required:
          standaloneEmailInput.required ||
          standaloneEmailInput.getAttribute("aria-required") === "true"
      });
      fieldDomRegistry.set(id, {
        id,
        label: "Email",
        type: "text",
        block: container,
        inputEl: standaloneEmailInput,
        required: true
      });
    }

    const emailRecordCheckbox = document.querySelector(
      "div[role='checkbox'][aria-label*='email' i], div[role='checkbox'][aria-label*='thư điện tử' i]"
    );
    if (emailRecordCheckbox && !emailRecordCheckbox.closest("div[role='listitem']")) {
      const id = `field_${++fieldCounter}`;
      const optLabel = emailRecordCheckbox.getAttribute("aria-label") || "Xác nhận Email";
      formFields.push({
        id,
        label: optLabel,
        type: "checkbox",
        options: [optLabel],
        required: false
      });
      fieldDomRegistry.set(id, {
        id,
        label: optLabel,
        type: "checkbox",
        block: emailRecordCheckbox.parentElement,
        choices: [{ el: emailRecordCheckbox, text: optLabel }],
        options: [optLabel],
        required: false,
        isEmailConsent: true
      });
    }

    let currentSection = "";
    // QUAN TRỌNG: Trong Google Forms, mỗi dòng Checkbox bên trong câu hỏi cũng có role="listitem" (.eBFwI).
    // Phải lọc bỏ các listitem con nằm lồng bên trong một listitem câu hỏi cha (.Qr7Oae) để không tick full 100% ô!
    const allListItems = Array.from(document.querySelectorAll("div[role='listitem']"));
    const blocks = allListItems.filter(
      (el) => !el.parentElement?.closest("div[role='listitem']")
    );

    for (const block of blocks) {
      if (block.offsetParent === null && getComputedStyle(block).display === "none") continue;

      const headingEl = block.querySelector(".M7eMe") || block.querySelector("[role='heading']");
      const rawHeading = headingEl ? headingEl.innerText : "";
      const label = cleanLabelText(rawHeading);
      const description = block.querySelector(".gubaDc")?.innerText?.trim() || "";
      const isRequired =
        /\*\s*$/.test((headingEl?.parentElement?.innerText || rawHeading).trim()) ||
        Boolean(
          block.querySelector(
            ".vnumgf, [aria-label*='Câu hỏi bắt buộc' i], [aria-label*='Required question' i]"
          )
        );

      // A. DATE
      const dateInput = block.querySelector("input[type='date']");
      const dayInput = block.querySelector("input[aria-label*='Ngày' i], input[aria-label='Day' i]");
      const monthInput = block.querySelector("input[aria-label*='Tháng' i], input[aria-label='Month' i]");
      const yearInput = block.querySelector("input[aria-label*='Năm' i], input[aria-label='Year' i]");

      if (dateInput || (dayInput && monthInput)) {
        const id = `field_${++fieldCounter}`;
        formFields.push({
          id,
          label: label || "Ngày tháng",
          description,
          section: currentSection,
          type: "date",
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Ngày tháng",
          type: "date",
          block,
          dateInput,
          dayInput,
          monthInput,
          yearInput,
          required: isRequired
        });
        continue;
      }

      // B. TIME
      const timeInput = block.querySelector("input[type='time']");
      const hourInput = block.querySelector("input[aria-label*='Giờ' i], input[aria-label='Hour' i]");
      const minuteInput = block.querySelector("input[aria-label*='Phút' i], input[aria-label='Minute' i]");

      if (timeInput || (hourInput && minuteInput)) {
        const id = `field_${++fieldCounter}`;
        formFields.push({
          id,
          label: label || "Thời gian",
          description,
          section: currentSection,
          type: "time",
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Thời gian",
          type: "time",
          block,
          timeInput,
          hourInput,
          minuteInput,
          amPmListbox: block.querySelector("div[role='listbox']"),
          required: isRequired
        });
        continue;
      }

      // C. DROPDOWN
      const listbox = block.querySelector("div[role='listbox']");
      const nativeSelect = block.querySelector("select");
      if (listbox || nativeSelect) {
        const id = `field_${++fieldCounter}`;
        let options = [];

        if (listbox) {
          const optEls = Array.from(listbox.querySelectorAll("div[role='option']"));
          options = optEls
            .map((o) => {
              const dv = o.getAttribute("data-value");
              if (dv !== null) return dv.trim();
              return (o.innerText || "").trim();
            })
            .filter(
              (txt) =>
                txt !== "" &&
                txt.toLowerCase() !== "chọn" &&
                txt.toLowerCase() !== "choose"
            );
        } else if (nativeSelect) {
          options = Array.from(nativeSelect.options)
            .filter((o) => o.value !== "" && !o.disabled)
            .map((o) => o.text.trim());
        }

        options = Array.from(new Set(options));

        formFields.push({
          id,
          label: label || "Lựa chọn",
          description,
          section: currentSection,
          type: "dropdown",
          options,
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Lựa chọn",
          type: "dropdown",
          block,
          listbox,
          nativeSelect,
          options,
          required: isRequired
        });
        continue;
      }

      // D. RADIO (Đơn, Thang đo, hoặc Lưới trắc nghiệm)
      const radioGroups = Array.from(block.querySelectorAll("div[role='radiogroup']"));
      if (radioGroups.length > 1) {
        for (const rg of radioGroups) {
          const rowLabel = cleanLabelText(rg.getAttribute("aria-label") || "");
          const radios = Array.from(rg.querySelectorAll("div[role='radio']")).filter(
            (r) => !isOtherOption(r)
          );
          if (radios.length === 0) continue;

          const choices = radios
            .map((r) => ({ el: r, text: getChoiceOptionText(r, block) }))
            .filter((c) => c.text !== "");
          const options = choices.map((c) => c.text);

          const id = `field_${++fieldCounter}`;
          const fullLabel = rowLabel ? `${label} - ${rowLabel}` : label;
          formFields.push({
            id,
            label: fullLabel,
            description,
            section: currentSection,
            type: "radio",
            options,
            required: isRequired
          });
          fieldDomRegistry.set(id, {
            id,
            label: fullLabel,
            type: "radio",
            block: rg,
            parentCard: block,
            choices,
            options,
            required: isRequired,
            isGridRow: true
          });
        }
        continue;
      }

      const singleRadios = Array.from(block.querySelectorAll("div[role='radio']")).filter(
        (r) => !isOtherOption(r)
      );
      if (singleRadios.length > 0) {
        const choices = singleRadios
          .map((r) => ({ el: r, text: getChoiceOptionText(r, block) }))
          .filter((c) => c.text !== "");
        const options = choices.map((c) => c.text);

        const id = `field_${++fieldCounter}`;
        formFields.push({
          id,
          label: label || "Trắc nghiệm",
          description,
          section: currentSection,
          type: "radio",
          options,
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Trắc nghiệm",
          type: "radio",
          block,
          choices,
          options,
          required: isRequired
        });
        continue;
      }

      // E. CHECKBOX
      const checkboxes = Array.from(block.querySelectorAll("div[role='checkbox']")).filter(
        (cb) => !isOtherOption(cb)
      );
      if (checkboxes.length > 0) {
        const choices = checkboxes
          .map((cb) => ({ el: cb, text: getChoiceOptionText(cb, block) }))
          .filter((c) => c.text !== "");
        const options = choices.map((c) => c.text);

        const id = `field_${++fieldCounter}`;
        formFields.push({
          id,
          label: label || "Hộp kiểm",
          description,
          section: currentSection,
          type: "checkbox",
          options,
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Hộp kiểm",
          type: "checkbox",
          block,
          choices,
          options,
          required: isRequired
        });
        continue;
      }

      // F. TEXTAREA
      const textarea = block.querySelector("textarea.KHxj8b, textarea");
      if (textarea) {
        const id = `field_${++fieldCounter}`;
        formFields.push({
          id,
          label: label || "Câu trả lời dài",
          description,
          section: currentSection,
          type: "textarea",
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Câu trả lời dài",
          type: "textarea",
          block,
          inputEl: textarea,
          required: isRequired
        });
        continue;
      }

      // G. TEXT
      const textInput = block.querySelector(
        "input.whsOnd, input[type='text']:not(.Hvn9fb), input[type='email'], input[type='number'], input[type='tel'], input[type='url']"
      );
      if (textInput) {
        const id = `field_${++fieldCounter}`;
        formFields.push({
          id,
          label: label || "Câu trả lời ngắn",
          description,
          section: currentSection,
          type: "text",
          required: isRequired
        });
        fieldDomRegistry.set(id, {
          id,
          label: label || "Câu trả lời ngắn",
          type: "text",
          block,
          inputEl: textInput,
          required: isRequired
        });
        continue;
      }

      if (label) {
        currentSection = label;
      }
    }

    return { formContext, formFields };
  }

  async function fillGoogleListbox(listbox, targetText) {
    if (!listbox || !targetText) return false;
    const normTarget = targetText.trim().toLowerCase();

    const currentSelected = listbox.querySelector("div[role='option'][aria-selected='true']");
    if (currentSelected) {
      const curVal = (
        currentSelected.getAttribute("data-value") ||
        currentSelected.innerText ||
        ""
      )
        .trim()
        .toLowerCase();
      if (curVal === normTarget) return true;
    }

    const trigger = listbox.querySelector("[role='presentation'], .ry3kXd") || listbox;
    triggerWizClick(trigger);

    let popupOptions = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      await sleep(75);
      const openMenus = Array.from(
        document.querySelectorAll(".OA0qNb [role='option'], .ncFHed [role='option']")
      );
      const visibleOpts = openMenus.filter((el) => el.offsetParent !== null);
      if (visibleOpts.length > 0) {
        popupOptions = visibleOpts;
        break;
      }
    }

    if (popupOptions.length === 0) {
      popupOptions = Array.from(listbox.querySelectorAll("div[role='option']"));
    }

    const matchEl =
      popupOptions.find((o) => (o.getAttribute("data-value") || "").trim() === targetText) ||
      popupOptions.find(
        (o) =>
          (o.getAttribute("data-value") || o.innerText || "").trim().toLowerCase() === normTarget
      );

    if (matchEl) {
      matchEl.click();
      await sleep(40);
      triggerWizClick(matchEl);
      if (matchEl.closest("div[role='listbox']") === listbox) {
        listbox.querySelectorAll("div[role='option']").forEach((o) =>
          o.setAttribute("aria-selected", o === matchEl ? "true" : "false")
        );
      }
      await sleep(130);
      return true;
    }

    document.body.click();
    await sleep(60);
    return false;
  }

  function decorateFieldBlock(block, status, detailText = "") {
    if (!block) return;
    // Xóa toàn bộ badge cũ bên trong card này trước khi gắn badge mới
    block.querySelectorAll(".gf-ai-field-badge").forEach((b) => b.remove());

    const badge = document.createElement("div");
    badge.className = "gf-ai-field-badge";

    if (status === "filled_profile") {
      block.style.outline = "1.5px solid rgba(16, 185, 129, 0.5)";
      block.style.borderRadius = "8px";
      badge.style.cssText =
        "margin-top:8px;padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:500;display:inline-flex;align-items:center;gap:6px;background:rgba(16,185,129,0.12);color:#047857;font-family:system-ui,sans-serif;";
      badge.textContent = `✓ Đã điền: ${detailText}`;
    } else if (status === "filled_survey") {
      block.style.outline = "1.5px solid rgba(99, 102, 241, 0.45)";
      block.style.borderRadius = "8px";
      badge.style.cssText =
        "margin-top:8px;padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:500;display:inline-flex;align-items:center;gap:6px;background:rgba(99,102,241,0.12);color:#4338ca;font-family:system-ui,sans-serif;";
      badge.textContent = `✓ Khảo sát${detailText ? ": " + detailText : ""}`;
    } else if (status === "missing_required") {
      block.style.outline = "2px solid rgba(245, 158, 11, 0.85)";
      block.style.borderRadius = "8px";
      badge.style.cssText =
        "margin-top:8px;padding:4px 10px;border-radius:6px;font-size:11.5px;font-weight:600;display:inline-flex;align-items:center;gap:6px;background:rgba(245,158,11,0.16);color:#b45309;font-family:system-ui,sans-serif;";
      badge.textContent = "⚠ Câu bắt buộc chưa có dữ liệu — vui lòng kiểm tra";
    } else if (status === "skipped") {
      block.style.outline = "";
      badge.style.cssText =
        "margin-top:8px;padding:3px 9px;border-radius:6px;font-size:11px;display:inline-flex;align-items:center;gap:5px;background:rgba(100,116,139,0.1);color:#64748b;font-family:system-ui,sans-serif;";
      badge.textContent = "○ Để trống (null)";
    }

    block.appendChild(badge);
  }

  function clearAllDecorations() {
    document.querySelectorAll(".gf-ai-field-badge").forEach((el) => el.remove());
    document.querySelectorAll("div[role='listitem']").forEach((el) => {
      el.style.outline = "";
    });
  }

  function isFieldCurrentlyFilled(meta) {
    if (!meta) return false;
    switch (meta.type) {
      case "text":
      case "textarea":
        return Boolean(meta.inputEl && String(meta.inputEl.value || "").trim() !== "");
      case "date":
        if (meta.dateInput) return Boolean(meta.dateInput.value);
        return Boolean(meta.dayInput?.value && meta.monthInput?.value);
      case "time":
        if (meta.timeInput) return Boolean(meta.timeInput.value);
        return Boolean(meta.hourInput?.value && meta.minuteInput?.value);
      case "radio":
        return (meta.choices || []).some((c) => c.el.getAttribute("aria-checked") === "true");
      case "checkbox":
        return (meta.choices || []).some((c) => c.el.getAttribute("aria-checked") === "true");
      case "dropdown":
        if (meta.nativeSelect) return Boolean(meta.nativeSelect.value);
        if (meta.listbox) {
          const sel = meta.listbox.querySelector("div[role='option'][aria-selected='true']");
          const dv = sel ? sel.getAttribute("data-value") : "";
          return Boolean(dv && dv.trim() !== "");
        }
        return false;
      default:
        return false;
    }
  }

  function pickFreshComment() {
    const prevIdx = Number(sessionStorage.getItem(LAST_COMMENT_KEY) ?? -1);
    let idx = Math.floor(Math.random() * DIVERSE_SURVEY_COMMENTS.length);
    if (DIVERSE_SURVEY_COMMENTS.length > 1 && idx === prevIdx) {
      idx = (idx + 1) % DIVERSE_SURVEY_COMMENTS.length;
    }
    sessionStorage.setItem(LAST_COMMENT_KEY, String(idx));
    return DIVERSE_SURVEY_COMMENTS[idx];
  }

  /**
   * Nhận diện thang đo xếp từ Tích cực/Cao xuống Tiêu cực/Thấp (VD: Rất cao -> Rất thấp, Rất hiệu quả -> Không hiệu quả)
   */
  function isDescendingPositiveScale(opts = []) {
    if (opts.length < 3) return false;
    const first = normalizeViSimple(opts[0]);
    const last = normalizeViSimple(opts[opts.length - 1]);
    const posPattern =
      /\b(rat cao|cao|rat hieu qua|hieu qua|hoan toan dong y|rat dong y|dong y|rat hai long|hai long|rat thuong xuyen|thuong xuyen|rat can thiet|can thiet|rat quan trong|rat tot|tot|rat thich|rat phu hop)\b/;
    const negPattern =
      /\b(thap|rat thap|khong|kem|yeu|te|it khi|hiem khi|chua bao gio|phan doi)\b/;
    return posPattern.test(first) && negPattern.test(last);
  }

  function pickSmartSurveyAnswer(meta, strategy, qIdx, lastIdx) {
    const opts = meta.options || [];
    if (meta.type === "radio" || meta.type === "dropdown") {
      if (opts.length === 0) return { val: null, chosenIdx: lastIdx };

      // Câu hỏi lọc đầu khảo sát: ưu tiên "Có" / "Đã từng" / "Đang sử dụng" để không bị bỏ qua các câu sau
      if (opts.length >= 2 && opts.length <= 4) {
        const positiveGateIdx = opts.findIndex((o) => {
          const n = normalizeViSimple(o);
          return (
            n === "co" ||
            n === "yes" ||
            n.startsWith("da tung") ||
            n.startsWith("co,") ||
            n.startsWith("co ") ||
            n.startsWith("dang su dung")
          );
        });
        const hasNegativeGate = opts.some((o) => {
          const n = normalizeViSimple(o);
          return n === "khong" || n === "no" || n.startsWith("chua tung");
        });
        if (positiveGateIdx !== -1 && hasNegativeGate) {
          return { val: opts[positiveGateIdx], chosenIdx: positiveGateIdx };
        }
      }

      const count = opts.length;
      let idx = 0;

      if (strategy === "natural_positive") {
        const reversedLikert = isDescendingPositiveScale(opts);
        const roll = Math.random();
        if (count >= 4) {
          if (reversedLikert) {
            idx = roll < 0.48 ? 0 : roll < 0.85 ? 1 : 2;
          } else {
            idx = roll < 0.48 ? count - 1 : roll < 0.85 ? count - 2 : count - 3;
          }
        } else if (count === 3) {
          if (reversedLikert) {
            idx = roll < 0.55 ? 0 : 1;
          } else {
            idx = roll < 0.55 ? count - 1 : 1;
          }
        } else {
          idx = Math.floor(Math.random() * count);
        }
      } else if (strategy === "alternating") {
        idx = qIdx % count;
      } else {
        idx = Math.floor(Math.random() * count);
      }

      if (count > 1 && idx === lastIdx && strategy !== "alternating" && Math.random() > 0.3) {
        if (strategy === "natural_positive" && count >= 4) {
          const reversedLikert = isDescendingPositiveScale(opts);
          if (reversedLikert) idx = idx === 0 ? 1 : 0;
          else idx = idx === count - 1 ? count - 2 : count - 1;
        } else {
          idx = (idx + 1) % count;
        }
      }

      return { val: opts[idx], chosenIdx: idx };
    }

    if (meta.type === "checkbox") {
      if (meta.isEmailConsent) return { val: opts, chosenIdx: lastIdx };
      if (opts.length === 0) return { val: null, chosenIdx: lastIdx };
      if (opts.length === 1) return { val: [opts[0]], chosenIdx: lastIdx };

      // Chọn ngẫu nhiên một tập con vừa phải (KHÔNG BAO GIỜ lúc nào cũng tick full!)
      // VD: Có 8 môn học -> mỗi lượt ngẫu nhiên chọn từ 1 đến 4 môn khác nhau, đảm bảo khác lượt vừa điền trước đó!
      const maxPick =
        opts.length === 2
          ? (Math.random() < 0.7 ? 1 : 2)
          : Math.min(Math.max(2, Math.ceil(opts.length * 0.5)), 4);
      const minPick = 1;

      const prevKey = `GF_LAST_CB_${meta.id}`;
      const prevSig = sessionStorage.getItem(prevKey) || "";
      let chosenSubset = [];

      for (let attempt = 0; attempt < 10; attempt++) {
        const pickCount =
          Math.floor(Math.random() * (maxPick - minPick + 1)) + minPick;
        const shuffled = [...opts].sort(() => Math.random() - 0.5);
        // Giữ nguyên thứ tự xuất hiện ban đầu cho đẹp
        const pickedSet = new Set(shuffled.slice(0, pickCount));
        chosenSubset = opts.filter((o) => pickedSet.has(o));
        const sig = chosenSubset.join("||");
        if (sig !== prevSig) {
          sessionStorage.setItem(prevKey, sig);
          break;
        }
      }

      return { val: chosenSubset, chosenIdx: lastIdx };
    }

    if (meta.type === "textarea") {
      if (!meta.required) return { val: null, chosenIdx: lastIdx };
      return { val: pickFreshComment(), chosenIdx: lastIdx };
    }

    if (meta.type === "text" && meta.required) {
      return { val: pickFreshComment(), chosenIdx: lastIdx };
    }

    return { val: null, chosenIdx: lastIdx };
  }

  async function fillSingleFieldMeta(meta, val) {
    if (val === null || val === undefined || val === "") return false;

    if (meta.type === "text" || meta.type === "textarea") {
      return setNativeInputValue(meta.inputEl, String(val));
    }

    if (meta.type === "date") {
      const parts = String(val).split("-");
      if (meta.dateInput) return setNativeInputValue(meta.dateInput, String(val));
      if (parts.length === 3) {
        const [yyyy, mm, dd] = parts;
        if (meta.dayInput) setNativeInputValue(meta.dayInput, dd);
        if (meta.monthInput) setNativeInputValue(meta.monthInput, mm);
        if (meta.yearInput) setNativeInputValue(meta.yearInput, yyyy);
        return true;
      }
      return false;
    }

    if (meta.type === "time") {
      const [hh, mm] = String(val).split(":");
      if (meta.timeInput) return setNativeInputValue(meta.timeInput, `${hh}:${mm}`);
      if (hh !== undefined && mm !== undefined) {
        let hourNum = Number(hh);
        if (meta.amPmListbox && hourNum > 12) hourNum -= 12;
        if (meta.hourInput) setNativeInputValue(meta.hourInput, String(hourNum).padStart(2, "0"));
        if (meta.minuteInput) setNativeInputValue(meta.minuteInput, String(mm).padStart(2, "0"));
        return true;
      }
      return false;
    }

    if (meta.type === "radio") {
      const targetStr = String(val).trim();
      const choice =
        meta.choices.find((c) => c.text === targetStr) ||
        meta.choices.find((c) => c.text.toLowerCase() === targetStr.toLowerCase());
      if (choice) {
        return await selectGoogleRadioVerified(choice.el);
      }
      return false;
    }

    if (meta.type === "checkbox") {
      const arr = Array.isArray(val) ? val.map((v) => String(v).trim()) : [String(val).trim()];
      const lowerSet = new Set(arr.map((v) => v.toLowerCase()));
      let anyChecked = false;
      for (const c of meta.choices) {
        const shouldCheck = arr.includes(c.text) || lowerSet.has(c.text.toLowerCase());
        await setGoogleCheckboxVerified(c.el, shouldCheck);
        if (shouldCheck) anyChecked = true;
      }
      return anyChecked;
    }

    if (meta.type === "dropdown") {
      if (meta.listbox) {
        return await fillGoogleListbox(meta.listbox, String(val));
      }
      if (meta.nativeSelect) {
        const opt = Array.from(meta.nativeSelect.options).find(
          (o) => o.text.trim() === String(val).trim() || o.value.trim() === String(val).trim()
        );
        if (opt) {
          meta.nativeSelect.value = opt.value;
          meta.nativeSelect.dispatchEvent(new Event("change", { bubbles: true }));
          return true;
        }
      }
    }

    return false;
  }

  async function applyMappedValues(mappedValues = {}, options = {}) {
    const highlight = options.highlightFields !== false;
    const fillUnmatchedSurvey = options.fillUnmatchedSurvey !== false;
    const overwriteSurvey = options.overwriteSurvey === true;
    const surveyStrategy = options.surveyStrategy || "natural_positive";

    let profileFilledCount = 0;
    let surveyFilledCount = 0;
    let skippedNullCount = 0;
    const missingRequiredBlocks = [];

    let surveyIdx = Math.floor(Math.random() * 5);
    let lastChosenIdx = -1;

    for (const [id, meta] of fieldDomRegistry.entries()) {
      const cardEl = meta.parentCard || meta.block;
      let val = Object.prototype.hasOwnProperty.call(mappedValues, id) ? mappedValues[id] : null;
      let source = "profile";

      if ((val === null || val === undefined || val === "") && fillUnmatchedSurvey) {
        if (overwriteSurvey || !isFieldCurrentlyFilled(meta)) {
          const picked = pickSmartSurveyAnswer(meta, surveyStrategy, surveyIdx++, lastChosenIdx);
          if (picked.val !== null) {
            val = picked.val;
            lastChosenIdx = picked.chosenIdx;
            source = "survey";
          }
        }
      }

      if (val === null || val === undefined || val === "") {
        skippedNullCount++;
        const alreadyHasVal = isFieldCurrentlyFilled(meta);
        if (!alreadyHasVal && meta.required) {
          missingRequiredBlocks.push(cardEl);
          if (highlight) decorateFieldBlock(cardEl, "missing_required");
        } else if (!alreadyHasVal && highlight && !meta.isGridRow) {
          decorateFieldBlock(cardEl, "skipped");
        }
        continue;
      }

      const didFill = await fillSingleFieldMeta(meta, val);
      if (didFill) {
        if (source === "profile") profileFilledCount++;
        else surveyFilledCount++;

        if (highlight) {
          const preview = Array.isArray(val) ? val.join(", ") : String(val);
          const shortPreview = preview.length > 38 ? preview.slice(0, 38) + "…" : preview;
          decorateFieldBlock(
            cardEl,
            source === "profile" ? "filled_profile" : "filled_survey",
            meta.isGridRow ? "" : shortPreview
          );
        }
      } else if (!isFieldCurrentlyFilled(meta) && meta.required) {
        missingRequiredBlocks.push(cardEl);
        if (highlight) decorateFieldBlock(cardEl, "missing_required");
      }
    }

    return {
      totalFields: fieldDomRegistry.size,
      filledCount: profileFilledCount + surveyFilledCount,
      profileFilledCount,
      surveyFilledCount,
      skippedNullCount,
      missingRequiredCount: missingRequiredBlocks.length,
      firstMissingRequiredEl: missingRequiredBlocks[0] || null
    };
  }

  function findNavigationButtons() {
    const buttons = Array.from(document.querySelectorAll("div[role='button'], button"));
    let nextBtn = null;
    let submitBtn = document.querySelector("[jsname='M2UYVd']");

    for (const btn of buttons) {
      if (btn.offsetParent === null) continue;
      const txt = (btn.innerText || btn.getAttribute("aria-label") || "").trim().toLowerCase();

      if (!submitBtn && /^(gửi|submit|hoàn tất|nộp|nộp bài)$/i.test(txt)) {
        submitBtn = btn;
      }
      if (!nextBtn && /^(tiếp|tiếp theo|next|continue)$/i.test(txt)) {
        nextBtn = btn;
      }
    }

    return { nextBtn, submitBtn };
  }

  function updateHudPersonaHeader(profile, isRandomMode) {
    const hdrEl = document.getElementById("gf-ai-hud-profile");
    if (!hdrEl || !profile) return;
    if (isRandomMode) {
      hdrEl.innerHTML = `🎲 Vừa tạo: <strong style="color:#e0e7ff;">${profile.fullName}</strong> (${profile.gender}, ${profile.age}t)`;
    } else {
      hdrEl.textContent = `👤 Cố định: ${profile.fullName || "Hồ sơ"} • ${profile.gender || ""} • ${profile.age || ""}t`;
    }
  }

  /**
   * Chu trình chính: Quét Google Form -> Sinh người mới (nếu bật) -> Ánh xạ & Điền -> Tiếp / Gửi
   */
  async function runSmartProfileAutoFill(customOpts = {}) {
    updateHudStatus("⏳ Đang sinh dữ liệu mới và điền tự động...", "#38bdf8");

    const { formContext, formFields } = extractGoogleFormFields();
    if (formFields.length === 0) {
      sessionStorage.removeItem(AUTO_FLOW_KEY);
      const msg = "⚠️ Không tìm thấy trường câu hỏi nào trên trang này.";
      updateHudStatus(msg, "#fbbf24");
      return { success: false, error: msg };
    }

    const stateResp = await chrome.runtime.sendMessage({ action: "GET_AGENT_STATE" });
    const aiSettings = stateResp?.aiSettings || {};
    const randomizePersonaEachFill =
      customOpts.randomizePersonaEachFill ?? aiSettings.randomizePersonaEachFill ?? true;
    const fillUnmatchedSurvey =
      customOpts.fillUnmatchedSurvey ?? aiSettings.fillUnmatchedSurvey ?? true;
    const autoNext = customOpts.autoNextPage ?? aiSettings.autoNextPage ?? false;
    const autoSubmit = customOpts.autoSubmit ?? aiSettings.autoSubmit ?? false;
    const highlightFields = customOpts.highlightFields ?? aiSettings.highlightFields ?? true;

    const mapResp = await chrome.runtime.sendMessage({
      action: "MAP_FORM_FIELDS",
      formContext,
      formFields,
      sessionPersona: customOpts.sessionPersona || null,
      overrideSettings: {
        randomizePersonaEachFill
      }
    });

    if (!mapResp || !mapResp.success) {
      sessionStorage.removeItem(AUTO_FLOW_KEY);
      const errMsg = mapResp?.error || "Không thể ánh xạ dữ liệu.";
      updateHudStatus("❌ " + errMsg, "#f87171");
      return { success: false, error: errMsg };
    }

    const usedProfile = mapResp.usedProfile;
    updateHudPersonaHeader(usedProfile, Boolean(mapResp.isRandomized));

    // Khi bấm nút Điền mới (không phải đang tự chuyển trang giữa chừng), cho phép đổi mới cả câu khảo sát
    const stats = await applyMappedValues(mapResp.mappedValues, {
      highlightFields,
      fillUnmatchedSurvey,
      overwriteSurvey: !customOpts.isContinuation,
      surveyStrategy: aiSettings.surveyStrategy || "natural_positive"
    });

    const whoLabel = mapResp.isRandomized && usedProfile?.fullName ? ` [${usedProfile.fullName}]` : "";
    const summaryMsg = `✅ Đã điền ${stats.filledCount}/${stats.totalFields} câu${whoLabel}`;
    updateHudStatus(summaryMsg, "#34d399");

    if (autoNext || autoSubmit) {
      if (stats.missingRequiredCount > 0) {
        sessionStorage.removeItem(AUTO_FLOW_KEY);
        if (stats.firstMissingRequiredEl) {
          stats.firstMissingRequiredEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        const stopMsg = `⚠️ Tạm dừng chuyển trang: Còn ${stats.missingRequiredCount} câu bắt buộc trống.`;
        updateHudStatus(stopMsg, "#fbbf24");
        return {
          success: true,
          ...stats,
          usedProfile,
          pausedForRequired: true
        };
      }

      const { nextBtn, submitBtn } = findNavigationButtons();

      if (autoNext && nextBtn && !submitBtn) {
        const prevFlow = JSON.parse(sessionStorage.getItem(AUTO_FLOW_KEY) || '{"step":0}');
        if ((prevFlow.step || 0) < MAX_AUTO_PAGES) {
          // Giữ nguyên sessionPersona qua các trang Tiếp theo của CÙNG 1 lượt điền
          sessionStorage.setItem(
            AUTO_FLOW_KEY,
            JSON.stringify({
              active: true,
              step: (prevFlow.step || 0) + 1,
              randomizePersonaEachFill,
              sessionPersona: usedProfile,
              fillUnmatchedSurvey,
              autoNext,
              autoSubmit,
              ts: Date.now()
            })
          );
          updateHudStatus("⏭️ Đã điền xong trang này, đang bấm 'Tiếp' sang trang sau...", "#818cf8");
          await sleep(450);
          nextBtn.click();
          await sleep(60);
          triggerWizClick(nextBtn);
        } else {
          sessionStorage.removeItem(AUTO_FLOW_KEY);
        }
      } else if (autoSubmit && submitBtn) {
        sessionStorage.removeItem(AUTO_FLOW_KEY);
        scheduleAutoSubmitWithCancel(submitBtn);
      } else {
        sessionStorage.removeItem(AUTO_FLOW_KEY);
      }
    }

    return {
      success: true,
      ...stats,
      usedProfile,
      isRandomized: mapResp.isRandomized,
      modeUsed: mapResp.modeUsed
    };
  }

  function scheduleAutoSubmitWithCancel(submitBtn) {
    if (autoSubmitTimer) clearTimeout(autoSubmitTimer);
    const statusEl = document.getElementById("gf-ai-hud-status");
    if (statusEl) {
      statusEl.style.color = "#fbbf24";
      statusEl.innerHTML = `🚀 Chuẩn bị tự động bấm <strong>Gửi</strong> sau 1.5s... <button id="gf-ai-cancel-submit" style="margin-left:6px;background:#ef4444;color:#fff;border:none;border-radius:4px;padding:2px 7px;cursor:pointer;font-size:11px;font-weight:600;">Hủy</button>`;
      document.getElementById("gf-ai-cancel-submit")?.addEventListener("click", () => {
        clearTimeout(autoSubmitTimer);
        autoSubmitTimer = null;
        updateHudStatus("✋ Đã hủy tự động Gửi. Bạn có thể tự kiểm tra lại.", "#94a3b8");
      });
    }

    autoSubmitTimer = setTimeout(() => {
      updateHudStatus("🚀 Đang gửi biểu mẫu (Auto-Submit)...", "#10b981");
      submitBtn.click();
      triggerWizClick(submitBtn);
    }, 1500);
  }

  async function runSurveyQuickFill(strategy = "natural_positive", opts = {}) {
    const onlyUnfilled = opts.onlyUnfilled === true;
    extractGoogleFormFields();

    let filledCount = 0;
    let lastIdx = -1;
    let qIdx = Math.floor(Math.random() * 4);

    for (const [, meta] of fieldDomRegistry.entries()) {
      if (onlyUnfilled && isFieldCurrentlyFilled(meta)) continue;
      const picked = pickSmartSurveyAnswer(meta, strategy, qIdx++, lastIdx);
      if (picked.val !== null) {
        const ok = await fillSingleFieldMeta(meta, picked.val);
        if (ok) {
          filledCount++;
          lastIdx = picked.chosenIdx;
          decorateFieldBlock(meta.parentCard || meta.block, "filled_survey");
        }
      }
    }

    updateHudStatus(`✨ Đã đổi phương án khảo sát cho ${filledCount} câu hỏi!`, "#34d399");
    return { success: true, totalFilled: filledCount };
  }

  async function clearCurrentForm() {
    clearAllDecorations();
    sessionStorage.removeItem(AUTO_FLOW_KEY);
    if (autoSubmitTimer) {
      clearTimeout(autoSubmitTimer);
      autoSubmitTimer = null;
    }

    const checkedCbs = Array.from(
      document.querySelectorAll("div[role='checkbox'][aria-checked='true']")
    );
    for (const cb of checkedCbs) {
      await setGoogleCheckboxVerified(cb, false);
    }

    document
      .querySelectorAll(
        "input.whsOnd, textarea.KHxj8b, input[type='text'], input[type='email'], input[type='date'], input[type='time'], textarea"
      )
      .forEach((el) => setNativeInputValue(el, ""));

    updateHudStatus("🧹 Đã xóa nội dung các ô nhập và hộp kiểm.", "#94a3b8");
    return { success: true };
  }

  function updateHudStatus(message, color = "#38bdf8") {
    const el = document.getElementById("gf-ai-hud-status");
    if (!el) return;
    el.style.color = color;
    el.textContent = message;
  }

  async function mountFloatingHud() {
    if (!isGoogleFormPage() || isConfirmationPage()) return;
    if (document.getElementById("gf-ai-agent-hud")) return;

    let aiSettings = {};
    let activeProfile = {};
    try {
      const resp = await chrome.runtime.sendMessage({ action: "GET_AGENT_STATE" });
      if (resp?.success) {
        aiSettings = resp.aiSettings || {};
        activeProfile = resp.activeProfile || {};
      }
    } catch {
      // ignore
    }

    if (aiSettings.showFloatingHud === false) return;
    const isRandDefault = aiSettings.randomizePersonaEachFill !== false;

    const hud = document.createElement("div");
    hud.id = "gf-ai-agent-hud";
    hud.style.cssText =
      "position:fixed;bottom:20px;right:20px;z-index:2147483646;font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;";

    hud.innerHTML = `
      <div id="gf-ai-hud-panel" style="background:rgba(15,23,42,0.97);backdrop-filter:blur(12px);color:#f8fafc;border:1px solid rgba(99,102,241,0.6);border-radius:16px;padding:14px 16px;box-shadow:0 20px 35px -8px rgba(0,0,0,0.65);width:348px;box-sizing:border-box;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #1e293b;">
          <div style="display:flex;align-items:center;gap:7px;min-width:0;">
            <span style="font-size:16px;">🤖</span>
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:700;color:#a5b4fc;line-height:1.2;">Google Form AI Filler <span style="font-size:10px;color:#34d399;">v2.2</span></div>
              <div id="gf-ai-hud-profile" style="font-size:10.5px;color:#94a3b8;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${
                  isRandDefault
                    ? "🎲 Chế độ: Đổi người mới mỗi lượt điền"
                    : `👤 Cố định: ${activeProfile.fullName || "Hồ sơ"}`
                }
              </div>
            </div>
          </div>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <button id="gf-ai-hud-quickedit-btn" title="Sửa Hồ sơ cố định" style="background:#1e293b;border:1px solid #334155;color:#cbd5e1;border-radius:6px;padding:3px 7px;cursor:pointer;font-size:11px;">✏️ Hồ sơ</button>
            <button id="gf-ai-hud-settings" title="Cài đặt đầy đủ & API Key" style="background:#1e293b;border:1px solid #334155;color:#cbd5e1;border-radius:6px;padding:3px 6px;cursor:pointer;font-size:11px;">⚙️</button>
            <button id="gf-ai-hud-min" title="Thu gọn" style="background:#1e293b;border:1px solid #334155;color:#cbd5e1;border-radius:6px;padding:3px 7px;cursor:pointer;font-size:11px;">—</button>
          </div>
        </div>

        <div id="gf-ai-quickedit-drawer" style="display:none;background:#172033;border:1px solid #334155;border-radius:10px;padding:9px 10px;margin-bottom:10px;font-size:11.5px;">
          <div style="font-weight:700;color:#c7d2fe;margin-bottom:6px;">✏️ Hồ sơ cố định (dùng khi tắt Đổi người mới):</div>
          <div style="display:grid;grid-template-columns:1.3fr 0.7fr;gap:6px;margin-bottom:6px;">
            <input id="gf-qe-name" placeholder="Họ và tên" value="${activeProfile.fullName || ""}" style="background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;" />
            <input id="gf-qe-gender" placeholder="Nam / Nữ" value="${activeProfile.gender || ""}" style="background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;" />
          </div>
          <div style="display:grid;grid-template-columns:0.6fr 1.4fr;gap:6px;margin-bottom:6px;">
            <input id="gf-qe-age" placeholder="Tuổi" value="${activeProfile.age || ""}" style="background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;" />
            <input id="gf-qe-occ" placeholder="Nghề nghiệp" value="${activeProfile.occupation || ""}" style="background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;" />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
            <input id="gf-qe-phone" placeholder="SĐT" value="${activeProfile.phone || ""}" style="background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;" />
            <input id="gf-qe-income" placeholder="Thu nhập" value="${activeProfile.monthlyIncome || ""}" style="background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;" />
          </div>
          <input id="gf-qe-email" placeholder="Email" value="${activeProfile.email || ""}" style="width:100%;box-sizing:border-box;background:#0f172a;border:1px solid #334155;color:#fff;border-radius:6px;padding:5px 7px;font-size:11.5px;margin-bottom:7px;" />
          <button id="gf-qe-save" style="width:100%;background:#059669;color:#fff;border:none;border-radius:6px;padding:6px;font-weight:700;cursor:pointer;font-size:11.5px;">💾 Lưu hồ sơ cố định</button>
        </div>

        <div id="gf-ai-hud-body">
          <button id="gf-ai-btn-smart" style="width:100%;background:linear-gradient(135deg,#4f46e5,#6366f1);color:#fff;border:none;padding:10px 12px;border-radius:10px;cursor:pointer;font-weight:700;font-size:12.5px;display:flex;align-items:center;justify-content:center;gap:7px;box-shadow:0 4px 12px rgba(79,70,229,0.4);margin-bottom:10px;">
            <span>✨ Điền Tự Động Ngay (Mỗi Lần Khác Nhau)</span>
          </button>

          <div style="display:flex;flex-direction:column;gap:6px;background:#1e293b;padding:8px 10px;border-radius:9px;margin-bottom:9px;font-size:11.5px;color:#cbd5e1;">
            <label style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;color:#e0e7ff;font-weight:600;" title="Mỗi lần bấm Điền sẽ tạo Họ tên, Email, SĐT, Giới tính, Độ tuổi, Nghề nghiệp... hoàn toàn mới không trùng nhau">
              <span>🎲 Đổi người mới mỗi lần điền (Khác tên)</span>
              <input type="checkbox" id="gf-ai-chk-rand-persona" ${isRandDefault ? "checked" : ""} style="accent-color:#818cf8;cursor:pointer;" />
            </label>
            <label style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
              <span>🎯 Tự chọn cả câu khảo sát ngoài hồ sơ</span>
              <input type="checkbox" id="gf-ai-chk-survey" ${aiSettings.fillUnmatchedSurvey !== false ? "checked" : ""} style="accent-color:#6366f1;cursor:pointer;" />
            </label>
            <label style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
              <span>⏭️ Tự bấm "Tiếp" (Form nhiều trang)</span>
              <input type="checkbox" id="gf-ai-chk-next" ${aiSettings.autoNextPage ? "checked" : ""} style="accent-color:#6366f1;cursor:pointer;" />
            </label>
            <label style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;">
              <span>🚀 Tự động bấm "Gửi" (Auto-Submit)</span>
              <input type="checkbox" id="gf-ai-chk-submit" ${aiSettings.autoSubmit ? "checked" : ""} style="accent-color:#10b981;cursor:pointer;" />
            </label>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:5px;margin-bottom:7px;">
            <button id="gf-ai-btn-pos" style="background:#059669;color:#fff;border:none;padding:6px 6px;border-radius:7px;cursor:pointer;font-size:11px;font-weight:600;">🌟 4-5★</button>
            <button id="gf-ai-btn-rand" style="background:#0284c7;color:#fff;border:none;padding:6px 6px;border-radius:7px;cursor:pointer;font-size:11px;font-weight:600;">🎲 Đa dạng</button>
            <button id="gf-ai-btn-clear" style="background:#334155;color:#e2e8f0;border:none;padding:6px 6px;border-radius:7px;cursor:pointer;font-size:11px;font-weight:500;">🧹 Xóa</button>
          </div>

          <div id="gf-ai-hud-status" style="margin-top:6px;font-size:11.5px;color:#38bdf8;line-height:1.4;min-height:16px;">
            Bấm nút tím để điền ngay (mỗi lượt 1 tên & thông tin mới).
          </div>
        </div>
      </div>

      <button id="gf-ai-hud-pill" style="display:none;background:linear-gradient(135deg,#4f46e5,#6366f1);color:#fff;border:none;border-radius:999px;padding:10px 15px;font-weight:700;font-size:12.5px;cursor:pointer;box-shadow:0 10px 25px rgba(79,70,229,0.5);align-items:center;gap:6px;">
        🤖 AI Form Filler
      </button>
    `;

    document.body.appendChild(hud);

    const panel = document.getElementById("gf-ai-hud-panel");
    const pill = document.getElementById("gf-ai-hud-pill");
    const drawer = document.getElementById("gf-ai-quickedit-drawer");
    const chkRandPersona = document.getElementById("gf-ai-chk-rand-persona");
    const chkSurvey = document.getElementById("gf-ai-chk-survey");
    const chkNext = document.getElementById("gf-ai-chk-next");
    const chkSubmit = document.getElementById("gf-ai-chk-submit");
    const mainBtn = document.getElementById("gf-ai-btn-smart");

    const refreshMainBtnLabel = () => {
      mainBtn.innerHTML = chkRandPersona.checked
        ? "<span>✨ Điền Tự Động Ngay (Mỗi Lần Khác Nhau)</span>"
        : "<span>✨ Điền Tự Động Theo Hồ Sơ Cố Định</span>";
      if (!chkRandPersona.checked) {
        updateHudPersonaHeader(activeProfile, false);
      } else {
        document.getElementById("gf-ai-hud-profile").textContent =
          "🎲 Chế độ: Đổi người mới mỗi lượt điền";
      }
    };
    refreshMainBtnLabel();

    document.getElementById("gf-ai-hud-min").onclick = () => {
      panel.style.display = "none";
      pill.style.display = "inline-flex";
    };
    pill.onclick = () => {
      pill.style.display = "none";
      panel.style.display = "block";
    };

    document.getElementById("gf-ai-hud-quickedit-btn").onclick = () => {
      drawer.style.display = drawer.style.display === "none" ? "block" : "none";
    };

    document.getElementById("gf-qe-save").onclick = async () => {
      const updates = {
        fullName: document.getElementById("gf-qe-name").value.trim(),
        gender: document.getElementById("gf-qe-gender").value.trim(),
        age: document.getElementById("gf-qe-age").value.trim(),
        occupation: document.getElementById("gf-qe-occ").value.trim(),
        phone: document.getElementById("gf-qe-phone").value.trim(),
        monthlyIncome: document.getElementById("gf-qe-income").value.trim(),
        email: document.getElementById("gf-qe-email").value.trim()
      };
      const res = await chrome.runtime.sendMessage({
        action: "SAVE_QUICK_PROFILE_FROM_HUD",
        profileUpdates: updates
      });
      if (res?.success) {
        activeProfile = res.activeProfile;
        drawer.style.display = "none";
        refreshMainBtnLabel();
        updateHudStatus("💾 Đã lưu hồ sơ cố định!", "#34d399");
      }
    };

    document.getElementById("gf-ai-hud-settings").onclick = () => {
      chrome.runtime.sendMessage({ action: "OPEN_OPTIONS_PAGE" });
    };

    const syncToggles = () => {
      refreshMainBtnLabel();
      chrome.runtime.sendMessage({
        action: "UPDATE_QUICK_TOGGLES",
        updates: {
          randomizePersonaEachFill: chkRandPersona.checked,
          fillUnmatchedSurvey: chkSurvey.checked,
          autoNextPage: chkNext.checked,
          autoSubmit: chkSubmit.checked
        }
      });
    };
    chkRandPersona.onchange = syncToggles;
    chkSurvey.onchange = syncToggles;
    chkNext.onchange = syncToggles;
    chkSubmit.onchange = syncToggles;

    mainBtn.onclick = () => {
      // Xóa trạng thái trang cũ để bắt đầu một lượt người mới hoàn toàn
      sessionStorage.removeItem(AUTO_FLOW_KEY);
      runSmartProfileAutoFill({
        randomizePersonaEachFill: chkRandPersona.checked,
        fillUnmatchedSurvey: chkSurvey.checked,
        autoNextPage: chkNext.checked,
        autoSubmit: chkSubmit.checked,
        isContinuation: false
      });
    };

    document.getElementById("gf-ai-btn-pos").onclick = () => {
      runSurveyQuickFill("natural_positive", { onlyUnfilled: false });
    };
    document.getElementById("gf-ai-btn-rand").onclick = () => {
      runSurveyQuickFill("diverse_random", { onlyUnfilled: false });
    };
    document.getElementById("gf-ai-btn-clear").onclick = () => {
      clearCurrentForm();
    };
  }

  async function resumeMultiPageFlowIfNeeded() {
    if (!isGoogleFormPage()) return;
    if (isConfirmationPage()) {
      sessionStorage.removeItem(AUTO_FLOW_KEY);
      return;
    }

    const raw = sessionStorage.getItem(AUTO_FLOW_KEY);
    if (!raw) return;

    try {
      const flow = JSON.parse(raw);
      if (flow && flow.active && Date.now() - (flow.ts || 0) < 30000) {
        await sleep(650);
        await runSmartProfileAutoFill({
          randomizePersonaEachFill: flow.randomizePersonaEachFill,
          sessionPersona: flow.sessionPersona || null,
          fillUnmatchedSurvey: flow.fillUnmatchedSurvey !== false,
          autoNextPage: flow.autoNext,
          autoSubmit: flow.autoSubmit,
          isContinuation: true
        });
      } else {
        sessionStorage.removeItem(AUTO_FLOW_KEY);
      }
    } catch {
      sessionStorage.removeItem(AUTO_FLOW_KEY);
    }
  }

  chrome.runtime?.onMessage?.addListener((req, sender, sendResponse) => {
    if (!req || !req.action) return false;

    if (req.action === "PING_CONTENT_SCRIPT") {
      const { formContext, formFields } = extractGoogleFormFields();
      sendResponse({
        success: true,
        isGoogleForm: isGoogleFormPage(),
        fieldCount: formFields.length,
        formTitle: formContext.title
      });
      return true;
    }

    if (req.action === "RUN_SMART_AUTOFILL") {
      sessionStorage.removeItem(AUTO_FLOW_KEY);
      runSmartProfileAutoFill({ ...(req.options || {}), isContinuation: false })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (req.action === "RUN_SURVEY_FILL") {
      runSurveyQuickFill(req.strategy || "natural_positive", {
        onlyUnfilled: req.onlyUnfilled === true
      })
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }

    if (req.action === "CLEAR_FORM") {
      clearCurrentForm().then((res) => sendResponse(res));
      return true;
    }

    return false;
  });

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", () => {
      mountFloatingHud();
      resumeMultiPageFlowIfNeeded();
    });
  } else {
    mountFloatingHud();
    resumeMultiPageFlowIfNeeded();
  }
})();
