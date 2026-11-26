# UNIVERSAL AI FORM AGENT

## 1. Ý tưởng

Xây dựng một Browser Extension có khả năng **tự động hiểu và hoàn thành nhiều loại Form khác nhau bằng AI**, không phụ thuộc vào một form/template cố định.

Extension không được thiết kế theo kiểu:

```text
Form A → Template A
Form B → Template B
Form C → Template C
```

Thay vào đó:

```text
Bất kỳ Website
      ↓
Detect Form
      ↓
Extract Questions / Fields
      ↓
AI Understands Context
      ↓
Determine Question Type
      ↓
Find Relevant User Information
      ↓
Generate / Select Answer
      ↓
Fill Form
      ↓
User Review
```

Mục tiêu:

> Người dùng chỉ cần cung cấp thông tin cá nhân, kiến thức, sở thích và các dữ liệu cần thiết một lần. AI sẽ tự hiểu các form khác nhau và tự động điền/chọn câu trả lời phù hợp.

---

# 2. Không phụ thuộc cấu trúc Form

Extension phải hoạt động với nhiều loại website:

- Website tuyển dụng.
- Survey.
- Registration Form.
- Application Form.
- University Form.
- Course Form.
- Contact Form.
- Customer Form.
- Feedback Form.
- Questionnaire.
- Các website tự xây dựng Form.

Không được hard-code theo từng website cụ thể.

Logic phải dựa trên **semantic understanding**.

---

# 3. Form Understanding Engine

Content Script phải thu thập thông tin của form.

Không chỉ lấy:

```text
input.name
input.value
```

mà phải lấy context xung quanh field.

Ví dụ:

```html
<label>What is your highest level of education?</label>

<select>
    <option>High School</option>
    <option>Bachelor's Degree</option>
    <option>Master's Degree</option>
</select>
```

Extension gửi cho AI:

```json
{
  "fieldType": "select",
  "label": "What is your highest level of education?",
  "options": [
    "High School",
    "Bachelor's Degree",
    "Master's Degree"
  ]
}
```

AI trả về:

```json
{
  "meaning": "education_level",
  "answer": "Bachelor's Degree",
  "confidence": 0.96
}
```

Extension tự chọn:

```text
Bachelor's Degree
```

---

# 4. AI phải hiểu nhiều loại Field

AI phải phân loại được:

### Text

```text
<input>
<textarea>
```

### Select

```text
<select>
```

### Radio

```text
○ Male
○ Female
○ Other
```

### Checkbox

```text
☑ Java
☑ JavaScript
☐ Python
```

### Date

```text
Date of Birth
```

### Number

```text
Years of Experience
```

### File

```text
Upload Resume
```

### Rating

```text
How satisfied are you?
1 2 3 4 5
```

### Yes / No

```text
Do you have experience with JavaScript?

Yes
No
```

---

# 5. AI Context Understanding

AI không chỉ đọc label.

Phải phân tích:

- Label
- Placeholder
- Name
- ID
- ARIA label
- Options
- Nearby text
- Section title
- Previous questions
- Following questions
- Page title
- Website context

Ví dụ:

```text
Page title:
Software Engineer Application

Section:
Technical Skills

Question:
Which programming languages do you use?
```

AI phải hiểu đây là câu hỏi về:

```text
Programming Skills
```

thay vì chỉ nhìn chuỗi:

```text
Which programming languages do you use?
```

---

# 6. User Knowledge Base

Người dùng có một Knowledge Base thay vì chỉ có Profile.

Ví dụ:

```json
{
  "personal": {
    "fullName": "...",
    "email": "...",
    "phone": "..."
  },

  "education": {
    "university": "...",
    "major": "...",
    "degree": "..."
  },

  "skills": [
    "Java",
    "JavaScript",
    "React",
    "Node.js",
    "MongoDB"
  ],

  "experience": [],

  "languages": [
    "Vietnamese",
    "English"
  ],

  "preferences": {
    "workType": "Full-time",
    "workLocation": "Vietnam"
  },

  "customKnowledge": []
}
```

