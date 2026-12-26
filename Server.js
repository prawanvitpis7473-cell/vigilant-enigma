
const express = require("express");
const session = require("express-session");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "change-this-password";
const SESSION_SECRET = process.env.SESSION_SECRET || "change-this-secret";

const DATA_FILE = path.join(__dirname, "data.json");
const RESULTS_FILE = path.join(__dirname, "results.json");

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: "20kb" }));

app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production"
  }
}));

function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function adminOnly(req, res, next) {
  if (!req.session.isAdmin) {
    return res.redirect("/admin/login");
  }
  next();
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

const defaultQuestions = [
  { q: "ประเทศไทยมีเมืองหลวงชื่ออะไร?", a: ["กรุงเทพมหานคร", "เชียงใหม่"], correct: 0 },
  { q: "หนึ่งสัปดาห์มีกี่วัน?", a: ["5 วัน", "7 วัน"], correct: 1 },
  { q: "สีแดงผสมสีเหลืองได้สีอะไร?", a: ["เขียว", "ส้ม"], correct: 1 },
  { q: "ดวงอาทิตย์ขึ้นทางทิศใด?", a: ["ตะวันออก", "ตะวันตก"], correct: 0 },
  { q: "1 ชั่วโมงมีกี่นาที?", a: ["30 นาที", "60 นาที"], correct: 1 },
  { q: "สัตว์ชนิดใดเป็นสัตว์เลี้ยงลูกด้วยนม?", a: ["ปลา", "แมว"], correct: 1 },
  { q: "น้ำมีสูตรเคมีว่าอะไร?", a: ["H2O", "CO2"], correct: 0 },
  { q: "โลกมีดาวบริวารชื่ออะไร?", a: ["ดวงจันทร์", "ดาวอังคาร"], correct: 0 },
  { q: "ประเทศไทยใช้ภาษาอะไรเป็นภาษาราชการ?", a: ["ภาษาไทย", "ภาษาอังกฤษ"], correct: 0 },
  { q: "1 ปีมีกี่เดือน?", a: ["10 เดือน", "12 เดือน"], correct: 1 }
];

function getData() {
  const data = readJSON(DATA_FILE, {
    title: "Sweet Quiz ♡",
    message: "ยินดีต้อนรับคุณแฟน",
    subtitle: "พร้อมเริ่มตอบคำถามกันหรือยัง?",
    button: "เริ่มต้น",
    enabled: true
  });

  return data;
}

// หน้าเล่นเกม
app.get("/", (req, res) => {
  const data = getData();

  if (!data.enabled) {
    return res.send("<h1>เว็บไซต์ปิดปรับปรุง</h1>");
  }

  const questions = Array.isArray(data.questions) && data.questions.length === 10
    ? data.questions
    : defaultQuestions;

  res.send(`<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHTML(data.title)}</title>
<style>
*{box-sizing:border-box}
body{
  font-family:system-ui;
  background:linear-gradient(135deg,#ffe4ef,#f3e8ff);
  margin:0;
  padding:20px;
  min-height:100vh;
  display:grid;
  place-items:center;
}
main{
  background:white;
  width:100%;
  max-width:480px;
  padding:25px;
  border-radius:22px;
  box-shadow:0 10px 35px #0001;
  text-align:center;
}
button{
  border:0;
  padding:12px 20px;
  border-radius:12px;
  background:#e84d91;
  color:white;
  font-size:16px;
  margin:7px;
}
.option{
  display:block;
  width:100%;
  background:#fce7f3;
  color:#831843;
}
input{
  padding:12px;
  border:1px solid #ddd;
  border-radius:10px;
  width:100%;
}
#camera{
  position:fixed;
  top:12px;
  left:12px;
  width:115px;
  border-radius:12px;
  display:none;
  transform:scaleX(-1);
}
small{color:#777}
</style>
</head>
<body>

<video id="camera" autoplay muted playsinline></video>

<main>
<section id="welcome">
<h1>${escapeHTML(data.title)}</h1>
<p>${escapeHTML(data.message)}</p>
<p>${escapeHTML(data.subtitle || "")}</p>

<input id="player" maxlength="40" placeholder="ชื่อผู้เล่น">

<p>
<label>
<input type="checkbox" id="consent" style="width:auto">
ยินยอมให้บันทึกวิดีโอและส่งไปยัง Discord หลังจบเกม
</label>
</p>

<button onclick="startGame()">${escapeHTML(data.button)}</button>
</section>

<section id="game" hidden>
<h2 id="question"></h2>
<div id="options"></div>
<p id="progress"></p>
<p id="status">กล้องยังไม่เปิด</p>
</section>

<section id="result" hidden>
<h2>จบเกมแล้ว ♡</h2>
<h2 id="score"></h2>
<p id="uploadStatus"></p>
<button onclick="location.reload()">เล่นอีกครั้ง</button>
</section>
</main>

<script>
const questions = ${JSON.stringify(questions)};
let current = 0;
let score = 0;
let stream = null;
let recorder = null;
let chunks = [];
let playerName = "";
let recordingAllowed = false;

async function startGame() {
  playerName = document.getElementById("player").value.trim() || "ผู้เล่น";
  recordingAllowed = document.getElementById("consent").checked;

  document.getElementById("welcome").hidden = true;
  document.getElementById("game").hidden = false;

  if (recordingAllowed) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false
      });

      const camera = document.getElementById("camera");
      camera.srcObject = stream;
      camera.style.display = "block";

      if (window.MediaRecorder &&
          MediaRecorder.isTypeSupported("video/webm")) {
        recorder = new MediaRecorder(stream, {
          mimeType: "video/webm"
        });

        recorder.ondataavailable = event => {
          if (event.data.size > 0) chunks.push(event.data);
        };

        recorder.start(1000);
        document.getElementById("status").textContent =
          "กำลังบันทึกวิดีโอตามที่คุณยินยอม";
      } else {
        document.getElementById("status").textContent =
          "อุปกรณ์ไม่รองรับการบันทึกวิดีโอ";
      }
    } catch (error) {
      document.getElementById("status").textContent =
        "เปิดกล้องหรือบันทึกวิดีโอไม่ได้";
      recordingAllowed = false;
    }
  } else {
    document.getElementById("status").textContent =
      "คุณเลือกไม่บันทึกวิดีโอ";
  }

  showQuestion();
}

function showQuestion() {
  const q = questions[current];

  document.getElementById("question").textContent = q.q;
  document.getElementById("progress").textContent =
    "ข้อที่ " + (current + 1) + " / " + questions.length;

  const options = document.getElementById("options");
  options.innerHTML = "";

  q.a.forEach((answer, index) => {
    const button = document.createElement("button");
    button.className = "option";
    button.textContent = answer;
    button.onclick = () => answerQuestion(index);
    options.appendChild(button);
  });
}

async function answerQuestion(index) {
  if (index === questions[current].correct) score++;

  current++;

  if (current < questions.length) {
    showQuestion();
  } else {
    await finishGame();
  }
}

async function finishGame() {
  document.getElementById("game").hidden = true;
  document.getElementById("result").hidden = false;

  document.getElementById("score").textContent =
    "คะแนน " + score + " / " + questions.length;

  try {
    await fetch("/api/results", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: playerName,
        score: score,
        total: questions.length
      })
    });
  } catch (error) {
    console.error(error);
  }

  if (recorder && recorder.state !== "inactive") {
    document.getElementById("uploadStatus").textContent =
      "กำลังจัดเตรียมวิดีโอที่คุณยินยอมให้บันทึก";

    recorder.onstop = async () => {
      const blob = new Blob(chunks, { type: "video/webm" });

      document.getElementById("uploadStatus").textContent =
        "วิดีโอบันทึกแล้ว แต่ระบบส่ง Discord ยังไม่ได้ตั้งค่า";

      stopCamera();
    };

    recorder.stop();
  } else {
    document.getElementById("uploadStatus").textContent =
      "บันทึกคะแนนเรียบร้อย ไม่มีการส่งวิดีโอ";
    stopCamera();
  }
}

function stopCamera() {
  if (stream) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
}

window.addEventListener("beforeunload", stopCamera);
</script>
</body>
</html>`);
});

// บันทึกผลคะแนน
app.post("/api/results", (req, res) => {
  const name = String(req.body.name || "ผู้เล่น").slice(0, 40);
  const score = Number(req.body.score);
  const total = Number(req.body.total);

  if (!Number.isInteger(score) ||
      !Number.isInteger(total) ||
      total !== 10 ||
      score < 0 ||
      score > total) {
    return res.status(400).json({ success: false });
  }

  const results = readJSON(RESULTS_FILE, []);

  results.push({
    name,
    score,
    total,
    date: new Date().toISOString()
  });

  writeJSON(RESULTS_FILE, results);

  res.json({ success: true });
});

// เข้าสู่ระบบแอดมิน
app.get("/admin/login", (req, res) => {
  res.send(`
  <h2>เข้าสู่ระบบแอดมิน</h2>
  <form method="post" action="/admin/login">
    <input type="password" name="password" placeholder="รหัสผ่าน" required>
    <button>เข้าสู่ระบบ</button>
  </form>
  `);
});

app.post("/admin/login", (req, res) => {
  if (req.body.password !== ADMIN_PASSWORD) {
    return res.status(401).send("รหัสผ่านไม่ถูกต้อง");
  }

  req.session.isAdmin = true;
  res.redirect("/admin");
});

app.get("/admin", adminOnly, (req, res) => {
  const data = getData();

  res.send(`
  <h1>Sweet Quiz Admin</h1>
  <form method="post" action="/admin/save">
    <p>ชื่อเว็บไซต์</p>
    <input name="title" value="${escapeHTML(data.title)}" required>

    <p>ข้อความต้อนรับ</p>
    <input name="message" value="${escapeHTML(data.message)}">

    <p>ข้อความปุ่ม</p>
    <input name="button" value="${escapeHTML(data.button)}">

    <p><label>
      <input type="checkbox" name="enabled" ${data.enabled ? "checked" : ""}>
      เปิดเว็บไซต์
    </label></p>

    <button>บันทึก</button>
  </form>

  <p><a href="/admin/results">ดูผลคะแนน</a></p>
  <p><a href="/admin/logout">ออกจากระบบ</a></p>
  `);
});

app.post("/admin/save", adminOnly, (req, res) => {
  const old = getData();

  writeJSON(DATA_FILE, {
    ...old,
    title: String(req.body.title || "").slice(0, 80),
    message: String(req.body.message || "").slice(0, 500),
    button: String(req.body.button || "").slice(0, 60),
    enabled: req.body.enabled === "on"
  });

  res.redirect("/admin");
});

app.get("/admin/results", adminOnly, (req, res) => {
  const results = readJSON(RESULTS_FILE, []);

  res.send(`
  <h1>ประวัติผลคะแนน</h1>
  ${results.map(r => `
    <p>
      ${escapeHTML(r.name)} :
      ${r.score}/${r.total}
      (${escapeHTML(r.date)})
    </p>
  `).join("")}
  <a href="/admin">กลับ</a>
  `);
});

app.get("/admin/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/admin/login"));
});

app.listen(PORT, () => {
  console.log("Sweet Quiz Server running on port " + PORT);
});
