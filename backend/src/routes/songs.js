import express from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import pool from "../db.js";
import { authRequired } from "../middleware/auth.js";

const router = express.Router();

const uploadDir = process.env.UPLOAD_DIR || "uploads";
const maxMb = Number(process.env.MAX_UPLOAD_MB || 50);
const upload = multer({
  dest: uploadDir,
  limits: { fileSize: maxMb * 1024 * 1024 },
});

const youtubeApiKey = process.env.YOUTUBE_API_KEY || "";

async function searchYouTubeTracks(query, limit = 20) {
  if (!query.trim()) return [];
  if (!youtubeApiKey) return [];

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.searchParams.set("part", "snippet");
    url.searchParams.set("type", "video");
    url.searchParams.set("q", query);
    url.searchParams.set("maxResults", String(limit));
    url.searchParams.set("videoCategoryId", "10");
    url.searchParams.set("key", youtubeApiKey);

    const response = await fetch(url);
    if (!response.ok) return [];
    const json = await response.json();
    const items = json?.items || [];

    return items
      .filter((item) => item?.id?.videoId)
      .map((item) => {
        const videoId = item.id.videoId;
        return {
          id: `youtube:${videoId}`,
          external_track_id: videoId,
          provider: "youtube",
          source: "youtube",
          title: item?.snippet?.title || "Untitled",
          artist: item?.snippet?.channelTitle || "",
          stream_url: `https://www.youtube.com/embed/${videoId}`,
          external_url: `https://www.youtube.com/watch?v=${videoId}`,
          has_preview: true,
        };
      });
  } catch (err) {
    console.warn("YouTube search failed:", err?.message || err);
    return [];
  }
}

router.get("/", async (req, res) => {
  const q = (req.query.search || "").toString();
  const like = `%${q}%`;
  const [rows] = await pool.execute(
    "SELECT id, title, artist, filename, mimetype, created_at FROM songs WHERE title LIKE ? OR artist LIKE ? ORDER BY created_at DESC",
    [like, like]
  );

  const localSongs = rows.map((row) => ({
    id: row.id,
    title: row.title,
    artist: row.artist,
    source: "local",
    provider: "local",
    stream_url: `/api/songs/${row.id}/stream`,
    external_url: "",
    external_track_id: String(row.id),
    has_preview: true,
    created_at: row.created_at,
  }));

  const youtubeSongs = await searchYouTubeTracks(q);
  res.json([...localSongs, ...youtubeSongs]);
});

router.post("/", authRequired, upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "Missing file" });
  const { title, artist } = req.body || {};
  const safeTitle = title || req.file.originalname;

  const [result] = await pool.execute(
    "INSERT INTO songs (user_id, title, artist, filename, mimetype) VALUES (?, ?, ?, ?, ?)",
    [req.user.id, safeTitle, artist || "", req.file.filename, req.file.mimetype]
  );

  res.status(201).json({ id: result.insertId });
});

router.get("/:id/stream", async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT filename, mimetype FROM songs WHERE id = ?",
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ message: "Not found" });

  const song = rows[0];
  const filePath = path.join(uploadDir, song.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ message: "File missing" });

  res.setHeader("Content-Type", song.mimetype || "audio/mpeg");
  fs.createReadStream(filePath).pipe(res);
});

export default router;
