/**
 * Google Form AI Auto-Filler - Core Mapping Engine (AI + Offline Semantic Fallback)
 * Hỗ trợ đầy đủ cả Biểu mẫu Thông tin cá nhân & Phiếu khảo sát (Độ tuổi, Nghề nghiệp, Thu nhập, Thang đo).
 */

export const SYSTEM_PROMPT = `Bạn là một hệ thống AI chuyên ánh xạ (mapping) dữ liệu cá nhân vào các trường câu hỏi của Google Forms.

NHIỆM VỤ:
Dựa vào \`user_profile\` (thông tin người dùng) và \`form_fields\` (danh sách câu hỏi trích xuất từ Google Forms), hãy xác định giá trị phù hợp nhất để điền vào từng trường.

QUY TẮC BẮT BUỘC:
1. Chỉ trả về duy nhất một JSON Object hợp lệ, không thêm lời giải thích, không bọc markdown nếu không cần thiết.
2. Key của JSON trả về phải khớp chính xác với \`id\` của từng trường trong \`form_fields\`.
3. Xử lý theo từng loại trường (\`type\`):
   - \`text\` / \`textarea\`: Trả về chuỗi (string) ngắn gọn, đúng định dạng câu hỏi yêu cầu (VD: nếu hỏi "Năm sinh" chỉ trả về "1998", không trả về cả ngày tháng).
   - \`radio\` / \`dropdown\`: Bắt buộc trả về CHÍNH XÁC 1 chuỗi nằm trong mảng \`options\` đã cho (hãy tự suy luận khoảng độ tuổi từ ngày sinh/tuổi, nghề nghiệp, trình độ học vấn hoặc mức thu nhập tương ứng với \`options\`).
   - \`checkbox\`: Trả về một mảng các chuỗi (array of strings) khớp CHÍNH XÁC với các phần tử trong mảng \`options\`.
   - \`date\`: Trả về định dạng \`YYYY-MM-DD\`.
   - \`time\`: Trả về định dạng \`HH:mm\`.
4. Nếu \`user_profile\` không có thông tin để trả lời một câu hỏi, tuyệt đối KHÔNG tự bịa đặt — hãy trả về \`null\` cho \`id\` đó.
5. Hiểu được ngữ nghĩa tiếng Việt, tiếng Anh và các từ viết tắt phổ biến (VD: SĐT, CCCD, MSSV, DOB, Email, Độ tuổi, Nghề nghiệp, Thu nhập, Địa chỉ thường trú...).`;

export const DEFAULT_USER_PROFILE = {
  profileName: "Hồ sơ mặc định (Sinh viên)",
  fullName: "Nguyễn Văn Minh",
  studentOrEmployeeId: "22110125",
  email: "nguyenvanminh.sv@gmail.com",
  phone: "0912345678",
  dob: "2004-06-15", // Tự tính tuổi (~22 tuổi -> khớp "Từ 18 - 24 tuổi")
  age: "22",
  gender: "Nam",
  occupation: "Học sinh/sinh viên",
  monthlyIncome: "3.500.000", // Khoảng 3.5 triệu VNĐ/tháng
  nationalId: "079204001234",
  nationalIdIssueDate: "2021-08-20",
  nationalIdIssuePlace: "Cục Cảnh sát QLHC về TTXH",
  organization: "Trường Đại học Kinh tế - Luật",
  department: "Khoa Hệ thống Thông tin",
  majorOrRole: "Thương mại điện tử",
  className: "K22TMĐT",
  courseYear: "Năm 3 (2022 - 2026)",
  gpa: "3.55",
  educationLevel: "Đại học",
  permanentAddress: "120 Nguyễn Thị Minh Khai, Quận 3, TP. Hồ Chí Minh",
  currentAddress: "Khu phố 6, Phường Linh Xuân, TP. Thủ Đức, TP. Hồ Chí Minh",
  hometown: "TP. Hồ Chí Minh",
  skills: "Microsoft Office, Python, SQL, Phân tích dữ liệu",
  languages: "Tiếng Việt, Tiếng Anh",
  socialLinks: "",
  customNotes: "Sinh viên đại học năm 3, thường xuyên mua sắm trực tuyến (Shopee, TikTok Shop), thanh toán qua ví điện tử/ngân hàng.",
  customJson: "{}"
};

