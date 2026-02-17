import express from "express";
import pool from "../db.js";
import { authRequired } from "../middleware/auth.js";

const router = express.Router();

async function ownsPlaylist(playlistId, userId) {
  const [rows] = await pool.execute(
    "SELECT id FROM playlists WHERE id = ? AND user_id = ?",
    [playlistId, userId]
  );
  return rows.length > 0;
}

router.get("/", authRequired, async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT id, name, created_at FROM playlists WHERE user_id = ? ORDER BY created_at DESC",
    [req.user.id]
  );
  res.json(rows);
});

router.post("/", authRequired, async (req, res) => {
  const { name } = req.body || {};
  if (!name) return res.status(400).json({ message: "Name required" });

  const [result] = await pool.execute(
    "INSERT INTO playlists (user_id, name) VALUES (?, ?)",
    [req.user.id, name]
  );
  res.status(201).json({ id: result.insertId });
});

router.get("/:id/songs", authRequired, async (req, res) => {
  const allowed = await ownsPlaylist(req.params.id, req.user.id);
  if (!allowed) return res.status(404).json({ message: "Playlist not found" });

  const [localRows] = await pool.execute(
    "SELECT s.id, s.title, s.artist, s.created_at FROM playlist_songs ps JOIN songs s ON s.id = ps.song_id WHERE ps.playlist_id = ?",
    [req.params.id]
  );
  const [externalRows] = await pool.execute(
    "SELECT provider, external_track_id, title, artist, stream_url, external_url, created_at FROM playlist_external_tracks WHERE playlist_id = ?",
    [req.params.id]
  );

  const localSongs = localRows.map((row) => ({
    id: `local:${row.id}`,
    title: row.title,
    artist: row.artist,
    source: "local",
    stream_url: `/api/songs/${row.id}/stream`,
    external_url: "",
    created_at: row.created_at,
  }));

  const externalSongs = externalRows.map((row) => ({
    id: `${row.provider}:${row.external_track_id}`,
    external_track_id: row.external_track_id,
    provider: row.provider,
    title: row.title,
    artist: row.artist,
    source: row.provider,
    stream_url: row.stream_url || "",
    external_url: row.external_url || "",
    created_at: row.created_at,
  }));

  res.json([...localSongs, ...externalSongs]);
});

router.post("/:id/songs", authRequired, async (req, res) => {
  const allowed = await ownsPlaylist(req.params.id, req.user.id);
  if (!allowed) return res.status(404).json({ message: "Playlist not found" });

  const {
    songId,
    externalTrackId,
    provider,
    title,
    artist,
    streamUrl,
    externalUrl,
  } = req.body || {};

  if (!songId && !externalTrackId) {
    return res.status(400).json({ message: "songId or externalTrackId required" });
  }

  if (songId) {
    await pool.execute(
      "INSERT IGNORE INTO playlist_songs (playlist_id, song_id) VALUES (?, ?)",
      [req.params.id, songId]
    );
  } else {
    if (!title) return res.status(400).json({ message: "title required for external track" });
    if (!provider) return res.status(400).json({ message: "provider required for external track" });
    await pool.execute(
      "INSERT IGNORE INTO playlist_external_tracks (playlist_id, provider, external_track_id, title, artist, stream_url, external_url) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [req.params.id, provider, externalTrackId, title, artist || "", streamUrl || "", externalUrl || ""]
    );
  }

  res.status(204).end();
});

router.delete("/:id/songs/:songId", authRequired, async (req, res) => {
  const allowed = await ownsPlaylist(req.params.id, req.user.id);
  if (!allowed) return res.status(404).json({ message: "Playlist not found" });

  await pool.execute(
    "DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?",
    [req.params.id, req.params.songId]
  );

  res.status(204).end();
});

export default router;
