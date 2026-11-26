/**
 * Google Form AI Auto-Filler - Realistic Vietnamese Persona Generator
 * Mỗi lần điền tạo ra một bộ thông tin cá nhân hoàn toàn mới, hợp lý về ngữ nghĩa
 * (Họ tên khớp giới tính, Email khớp tên, CCCD khớp năm sinh & giới tính, Tuổi khớp Nghề nghiệp & Thu nhập)
 * và lưu lịch sử chống trùng lặp.
 */

import { normalizeVi } from "./mapper_core.js";

const LAST_NAMES = [
  "Nguyễn", "Nguyễn", "Nguyễn", "Trần", "Trần", "Lê", "Lê", "Phạm", "Hoàng", "Huỳnh",
  "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý",
  "Đinh", "Trương", "Đoàn", "Mai", "Trịnh", "Lương", "Đào", "Tạ", "Châu", "Tô"
];

const MALE_MIDDLE_NAMES = [
  "Văn", "Hoàng", "Minh", "Đức", "Quốc", "Gia", "Tuấn", "Anh", "Hữu", "Thanh",
  "Nhật", "Đình", "Xuân", "Trọng", "Khắc", "Đăng", " Tiến", "Công", "Quang", "Thế"
];

const MALE_GIVEN_NAMES = [
  "Minh", "Hùng", "Tuấn", "Dũng", "Nam", "Khánh", "Hải", "Long", "Phong", "Kiên",
  "Đạt", "Phúc", "Khang", "Bách", "Quân", "Thịnh", "Hiếu", "Thành", "Tùng", "Việt",
  "Hoàng", "Sơn", "Lâm", "Khoa", "Huy", "Vinh", "Tài", "ận" /* sửa -> Thuận */, "Toàn", "Kiệt",
  "An", "Bình", "Cường", "Duy", "Hào", "Khôi", "Lộc", "Nghĩa", "Nhân", "Phát", "Tâm", "Thắng", "Trung"
].map((s) => (s === "ận" ? "Thuận" : s.trim()));

const FEMALE_MIDDLE_NAMES = [
  "Thị", "Ngọc", "Phương", "Thu", "Thanh", "Minh", "Bảo", "Thảo", "Khánh", "Mai",
  "Quỳnh", "Hồng", "Nhã", "Mỹ", "Lan", "Thùy", "Kim", "Hoài", "Tuyết", "Ánh"
];

const FEMALE_GIVEN_NAMES = [
  "Linh", "Trang", "Hương", "Thảo", "Hà", "My", "Ngọc", "Anh", "Vy", "Châu",
  "Nhi", "Ngân", "Yến", "Quỳnh", "Thư", "Trâm", "Chi", "Giang", "Huyền", "Nhung",
  "Phương", "Mai", "Lan", "Diệp", "Uyên", "Tú", "Hân", "Trúc", "Tiên", "Thủy",
  "An", "Bích", "Dung", "Hiền", "Hoa", "Khanh", "Liên", "Ly", "Nga", "Oanh", " Tâm", "Vân"
].map((s) => s.trim());

const MOBILE_PREFIXES = [
  "090", "091", "093", "094", "096", "097", "098",
  "032", "033", "034", "035", "036", "037", "038", "039",
  "070", "077", "078", "079", "081", "082", "083", "084", "085", "086", "088"
];