export const DEFAULT_SETTINGS = {
  provider: "gemini", // "gemini" | "openai" | "groq" | "offline"
  geminiApiKey: "",
  geminiModel: "gemini-2.5-flash",
  openaiApiKey: "",
  openaiModel: "gpt-4o-mini",
  openaiBaseUrl: "https://api.openai.com/v1",
  groqApiKey: "",
  groqModel: "llama-3.3-70b-versatile",
  useOfflineFallback: true,
  randomizePersonaEachFill: true, // Mỗi lần điền tự sinh tên & thông tin người dùng mới không trùng nhau
  fillUnmatchedSurvey: true, // Tự động chọn hợp lý cho các câu hỏi khảo sát ngoài hồ sơ
  surveyStrategy: "natural_positive", // "natural_positive" | "diverse_random" | "alternating"
  autoNextPage: false,
  autoSubmit: false,
  highlightFields: true,
  showFloatingHud: true
};

/**
 * Kiểm tra xem một profile có đang hoàn toàn rỗng (từ bản cũ khởi tạo rỗng) hay không
 */
export function isProfileCompletelyEmpty(profile) {
  if (!profile || typeof profile !== "object") return true;
  const checkKeys = [
    "fullName",
    "studentOrEmployeeId",
    "email",
    "phone",
    "dob",
    "age",
    "gender",
    "occupation",
    "nationalId",
    "organization"
  ];
  return checkKeys.every((k) => !profile[k] || String(profile[k]).trim() === "");
}

/**
 * Chuẩn hóa chuỗi tiếng Việt không dấu để so khớp mờ
 */
