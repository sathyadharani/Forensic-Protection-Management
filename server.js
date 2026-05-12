const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const cors = require("cors");

const app = express();
const PORT = 5000;

// Enable CORS (for access across devices)
app.use(cors());
app.use(express.json());

// Serve static frontend (public folder should contain evidence.html, index.html, etc.)
app.use(express.static(path.join(__dirname, "public")));

// Ensure uploads folder exists
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

// Allowed file types per evidence type
const fileTypes = {
  document: [".pdf", ".doc", ".docx"],
  image: [".png", ".jpg", ".jpeg"],
  video: [".mp4", ".avi", ".mov", ".mkv"],
  paper: [".pdf", ".png", ".jpg", ".jpeg"]
};

// Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname)
});
const fileFilter = (req, file, cb) => {
  const evidenceType = req.body.type;
  const ext = path.extname(file.originalname).toLowerCase();

  if (!fileTypes[evidenceType]) return cb(new Error("Invalid evidence type"), false);

  if (fileTypes[evidenceType].includes(ext)) cb(null, true);
  else cb(new Error("Invalid file format for selected evidence type"), false);
};
const upload = multer({ storage, fileFilter });

// JSON file to store metadata
const DATA_FILE = path.join(__dirname, "evidences.json");

// Helper: load data
function loadData() {
  if (!fs.existsSync(DATA_FILE)) return [];
  return JSON.parse(fs.readFileSync(DATA_FILE));
}

// Helper: save data
function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// Upload endpoint
app.post("/upload", upload.single("file"), (req, res) => {
  try {
    if (!req.file) return res.json({ success: false, message: "No file uploaded" });

    const hash = crypto
      .createHash("sha256")
      .update(fs.readFileSync(req.file.path))
      .digest("hex");

    const data = loadData();

    const record = {
      id: Date.now(), // unique id
      caseId: req.body.caseId,
      type: req.body.type,
      filename: req.file.filename,
      originalName: req.file.originalname,
      timestamp: Date.now(),
      hash,
      status: "pending"
    };

    data.push(record);
    saveData(data);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: err.message });
  }
});

// Get all files
app.get("/files", (req, res) => {
  const data = loadData();
  res.json(data);
});

// Verify file
app.post("/verify/:id", (req, res) => {
  const data = loadData();
  const fileId = parseInt(req.params.id);
  const { status } = req.body;

  const record = data.find(f => f.id === fileId);
  if (!record) return res.status(404).json({ success: false, message: "File not found" });

  if (record.status !== "pending")
    return res.json({ success: false, message: "Already verified" });

  record.status = status === "fake" ? "fake" : "verified";
  saveData(data);

  res.json({ success: true });
});

// Serve a file
app.get("/file/:id", (req, res) => {
  const data = loadData();
  const fileId = parseInt(req.params.id);

  const record = data.find(f => f.id === fileId);
  if (!record) return res.status(404).send("File not found");

  const filePath = path.join(UPLOAD_DIR, record.filename);
  res.sendFile(filePath);
});

// Start server (bind to 0.0.0.0 for LAN access)
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log("For LAN access, use: http://<your-ip>:5000");
});