const CITIES_DATA = [
  {
    city: "TP. Hồ Chí Minh",
    provinceCode: "079",
    districts: ["Quận 1", "Quận 3", "Quận 7", "Quận 10", "Quận Bình Thạnh", "Quận Tân Bình", "Quận Gò Vấp", "TP. Thủ Đức"],
    streets: ["Nguyễn Thị Minh Khai", "Lê Văn Sỹ", "Điện Biên Phủ", "Cách Mạng Tháng 8", "Võ Văn Ngân", "Phan Văn Trị", "Nguyễn Văn Cừ", "Hoàng Diệu"],
    universities: [
      "Trường Đại học Kinh tế TP.HCM (UEH)",
      "Trường Đại học Bách Khoa - ĐHQG TP.HCM",
      "Trường Đại học Kinh tế - Luật",
      "Trường Đại học Ngoại thương Cơ sở II",
      "Trường Đại học Công nghiệp TP.HCM",
      "Trường Đại học Văn Lang",
      "Trường Đại học Tôn Đức Thắng",
      "Trường Đại học FPT TP.HCM"
    ]
  },
  {
    city: "Hà Nội",
    provinceCode: "001",
    districts: ["Quận Cầu Giấy", "Quận Đống Đa", "Quận Hai Bà Trưng", "Quận Thanh Xuân", "Quận Ba Đình", "Quận Nam Từ Liêm", "Quận Hoàng Mai"],
    streets: ["Xuân Thủy", "Chùa Láng", "Giải Phóng", "Nguyễn Trãi", "Tây Sơn", "Cầu Giấy", "Trần Duy Hưng", "Láng Hạ"],
    universities: [
      "Trường Đại học Kinh tế Quốc dân (NEU)",
      "Đại học Bách Khoa Hà Nội (HUST)",
      "Trường Đại học Thương mại",
      "Trường Đại học Ngoại thương",
      "Học viện Ngân hàng",
      "Trường Đại học Quốc gia Hà Nội"
    ]
  },
  {
    city: "TP. Đà Nẵng",
    provinceCode: "048",
    districts: ["Quận Hải Châu", "Quận Thanh Khê", "Quận Sơn Trà", "Quận Ngũ Hành Sơn", "Quận Liên Chiểu"],
    streets: ["Nguyễn Văn Linh", "Lê Duẩn", "Điện Biên Phủ", "Ngô Quyền", "Phan Châu Trinh"],
    universities: [
      "Trường Đại học Kinh tế - ĐH Đà Nẵng",
      "Trường Đại học Bách Khoa - ĐH Đà Nẵng",
      "Trường Đại học Duy Tân"
    ]
  },
  {
    city: "TP. Cần Thơ",
    provinceCode: "092",
    districts: ["Quận Ninh Kiều", "Quận Cái Răng", "Quận Bình Thủy"],
    streets: ["Đường 30/4", "Mậu Thân", "Nguyễn Văn Cừ", "Trần Hưng Đạo"],
    universities: ["Trường Đại học Cần Thơ", "Trường Đại học Nam Cần Thơ"]
  }
];

const DEPARTMENTS_AND_MAJORS = [
  { dept: "Khoa Quản trị Kinh doanh", major: "Quản trị kinh doanh" },
  { dept: "Khoa Thương mại Điện tử", major: "Thương mại điện tử" },
  { dept: "Khoa Marketing", major: "Marketing số" },
  { dept: "Khoa Công nghệ Thông tin", major: "Công nghệ thông tin" },
  { dept: "Khoa Tài chính - Ngân hàng", major: "Tài chính doanh nghiệp" },
  { dept: "Khoa Kế toán - Kiểm toán", major: "Kế toán" },
  { dept: "Khoa Ngôn ngữ Anh", major: "Ngôn ngữ Anh" },
  { dept: "Khoa Kinh tế Quốc tế", major: "Logistics và Quản lý chuỗi cung ứng" }
];

const COMPANIES = [
  "Công ty Cổ phần FPT",
  "Công ty TNHH Shopee Việt Nam",
  "Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)",
  "Công ty Cổ phần VNG",
  "Tập đoàn Công nghiệp - Viễn thông Quân đội (Viettel)",
  "Công ty TNHH Nước Giải Khát Suntory PepsiCo",
  "Công ty Cổ phần Thế Giới Di Động",
  "Công ty TNHH Deloitte Việt Nam"
];