export function normalizeVi(str) {
  if (!str) return "";
  return String(str)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tính tuổi từ age hoặc dob (YYYY-MM-DD)
 */
export function computeUserAge(userProfile = {}) {
  if (userProfile.age && /^\d{1,3}$/.test(String(userProfile.age).trim())) {
    return Number(String(userProfile.age).trim());
  }
  const dobNorm = normalizeDateString(userProfile.dob);
  if (dobNorm) {
    const birthYear = Number(dobNorm.split("-")[0]);
    const currentYear = new Date().getFullYear();
    if (birthYear > 1900 && birthYear <= currentYear) {
      return currentYear - birthYear;
    }
  }
  return null;
}

/**
 * Đổi chuỗi tiền tệ (VD: "3.500.000", "4 triệu", "4.5tr") sang đơn vị triệu VNĐ (VD: 3.5)
 */
export function parseIncomeInMillions(rawIncome) {
  if (!rawIncome) return null;
  const s = normalizeVi(String(rawIncome));
  // Nếu ghi "3 5 trieu" hoặc "4tr"
  const rawLower = String(rawIncome).toLowerCase().replace(/,/g, ".");
  const millionExplicit = rawLower.match(/(\d+(?:\.\d+)?)\s*(triệu|trieu|tr|m)\b/i);
  if (millionExplicit) {
    return parseFloat(millionExplicit[1]);
  }
  // Nếu ghi số nguyên lớn VD: 3.500.000 hoặc 3500000
  const digitsOnly = String(rawIncome).replace(/[^\d]/g, "");
  if (digitsOnly) {
    const val = Number(digitsOnly);
    if (val >= 100000) return val / 1000000; // Đổi VNĐ -> triệu VNĐ
    if (val > 0 && val < 500) return val; // Đã tính theo triệu
  }
  void s;
  return null;
}

/**
 * Khớp giá trị số (Tuổi hoặc Thu nhập theo triệu VNĐ) vào mảng options chứa khoảng (VD: "Từ 18 - 24 tuổi", "Dưới 5 triệu")
 */
export function matchNumericRangeInOptions(value, options = [], isIncome = false) {
  if (value === null || value === undefined || Number.isNaN(value) || !Array.isArray(options)) {
    return null;
  }

  for (const opt of options) {
    const norm = normalizeVi(opt);
    const rawClean = opt
      .toLowerCase()
      .replace(/(\d)[.,](\d{3})[.,](\d{3})/g, "$1$2$3") // 5.000.000 -> 5000000
      .replace(/,/g, ".");

    // Trích xuất các con số trong option
    const rawNums = (rawClean.match(/\d+(?:\.\d+)?/g) || []).map((n) => {
      const num = parseFloat(n);
      if (isIncome && num >= 100000) return num / 1000000;
      // Trường hợp viết "5.000" nghìn đồng hoặc "1.000.000"
      return num;
    });

    if (rawNums.length === 0) continue;

    // 1. Khoảng từ A đến B: "Từ 18 - 24 tuổi", "18 - 24", "Từ 3 đến 5 triệu"
    if (rawNums.length >= 2 && !/\b(duoi|nho hon|under|less|tren|hon|over|more|tro len)\b/.test(norm)) {
      const min = Math.min(rawNums[0], rawNums[1]);
      const max = Math.max(rawNums[0], rawNums[1]);
      if (value >= min && value <= max) return opt;
    }

    // 2. Khoảng có từ "từ A đến B" (kể cả khi có từ khóa khác)
    if (rawNums.length >= 2 && /\b(tu|from)\b/.test(norm)) {
      const min = rawNums[0];
      const max = rawNums[1];
      if (value >= min && value <= max) return opt;
    }

    // 3. Dưới X ("Dưới 18 tuổi", "< 18", "Dưới 3 triệu", "Ít hơn 5 triệu")
    if (/\b(duoi|nho hon|it hon|under|below|less than)\b/.test(norm) || /<\s*\d/.test(rawClean)) {
      if (value < rawNums[0]) return opt;
    }

    // 4. Trên X / Từ X trở lên ("Trên 35 tuổi", "> 35", "Từ 10 triệu trở lên", "35+")
    if (
      /\b(tren|lon hon|nhieu hon|tro len|over|above|more than)\b/.test(norm) ||
      />\s*\d/.test(rawClean) ||
      /\d+\s*\+/.test(rawClean)
    ) {
      if (value >= rawNums[0]) return opt;
    }

    // 5. Khớp chính xác con số đơn lẻ (VD: Năm thứ 3 -> "Năm 3")
    if (rawNums.length === 1 && Math.abs(rawNums[0] - value) < 0.01) {
      return opt;
    }
  }

  return null;
}

/**
 * Làm sạch user_profile trước khi gửi cho AI
 */
export function buildCleanProfileObject(rawProfile = {}) {
  const cleaned = {};
  const skipKeys = new Set(["profileName", "customJson", "id"]);

  for (const [k, v] of Object.entries(rawProfile)) {
    if (skipKeys.has(k)) continue;
    if (v !== null && v !== undefined && String(v).trim() !== "") {
      cleaned[k] = typeof v === "string" ? v.trim() : v;
    }
  }

  const computedAge = computeUserAge(rawProfile);
  if (computedAge !== null && !cleaned.age) {
    cleaned.age = computedAge;
  }

  if (rawProfile.customJson && String(rawProfile.customJson).trim()) {
    try {
      const parsedExtra = JSON.parse(rawProfile.customJson);
      if (parsedExtra && typeof parsedExtra === "object" && Object.keys(parsedExtra).length > 0) {
        cleaned.extraData = parsedExtra;
      }
    } catch {
      cleaned.extraNotes = String(rawProfile.customJson).trim();
    }
  }

  return cleaned;
}

export function buildUserPrompt(userProfile, formFields, formContext = {}) {
  const cleanProfile = buildCleanProfileObject(userProfile);
  const compactFields = formFields.map((f) => {
    const item = {
      id: f.id,
      label: f.label,
      type: f.type
    };
    if (f.description) item.description = f.description;
    if (f.section) item.section = f.section;
    if (f.required) item.required = true;
    if (Array.isArray(f.options) && f.options.length > 0) {
      item.options = f.options;
    }
    return item;
  });

  return JSON.stringify(
    {
      form_title: formContext.title || undefined,
      form_description: formContext.description || undefined,
      user_profile: cleanProfile,
      form_fields: compactFields
    },
    null,
    2
  );
}

export function parseJsonFromAiText(text) {
  if (!text || typeof text !== "string") {
    throw new Error("Phản hồi từ AI rỗng.");
  }
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      return JSON.parse(fenceMatch[1].trim());
    }
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Không thể phân tích JSON từ phản hồi của AI.");
  }
}