---

# 7. AI Reasoning Pipeline

Mỗi field phải đi qua pipeline:

```text
FIELD
 ↓
Extract Context
 ↓
Classify Question
 ↓
Understand Meaning
 ↓
Search User Knowledge
 ↓
Determine Possible Answer
 ↓
Check Constraints
 ↓
Calculate Confidence
 ↓
Return Answer
```

---

# 8. Answer Types

AI có thể trả về các loại:

```text
TEXT
NUMBER
DATE
SELECT
RADIO
CHECKBOX
FILE
BOOLEAN
SKIP
```

Ví dụ:

```json
{
  "type": "radio",
  "question": "Are you currently a student?",
  "answer": "Yes",
  "confidence": 0.98
}
```

---

# 9. Multiple Choice

Đây là chức năng quan trọng.

Ví dụ Form:

```text
What is your programming experience?

○ Beginner
○ Intermediate
○ Advanced
```

AI dựa trên Knowledge Base:

```text
Skills:
Java
JavaScript
React
Node.js

Experience:
2 years
```

Sau đó:

```json
{
  "answer": "Intermediate",
  "confidence": 0.87
}
```

Extension chọn:

```text
● Intermediate
```

---

# 10. Checkbox

Ví dụ:

```text
Which technologies do you know?

☐ Java
☐ Python
☐ JavaScript
☐ React
☐ C++
```

AI:

```json
{
  "answers": [
    "Java",
    "JavaScript",
    "React"
  ]
}
```

Extension tự tick:

```text
☑ Java
☐ Python
☑ JavaScript
☑ React
☐ C++
```

---

# 11. Open-ended Questions

Ví dụ:

```text
Why are you interested in this position?
```

AI sử dụng:

```text
User Profile
+
Skills
+
Education
+
Experience
+
Question Context
```

Sau đó tạo:

```text
Suggested Answer
```

Extension điền vào textarea.

---

# 12. Contextual Question

AI phải hiểu câu hỏi dựa trên các câu hỏi trước.

Ví dụ:

```text
Q1:
Are you currently employed?

Yes

Q2:
How many years have you worked in your current role?
```

Nếu Q1 = No thì Q2 có thể:

```text
0
```

hoặc:

```text
Not applicable
```

AI phải hiểu relationship giữa các field.

---

# 13. Conditional Forms

Extension phải phát hiện khi form thay đổi sau khi người dùng chọn một option.

Ví dụ:

```text
Do you have work experience?

● Yes
○ No
```

Nếu chọn Yes:

```text
Company
Position
Years of experience
```

xuất hiện.

Extension phải:

```text
Detect new fields
        ↓
Analyze new fields
        ↓
Generate answers
        ↓
Fill
```

Không chỉ quét form một lần.

---

# 14. Dynamic Forms

Phải hỗ trợ:

- React
- Vue
- Angular
- Next.js
- Vanilla JS

Nếu website dynamically tạo input, Extension phải sử dụng:

```javascript
MutationObserver
```

để phát hiện field mới.

---

# 15. Confidence System

AI phải trả về confidence.

Ví dụ:

```text
Confidence >= 0.90
→ Auto Fill

0.70 - 0.89
→ Fill + Highlight

< 0.70
→ Ask User
```

Ví dụ:

```text
┌──────────────────────────────┐
│ Question                     │
│ What is your employment type?│
│                              │
│ AI Answer: Full-time         │
│ Confidence: 94%              │
│                              │
│ [Accept] [Edit]              │
└──────────────────────────────┘
```

---

# 16. Human-in-the-loop

Không được thiết kế theo hướng AI có toàn quyền.

Các field quan trọng phải yêu cầu user xác nhận.

Ví dụ:

- Password
- Payment
- Bank information
- Legal declaration
- Medical information
- Government ID

Mặc định:

```text
DO NOT AUTOFILL
```

---

# 17. User Modes

Cho phép 3 chế độ.

## Safe Mode

```text
Analyze
↓
Suggest
↓
User confirms
↓
Fill
```

## Smart Mode

```text
High confidence
→ Auto fill

Low confidence
→ Ask user
```

## Auto Mode

AI tự động điền các field có confidence cao.

Nhưng:

```text
Không tự động Submit
```

trừ khi người dùng chủ động bật một cơ chế riêng cho website/workflow đó.

---

# 18. AI Output Format

AI phải trả JSON chuẩn.

Ví dụ:

```json
{
  "fields": [
    {
      "fieldId": "field_01",
      "type": "text",
      "meaning": "full_name",
      "answer": "Nguyen Hoang Tu",
      "confidence": 0.99,
      "action": "fill"
    },
    {
      "fieldId": "field_02",
      "type": "radio",
      "meaning": "employment_status",
      "answer": "Student",
      "confidence": 0.95,
      "action": "select"
    },
    {
      "fieldId": "field_03",
      "type": "textarea",
      "meaning": "motivation",
      "answer": "...",
      "confidence": 0.81,
      "action": "review"
    }
  ]
}
```

Không cho AI trả response tự do khi extension cần thực thi action.

---

# 19. Extension Architecture

```text
                 WEBSITE
                    │
                    ▼
             Content Script
                    │
                    ▼
             DOM Extraction
                    │
                    ▼
             Form Analyzer
                    │
                    ▼
              AI Engine
                    │
          ┌─────────┴─────────┐
          ▼                   ▼
    User Knowledge       Question Context
          │                   │
          └─────────┬─────────┘
                    ▼
              Answer Engine
                    │
                    ▼
             Confidence Check
                    │
          ┌─────────┴─────────┐
          ▼                   ▼
       Auto Fill           Ask User
          │
          ▼
      User Review
          │
          ▼
        Submit
```

---

# 20. Công nghệ

## Extension

```text
Chrome Extension
Manifest V3
React
JavaScript
Vite
```

## Backend

```text
Node.js
Express.js
```

## Database

```text
MongoDB
```

## AI

Thiết kế AI Provider abstraction:

```text
AIProvider
├── GeminiProvider
├── OpenAIProvider
└── OtherProvider
```

Không khóa architecture vào một AI provider.

---

# 21. API

```text
POST /api/ai/analyze-form
```

Input:

```json
{
  "pageContext": {},
  "fields": [],
  "userKnowledge": {}
}
```

Output:

```json
{
  "fields": []
}
```

---

```text
POST /api/ai/generate-answer
```

Input:

```json
{
  "question": "...",
  "context": {},
  "userKnowledge": {}
}
```

Output:

```json
{
  "answer": "...",
  "confidence": 0.88
}
```

---

# 22. Important Security Rule

Không đặt AI API key trong Extension.

Sai:

```text
Chrome Extension
     ↓
Gemini API
```

Đúng:

```text
Chrome Extension
       ↓
Backend
       ↓
AI Provider
```

API key chỉ tồn tại ở Backend.

---

# 23. MVP

Version đầu tiên chỉ cần:

1. Chrome Extension
2. Detect Form
3. Extract field
4. User Knowledge Base
5. AI Analyze
6. AI Select Answer
7. Autofill
8. Confidence
9. Preview
10. User Confirmation

Không cần:

- Payment
- Subscription
- Multi-browser
- Complex analytics

---

# 24. Ví dụ hoàn chỉnh

Website bất kỳ:

```text
-------------------------------

Tell us about your education

○ High School
● Bachelor's Degree
○ Master's Degree

What programming languages do you know?

☐ Python
☑ Java
☑ JavaScript
☑ React
☐ C++

Why are you interested in this course?

[                         ]

-------------------------------
```

AI nhận:

```text
Page Context
+
Questions
+
Options
+
User Knowledge
```

AI trả:

```text
Education
→ Bachelor's Degree

Programming
→ Java
→ JavaScript
→ React

Motivation
→ Generated personalized answer
```

Extension thực hiện:

```text
Select Bachelor's Degree
        ↓
Tick Java
Tick JavaScript
Tick React
        ↓
Generate answer
        ↓
Fill textarea
        ↓
Show "3/3 fields completed"
```

Người dùng chỉ cần kiểm tra rồi Submit.

---

# 25. Nguyên tắc quan trọng

Không xây dựng:

> "Extension autofill một số form cố định."

Mà xây dựng:

> **"AI có khả năng hiểu và hoàn thành form bất kỳ dựa trên ngữ cảnh và Knowledge Base của người dùng."**

Architecture phải được thiết kế để:

```text
Unknown Form
      ↓
Understand
      ↓
Reason
      ↓
Answer
      ↓
Interact with DOM
```

để sau này có thể mở rộng thành:

> **AI Browser Agent chuyên xử lý các công việc nhập liệu trên website.**

---

# 26. Roadmap triển khai đề xuất

## Phase 1 — Basic Extension

- Tạo Chrome Extension Manifest V3.
- Detect input/select/textarea/radio/checkbox.
- Extract label và context.
- Hiển thị danh sách field trong popup.
- Autofill dữ liệu đơn giản.
- Lưu User Knowledge bằng Chrome Storage hoặc LocalStorage.

## Phase 2 — AI Understanding

- Gửi thông tin form đến Backend.
- AI phân loại field.
- AI xác định ý nghĩa câu hỏi.
- AI mapping với User Knowledge.
- AI trả JSON có cấu trúc.
- Thêm confidence score.

## Phase 3 — Intelligent Autofill

- Tự động chọn radio.
- Tự động chọn select.
- Tự động tick checkbox.
- Tự động điền text/textarea.
- Xử lý React controlled inputs.
- Hỗ trợ dynamic/conditional forms.
- MutationObserver để phát hiện field mới.

## Phase 4 — AI Answer Generation

- Generate câu trả lời cho câu hỏi mở.
- Hiểu context giữa nhiều câu hỏi.
- Xử lý câu hỏi phụ thuộc.
- Cho phép user chỉnh sửa AI answer trước khi điền.

## Phase 5 — Production

- User authentication.
- MongoDB.
- Cloud sync.
- Multiple profiles.
- History.
- File management.
- Chrome Web Store.
- Edge/Firefox support.
- Usage limits và subscription nếu cần.

---

# 27. Tiêu chí hoàn thành MVP

MVP được xem là hoàn thành khi:

1. User tạo được Knowledge Base.
2. Extension đọc được form bất kỳ.
3. Extension xác định được field.
4. AI hiểu được field.
5. AI tìm được thông tin liên quan trong Knowledge Base.
6. AI chọn được option phù hợp.
7. AI tạo được câu trả lời cho câu hỏi mở.
8. Extension tự động điền/chọn.
9. Extension hiển thị confidence.
10. User có thể review và chỉnh sửa.
11. React controlled input vẫn hoạt động.
12. Dynamic fields được phát hiện.
13. Password/payment/sensitive fields không được autofill mặc định.
14. Extension không tự động submit form.

---

# 28. Mục tiêu cuối cùng

Xây dựng một sản phẩm:

> **AI Personal Form Assistant / Universal AI Form Agent**

Người dùng chỉ cần lưu thông tin một lần.

Sau đó:

```text
Open bất kỳ Form
       ↓
AI đọc Form
       ↓
AI hiểu câu hỏi
       ↓
AI tìm thông tin người dùng
       ↓
AI tự chọn đáp án
       ↓
AI tự tạo câu trả lời nếu cần
       ↓
Autofill
       ↓
User Review
       ↓
Submit
```

Mục tiêu là giảm đáng kể thời gian người dùng phải nhập đi nhập lại thông tin trên các website khác nhau.