const SKILLS_POOL = [
  "Microsoft Office",
  "Excel nâng cao",
  "Giao tiếp",
  "Làm việc nhóm",
  "Tiếng Anh giao tiếp",
  "Phân tích dữ liệu",
  "Canva / Thiết kế",
  "Python",
  "JavaScript",
  "SQL",
  "Digital Marketing"
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateAsciiSlug(str) {
  return normalizeVi(str).replace(/\s+/g, "");
}

/**
 * Sinh một hồ sơ người dùng Việt Nam mới hoàn toàn và không trùng với usedHistory
 * @param {string[]} usedNames Danh sách các họ tên đã dùng trước đó
 */
export function generateUniqueVietnamesePersona(usedNames = []) {
  const usedSet = new Set(usedNames.map((n) => n.toLowerCase().trim()));
  const currentYear = new Date().getFullYear();

  const gender = Math.random() < 0.52 ? "Nữ" : "Nam";

  // Sinh Họ và Tên đảm bảo không trùng lịch sử
  let fullName = "";
  let lastName = "";
  let middleName = "";
  let givenName = "";

  for (let attempt = 0; attempt < 60; attempt++) {
    lastName = pickRandom(LAST_NAMES).trim();
    middleName =
      gender === "Nam"
        ? pickRandom(MALE_MIDDLE_NAMES).trim()
        : pickRandom(FEMALE_MIDDLE_NAMES).trim();
    givenName =
      gender === "Nam"
        ? pickRandom(MALE_GIVEN_NAMES).trim()
        : pickRandom(FEMALE_GIVEN_NAMES).trim();

    if (middleName === givenName) continue;

    // 25% xác suất có tên 4 chữ (VD: Nguyễn Hoàng Minh Khôi / Trần Ngọc Bảo Châu)
    if (Math.random() < 0.25) {
      const secondMid =
        gender === "Nam"
          ? pickRandom(["Minh", "Gia", "Bảo", "Nhật", "Tuấn"])
          : pickRandom(["Ngọc", "Bảo", "Phương", "Thảo", "Minh"]);
      if (secondMid !== middleName && secondMid !== givenName) {
        fullName = `${lastName} ${middleName} ${secondMid} ${givenName}`;
      } else {
        fullName = `${lastName} ${middleName} ${givenName}`;
      }
    } else {
      fullName = `${lastName} ${middleName} ${givenName}`;
    }

    if (!usedSet.has(fullName.toLowerCase())) break;
  }

  // Phân bổ nhóm nhân khẩu học hợp lý cho cả Khảo sát & Đăng ký
  const personaRoll = Math.random();
  let age = 21;
  let occupation = "Học sinh/sinh viên";
  let educationLevel = "Đại học";
  let monthlyIncome = "3.500.000";
  let organization = "";
  let department = "";
  let majorOrRole = "";
  let className = "";
  let courseYear = "";
  let studentOrEmployeeId = "";
  let gpa = "";

  const cityInfo = pickRandom(CITIES_DATA);
  const acadInfo = pickRandom(DEPARTMENTS_AND_MAJORS);

  if (personaRoll < 0.54) {
    // Sinh viên (18 - 23 tuổi)
    age = randInt(18, 23);
    occupation = "Học sinh/sinh viên";
    educationLevel = Math.random() < 0.88 ? "Đại học" : "Cao đẳng";
    const incMil = randInt(2, 5);
    monthlyIncome = `${incMil}.000.000`;
    organization = pickRandom(cityInfo.universities);
    department = acadInfo.dept;
    majorOrRole = acadInfo.major;
    const yearNum = Math.min(4, Math.max(1, age - 18 + 1));
    const entryYearShort = String(currentYear - yearNum + 1).slice(-2);
    className = `K${entryYearShort}${generateAsciiSlug(acadInfo.major).slice(0, 4).toUpperCase()}`;
    courseYear = `Năm ${yearNum}`;
    studentOrEmployeeId = `${entryYearShort}${randInt(10, 15)}${randInt(1000, 9999)}`;
    gpa = (randInt(285, 388) / 100).toFixed(2);
  } else if (personaRoll < 0.84) {
    // Nhân viên văn phòng (24 - 34 tuổi)
    age = randInt(24, 34);
    occupation = "Nhân viên văn phòng";
    educationLevel = Math.random() < 0.82 ? "Đại học" : "Sau đại học";
    const incMil = randInt(8, 19);
    monthlyIncome = `${incMil}.000.000`;
    organization = pickRandom(COMPANIES);
    department = acadInfo.dept.replace("Khoa ", "Phòng ");
    majorOrRole = `Chuyên viên ${acadInfo.major}`;
    studentOrEmployeeId = `NV${randInt(10000, 99999)}`;
    gpa = (randInt(300, 375) / 100).toFixed(2);
  } else {
    // Kinh doanh tự do / Quản lý (26 - 42 tuổi)
    age = randInt(26, 42);
    occupation = "Kinh doanh tự do";
    educationLevel = Math.random() < 0.75 ? "Đại học" : "Cao đẳng";
    const incMil = randInt(12, 28);
    monthlyIncome = `${incMil}.000.000`;
    organization = "Kinh doanh cá thể / Thương mại dịch vụ";
    department = "Kinh doanh";
    majorOrRole = "Chủ hộ kinh doanh / Freelancer";
    studentOrEmployeeId = `KD${randInt(10000, 99999)}`;
  }

  const birthYear = currentYear - age;
  const birthMonth = String(randInt(1, 12)).padStart(2, "0");
  const birthDay = String(randInt(1, 28)).padStart(2, "0");
  const dob = `${birthYear}-${birthMonth}-${birthDay}`;

  // Tạo Email tự nhiên từ tên + ngày/năm sinh
  const givenSlug = generateAsciiSlug(givenName);
  const lastSlug = generateAsciiSlug(lastName);
  const midInitial = generateAsciiSlug(middleName).charAt(0) || "";
  const yy = String(birthYear).slice(-2);
  const emailPatterns = [
    `${givenSlug}${lastSlug}.${birthYear}@gmail.com`,
    `${lastSlug}${givenSlug}${birthDay}${birthMonth}@gmail.com`,
    `${givenSlug}.${lastSlug}${midInitial}${yy}@gmail.com`,
    `${givenSlug}${midInitial}${lastSlug}${randInt(10, 99)}@gmail.com`
  ];
  const email = pickRandom(emailPatterns);

  // Số điện thoại 10 số hợp lệ
  const phone = `${pickRandom(MOBILE_PREFIXES)}${randInt(1000000, 9999999)}`;

  // Số CCCD 12 số chuẩn quy tắc Việt Nam
  const centuryGenderDigit =
    birthYear >= 2000 ? (gender === "Nam" ? "2" : "3") : gender === "Nam" ? "0" : "1";
  const nationalId = `${cityInfo.provinceCode}${centuryGenderDigit}${yy}${randInt(100000, 999999)}`;
  const issueYear = Math.min(currentYear - 1, Math.max(birthYear + 14, 2021));
  const nationalIdIssueDate = `${issueYear}-${String(randInt(1, 12)).padStart(2, "0")}-${String(randInt(1, 28)).padStart(2, "0")}`;

  // Địa chỉ ngẫu nhiên thực tế
  const houseNo = randInt(12, 480);
  const street = pickRandom(cityInfo.streets);
  const district = pickRandom(cityInfo.districts);
  const currentAddress = `${houseNo} ${street}, ${district}, ${cityInfo.city}`;

  // Chọn 3-4 kỹ năng ngẫu nhiên
  const pickedSkills = [...SKILLS_POOL]
    .sort(() => 0.5 - Math.random())
    .slice(0, randInt(3, 4))
    .join(", ");

  return {
    profileName: `🎲 Ngẫu nhiên: ${fullName}`,
    fullName,
    gender,
    dob,
    age: String(age),
    occupation,
    monthlyIncome,
    email,
    phone,
    nationalId,
    nationalIdIssueDate,
    nationalIdIssuePlace: "Cục Cảnh sát QLHC về TTXH",
    hometown: cityInfo.city,
    permanentAddress: currentAddress,
    currentAddress,
    studentOrEmployeeId,
    educationLevel,
    gpa,
    organization,
    department,
    majorOrRole,
    className,
    courseYear,
    skills: pickedSkills,
    languages: "Tiếng Việt, Tiếng Anh",
    socialLinks: "",
    customNotes: `${occupation}, ${age} tuổi, sinh sống tại ${cityInfo.city}.`,
    customJson: "{}"
  };
}