/**
 * Tìm phần tử khớp nhất trong mảng options để luôn trả về CHÍNH XÁC chuỗi trong options
 */
export function matchOptionExactOrNormalized(candidate, options = []) {
  if (candidate === null || candidate === undefined || !Array.isArray(options) || options.length === 0) {
    return null;
  }
  const candStr = String(candidate).trim();
  if (!candStr) return null;

  // 1. Khớp 100%
  const exact = options.find((opt) => opt === candStr);
  if (exact !== undefined) return exact;

  // 2. Không phân biệt hoa thường
  const lower = candStr.toLowerCase();
  const ciMatch = options.find((opt) => opt.trim().toLowerCase() === lower);
  if (ciMatch !== undefined) return ciMatch;

  // 3. Không dấu tiếng Việt
  const normCand = normalizeVi(candStr);
  if (!normCand) return null;
  const normMatch = options.find((opt) => normalizeVi(opt) === normCand);
  if (normMatch !== undefined) return normMatch;

  // 4. Nhóm từ đồng nghĩa phổ biến trên Google Forms tiếng Việt & tiếng Anh
  const synonymGroups = [
    ["nam", "male", "m", "anh", "mr", "nam gioi"],
    ["nu", "female", "f", "chi", "ms", "mrs", "nu gioi"],
    ["khac", "other", "prefer not to say", "khong muon tiet lo"],
    [
      "sinh vien",
      "hoc sinh",
      "hoc sinh sinh vien",
      "hs sv",
      "hssv",
      "student",
      "dang di hoc",
      "undergraduate"
    ],
    [
      "nhan vien van phong",
      "nvvp",
      "di lam",
      "nguoi di lam",
      "office worker",
      "employee",
      "vien chuc",
      "cong chuc"
    ],
    ["kinh doanh tu do", "freelancer", "tu kinh doanh", "lao dong tu do", "buon ban", "self employed"],
    ["co", "yes", "dong y", "true", "roi", "da tung", "dang su dung"],
    ["khong", "no", "chua", "false", "chua tung"],
    ["dai hoc", "cu nhan", "ky su", "bachelor", "bachelor s degree", "undergraduate", "cao dang dai hoc"],
    ["thac si", "master", "master s degree", "cao hoc", "sau dai hoc"],
    ["tien si", "phd", "doctorate"],
    ["cao dang", "college", "associate", "trung cap"],
    ["thpt", "trung hoc pho thong", "high school", "cap 3"]
  ];

  for (const group of synonymGroups) {
    if (group.includes(normCand)) {
      const synOpt = options.find((opt) => {
        const normOpt = normalizeVi(opt);
        return group.includes(normOpt) || group.some((g) => g.length >= 4 && normOpt.includes(g));
      });
      if (synOpt !== undefined) return synOpt;
    }
  }

  // 5. Khớp bao hàm hai chiều
  if (normCand.length >= 3) {
    const partial = options.find((opt) => {
      const normOpt = normalizeVi(opt);
      return normOpt.includes(normCand) || normCand.includes(normOpt);
    });
    if (partial !== undefined) return partial;
  }

  return null;
}

export function normalizeDateString(val) {
  if (!val) return null;
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  return null;
}

export function normalizeTimeString(val) {
  if (!val) return null;
  const s = String(val).trim();
  const m = s.match(/^(\d{1,2}):(\d{1,2})/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function sanitizeAndValidateMapping(rawMapping, formFields = []) {
  const result = {};
  const src = rawMapping && typeof rawMapping === "object" ? rawMapping : {};

  for (const field of formFields) {
    const id = field.id;
    const rawVal = Object.prototype.hasOwnProperty.call(src, id) ? src[id] : null;

    if (rawVal === null || rawVal === undefined || rawVal === "") {
      result[id] = null;
      continue;
    }

    switch (field.type) {
      case "radio":
      case "dropdown": {
        result[id] = matchOptionExactOrNormalized(rawVal, field.options || []);
        break;
      }
      case "checkbox": {
        const candidates = Array.isArray(rawVal)
          ? rawVal
          : String(rawVal)
              .split(/[,;\n]+/)
              .map((x) => x.trim())
              .filter(Boolean);
        const matchedSet = new Set();
        for (const item of candidates) {
          const m = matchOptionExactOrNormalized(item, field.options || []);
          if (m !== null) matchedSet.add(m);
        }
        result[id] = matchedSet.size > 0 ? Array.from(matchedSet) : null;
        break;
      }
      case "date": {
        result[id] = normalizeDateString(rawVal);
        break;
      }
      case "time": {
        result[id] = normalizeTimeString(rawVal);
        break;
      }
      case "text":
      case "textarea":
      default: {
        const strVal = String(rawVal).trim();
        result[id] = strVal.length > 0 ? strVal : null;
        break;
      }
    }
  }

  return result;
}

/**
 * Bộ ánh xạ ngữ nghĩa Offline nâng cao (hỗ trợ cả Thông tin cá nhân + Nhân khẩu học Phiếu khảo sát)
 */
export function offlineSemanticMap(userProfile = {}, formFields = []) {
  const rawResult = {};
  let extraObj = {};
  if (userProfile.customJson) {
    try {
      const parsed = JSON.parse(userProfile.customJson);
      if (parsed && typeof parsed === "object") extraObj = parsed;
    } catch {
      // ignore
    }
  }

  const dobNormalized = normalizeDateString(userProfile.dob);
  const dobParts = dobNormalized ? dobNormalized.split("-") : null;
  const userAge = computeUserAge(userProfile);
  const incomeMillions = parseIncomeInMillions(userProfile.monthlyIncome);

  const fullName = String(userProfile.fullName || "").trim();
  const nameTokens = fullName ? fullName.split(/\s+/) : [];
  const givenName = nameTokens.length > 0 ? nameTokens[nameTokens.length - 1] : "";
  const familyAndMiddleName = nameTokens.length > 1 ? nameTokens.slice(0, -1).join(" ") : "";

  // Suy luận nghề nghiệp nếu người dùng chỉ điền MSSV/Trường mà để trống ô Nghề nghiệp
  const effectiveOccupation =
    userProfile.occupation ||
    (userProfile.studentOrEmployeeId || userProfile.className ? "Học sinh/sinh viên" : "");

  for (const field of formFields) {
    const labelRaw = `${field.label || ""} ${field.description || ""}`.trim();
    const q = normalizeVi(field.label || "");
    const qFull = normalizeVi(labelRaw);
    let candidate = null;

    // 0. Khớp trực tiếp từ customJson
    for (const [ek, ev] of Object.entries(extraObj)) {
      const normEk = normalizeVi(ek);
      if (normEk && (q === normEk || q.includes(normEk)) && ev !== null && ev !== undefined && String(ev).trim() !== "") {
        candidate = ev;
        break;
      }
    }

    if (candidate === null) {
      // 1. Email
      if (/\b(email|e mail|gmail|thu dien tu|mail)\b/.test(q)) {
        candidate = userProfile.email || null;
      }
      // 2. MSSV / Mã nhân viên
      else if (
        /\b(mssv|msv|ma sinh vien|ma so sinh vien|student id|student code|ma hoc vien|ma nhan vien|employee id|msnv|ma du thi)\b/.test(q)
      ) {
        candidate = userProfile.studentOrEmployeeId || null;
      }
      // 3. CCCD / CMND
      else if (/\b(ngay cap)\b/.test(q) && /\b(cccd|cmnd|can cuoc|chung minh)\b/.test(qFull)) {
        candidate = field.type === "date"
          ? normalizeDateString(userProfile.nationalIdIssueDate)
          : userProfile.nationalIdIssueDate || null;
      } else if (/\b(noi cap)\b/.test(q) && /\b(cccd|cmnd|can cuoc|chung minh)\b/.test(qFull)) {
        candidate = userProfile.nationalIdIssuePlace || null;
      } else if (
        /\b(cccd|cmnd|can cuoc|chung minh nhan dan|chung minh thu|citizen id|national id|so dinh danh ca nhan|id card)\b/.test(q)
      ) {
        candidate = userProfile.nationalId || null;
      }
      // 4. Số điện thoại
      else if (/\b(sdt|so dien thoai|dien thoai|phone|mobile|tel|zalo|so lien he|so lien lac)\b/.test(q)) {
        candidate = userProfile.phone || null;
      }
      // 5. Độ tuổi / Khoảng tuổi (Rất phổ biến trong Phiếu khảo sát: "Độ tuổi của Anh/Chị")
      else if (/\b(do tuoi|nhom tuoi|tuoi cua ban|tuoi cua anh|tuoi cua chi|age|age group)\b/.test(q) || q === "tuoi") {
        if ((field.type === "radio" || field.type === "dropdown") && Array.isArray(field.options) && userAge !== null) {
          candidate = matchNumericRangeInOptions(userAge, field.options, false);
        } else if (userAge !== null) {
          candidate = String(userAge);
        }
      }
      // 6. Năm sinh / Ngày sinh
      else if (/\b(nam sinh|birth year|year of birth)\b/.test(q) && !/\b(ngay|thang)\b/.test(q)) {
        candidate = dobParts ? dobParts[0] : null;
      } else if (/\b(ngay sinh|ngay thang nam sinh|dob|date of birth|sinh nhat|birth date|birthday)\b/.test(q)) {
        if (field.type === "date") {
          candidate = dobNormalized;
        } else if (dobParts) {
          candidate = /\b(yyyy mm dd)\b/.test(qFull)
            ? dobNormalized
            : `${dobParts[2]}/${dobParts[1]}/${dobParts[0]}`;
        }
      }
      // 7. Giới tính ("Giới tính của Anh/Chị")
      else if (/\b(gioi tinh|gender|sex|phai)\b/.test(q)) {
        candidate = userProfile.gender || null;
      }
      // 8. Nghề nghiệp hiện tại ("Nghề nghiệp hiện tại", "Công việc hiện tại", "Bạn đang là")
      else if (/\b(nghe nghiep|cong viec hien tai|occupation|employment status|ban hien dang la|anh chi hien la|doi tuong)\b/.test(q)) {
        candidate = effectiveOccupation || null;
      }
      // 9. Mức thu nhập / Chi tiêu hàng tháng ("Mức thu nhập / chi tiêu trung bình hàng tháng")
      else if (/\b(thu nhap|chi tieu|luong|muc luong|income|allowance|ngan sach)\b/.test(q)) {
        if ((field.type === "radio" || field.type === "dropdown") && Array.isArray(field.options) && incomeMillions !== null) {
          candidate = matchNumericRangeInOptions(incomeMillions, field.options, true);
        } else {
          candidate = userProfile.monthlyIncome || null;
        }
      }
      // 10. Họ và tên
      else if (
        /\b(ho va ten dem|ho va chu lot|ho dem|last name|surname|family name)\b/.test(q) &&
        !/\b(ho va ten day du)\b/.test(q)
      ) {
        candidate = familyAndMiddleName || null;
      } else if (
        (q === "ten" || q === "ten goi" || q === "first name" || q === "given name") &&
        !/\b(truong|cong ty|du an|mon hoc|khoa hoc|san pham|thuong hieu)\b/.test(qFull)
      ) {
        candidate = givenName || fullName || null;
      } else if (
        /\b(ho va ten|ho ten|full name|your name|ten cua ban|ten sinh vien|ten hoc vien|ten ung vien|nguoi dang ky|nguoi khai|ten anh chi)\b/.test(q) ||
        q === "name"
      ) {
        candidate = fullName || null;
      }
      // 11. Học vấn / Năm học / Trường / Khoa / Ngành / Lớp / GPA
      else if (/\b(sinh vien nam|nam hoc thu|nam thu may)\b/.test(q)) {
        const yrMatch = String(userProfile.courseYear || "").match(/\d+/);
        if (yrMatch && Array.isArray(field.options) && field.options.length > 0) {
          candidate = matchNumericRangeInOptions(Number(yrMatch[0]), field.options, false) || userProfile.courseYear;
        } else {
          candidate = userProfile.courseYear || null;
        }
      } else if (/\b(gpa|diem trung binh|diem tich luy|cpa)\b/.test(q)) {
        candidate = userProfile.gpa || null;
      } else if (/\b(trinh do hoc van|bac dao tao|trinh do chuyen mon|highest level of education|education level|bang cap)\b/.test(q)) {
        candidate = userProfile.educationLevel || null;
      } else if (/\b(nien khoa|khoa tuyen sinh|cohort|intake)\b/.test(q)) {
        candidate = userProfile.courseYear || null;
      } else if (/\b(lop sinh hoat|lop hanh chinh|ma lop|ten lop)\b/.test(q) || q === "lop" || q === "class") {
        candidate = userProfile.className || null;
      } else if (/\b(chuyen nganh|nganh hoc|nganh dao tao|major|field of study|vi tri ung tuyen|chuc vu|role|position)\b/.test(q)) {
        candidate = userProfile.majorOrRole || null;
      } else if (/\b(khoa|vien|phong ban|bo phan|faculty|department)\b/.test(q) && !/\b(khoa hoc|tai khoan|suc khoe)\b/.test(q)) {
        candidate = userProfile.department || null;
      } else if (/\b(truong|dai hoc|hoc vien|cao dang|university|college|school|cong ty|don vi cong tac|co quan|organization)\b/.test(q)) {
        candidate = userProfile.organization || null;
      }
      // 12. Địa chỉ / Khu vực sinh sống
      else if (/\b(que quan|nguyen quan|noi sinh|place of birth|hometown)\b/.test(q)) {
        candidate = userProfile.hometown || null;
      } else if (/\b(thuong tru|ho khau|permanent address)\b/.test(q)) {
        candidate = userProfile.permanentAddress || userProfile.currentAddress || null;
      } else if (/\b(khu vuc sinh song|noi sinh song|tinh thanh pho|tam tru|hien tai|noi o hien tai|current address|dia chi|address)\b/.test(q)) {
        candidate = userProfile.currentAddress || userProfile.permanentAddress || userProfile.hometown || null;
      }
      // 13. Kỹ năng / Ngoại ngữ / Link mạng xã hội
      else if (/\b(ky nang|skill|cong nghe|ngon ngu lap trinh|programming language|technology|technologies|framework)\b/.test(q)) {
        if (field.type === "checkbox" && userProfile.skills) {
          candidate = userProfile.skills.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
        } else {
          candidate = userProfile.skills || null;
        }
      } else if (/\b(ngoai ngu|ngon ngu giao tiep|languages)\b/.test(q)) {
        if (field.type === "checkbox" && userProfile.languages) {
          candidate = userProfile.languages.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
        } else {
          candidate = userProfile.languages || null;
        }
      } else if (/\b(linkedin|github|portfolio|link cv)\b/.test(q)) {
        candidate = userProfile.socialLinks || null;
      }
    }

    rawResult[field.id] = candidate;
  }

  return sanitizeAndValidateMapping(rawResult, formFields);
}

async function callGeminiApi(apiKey, model, userPrompt) {
  const modelId = (model || "gemini-2.5-flash").trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json"
      }
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Gemini API lỗi (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const contentText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  return parseJsonFromAiText(contentText);
}

async function callOpenAiCompatibleApi(baseUrl, apiKey, model, userPrompt) {
  const cleanBase = (baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
  const url = `${cleanBase}/chat/completions`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey.trim()}`
    },
    body: JSON.stringify({
      model: (model || "gpt-4o-mini").trim(),
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userPrompt }
      ]
    })
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`AI API lỗi (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const contentText = data?.choices?.[0]?.message?.content;
  return parseJsonFromAiText(contentText);
}

export async function mapFormFieldsWithEngine(settings = {}, userProfile = {}, formFields = [], formContext = {}) {
  if (!Array.isArray(formFields) || formFields.length === 0) {
    return {
      mappedValues: {},
      modeUsed: "none",
      warning: "Không tìm thấy trường câu hỏi nào trên trang."
    };
  }

  const provider = settings.provider || "gemini";
  const userPrompt = buildUserPrompt(userProfile, formFields, formContext);

  if (provider === "offline") {
    return {
      mappedValues: offlineSemanticMap(userProfile, formFields),
      modeUsed: "offline"
    };
  }

  let activeApiKey = "";
  if (provider === "gemini") activeApiKey = (settings.geminiApiKey || "").trim();
  else if (provider === "openai") activeApiKey = (settings.openaiApiKey || "").trim();
  else if (provider === "groq") activeApiKey = (settings.groqApiKey || "").trim();

  if (!activeApiKey) {
    if (settings.useOfflineFallback !== false) {
      return {
        mappedValues: offlineSemanticMap(userProfile, formFields),
        modeUsed: "offline_no_key",
        warning: "Chưa nhập API Key — đang dùng Bộ nhận diện ngữ nghĩa Offline."
      };
    }
    throw new Error("Bạn chưa cấu hình API Key trong phần Cài đặt AI.");
  }

  try {
    let rawAiJson = null;
    if (provider === "gemini") {
      rawAiJson = await callGeminiApi(activeApiKey, settings.geminiModel || "gemini-2.5-flash", userPrompt);
    } else if (provider === "openai") {
      rawAiJson = await callOpenAiCompatibleApi(
        settings.openaiBaseUrl || "https://api.openai.com/v1",
        activeApiKey,
        settings.openaiModel || "gpt-4o-mini",
        userPrompt
      );
    } else if (provider === "groq") {
      rawAiJson = await callOpenAiCompatibleApi(
        "https://api.groq.com/openai/v1",
        activeApiKey,
        settings.groqModel || "llama-3.3-70b-versatile",
        userPrompt
      );
    }

    const validated = sanitizeAndValidateMapping(rawAiJson, formFields);
    return {
      mappedValues: validated,
      modeUsed: `ai_${provider}`
    };
  } catch (err) {
    if (settings.useOfflineFallback !== false) {
      return {
        mappedValues: offlineSemanticMap(userProfile, formFields),
        modeUsed: "offline_fallback",
        warning: `${err.message} — Đã chuyển sang Bộ nhận diện Offline dự phòng.`
      };
    }
    throw err;
  }
}
