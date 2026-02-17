import { Component, OnInit } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { DomSanitizer, SafeResourceUrl } from "@angular/platform-browser";

const API = (() => {
  if (typeof window === "undefined") return "http://localhost:3000";
  if (window.location.hostname === "localhost") return "http://localhost:3000";
  return `${window.location.protocol}//${window.location.hostname}:3000`;
})();

@Component({
  selector: "app-root",
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: "./app.component.html",
  styleUrls: ["./app.component.css"],
})
export class AppComponent implements OnInit {
  email = "";
  password = "";
  token = "";

  search = "";
  songs: any[] = [];
  suggestions: Array<{ label: string; query: string }> = [];
  showSuggestions = false;
  searchDebounce?: ReturnType<typeof setTimeout>;
  playlists: any[] = [];
  newPlaylist = "";

  currentUrl = "";
  currentEmbedUrl: SafeResourceUrl | null = null;
  authError = "";

  constructor(private http: HttpClient, private sanitizer: DomSanitizer) {}

  ngOnInit() {
    const stored = localStorage.getItem("token");
    if (!stored) return;
    this.token = stored;
    this.loadPlaylists();
    this.searchSongs();
  }

  register() {
    this.authError = "";
    this.http.post(`${API}/api/auth/register`, {
      email: this.email,
      password: this.password,
    }).subscribe((res: any) => {
      this.setAuth(res.token);
    }, () => {
      this.authError = "Unable to register with these details.";
    });
  }

  login() {
    this.authError = "";
    this.http.post(`${API}/api/auth/login`, {
      email: this.email,
      password: this.password,
    }).subscribe((res: any) => {
      this.setAuth(res.token);
    }, () => {
      this.authError = "Login failed. Check email and password.";
    });
  }

  setAuth(token: string) {
    this.token = token;
    localStorage.setItem("token", token);
    this.loadPlaylists();
    this.searchSongs();
  }

  logout() {
    this.authError = "";
    this.token = "";
    localStorage.removeItem("token");
    this.songs = [];
    this.playlists = [];
    this.currentUrl = "";
    this.currentEmbedUrl = null;
  }

  authHeaders() {
    return {
      headers: new HttpHeaders({
        Authorization: `Bearer ${this.token}`,
      }),
    };
  }

  searchSongs() {
    if (!this.token) return;
    this.showSuggestions = false;
    this.suggestions = [];
    this.http.get(`${API}/api/songs?search=${encodeURIComponent(this.search)}`)
      .subscribe((rows: any) => this.songs = rows);
  }

  onSearchInput(value: string) {
    if (!this.token) return;
    if (this.searchDebounce) clearTimeout(this.searchDebounce);

    const q = value.trim();
    if (q.length < 2) {
      this.suggestions = [];
      this.showSuggestions = false;
      return;
    }

    this.searchDebounce = setTimeout(() => {
      this.http.get(`${API}/api/songs?search=${encodeURIComponent(q)}`)
        .subscribe((rows: any) => {
          const unique = new Map<string, string>();
          for (const row of rows || []) {
            const title = (row.title || "").trim();
            const artist = (row.artist || "").trim();
            if (!title) continue;
            const label = artist ? `${title} - ${artist}` : title;
            if (!unique.has(label)) unique.set(label, title);
          }
          this.suggestions = Array.from(unique.entries())
            .slice(0, 8)
            .map(([label, query]) => ({ label, query }));
          this.showSuggestions = this.suggestions.length > 0;
        });
    }, 250);
  }

  applySuggestion(item: { label: string; query: string }) {
    this.search = item.query;
    this.showSuggestions = false;
    this.searchSongs();
  }

  hideSuggestionsDelayed() {
    setTimeout(() => {
      this.showSuggestions = false;
    }, 120);
  }

  uploadSong(fileInput: HTMLInputElement, title: string, artist: string) {
    if (!this.token) return;
    const file = fileInput.files?.[0];
    if (!file) return;

    const form = new FormData();
    form.append("file", file);
    form.append("title", title);
    form.append("artist", artist);

    this.http.post(`${API}/api/songs`, form, this.authHeaders())
      .subscribe(() => this.searchSongs());
  }

  play(streamUrl: string) {
    if (!streamUrl) return;
    if (streamUrl.includes("youtube.com/embed/")) {
      this.currentUrl = "";
      this.currentEmbedUrl = this.sanitizer.bypassSecurityTrustResourceUrl(streamUrl);
      return;
    }

    this.currentEmbedUrl = null;
    this.currentUrl = streamUrl.startsWith("http") ? streamUrl : `${API}${streamUrl}`;
  }

  loadPlaylists() {
    if (!this.token) return;
    this.http.get(`${API}/api/playlists`, this.authHeaders())
      .subscribe((rows: any) => this.playlists = rows);
  }

  createPlaylist() {
    if (!this.token) return;
    if (!this.newPlaylist.trim()) return;
    this.http.post(`${API}/api/playlists`, { name: this.newPlaylist }, this.authHeaders())
      .subscribe(() => {
        this.newPlaylist = "";
        this.loadPlaylists();
      });
  }

  addToPlaylist(playlistId: number, song: any) {
    if (!this.token) return;
    if (!playlistId) return;
    const payload = song.source !== "local"
      ? {
        externalTrackId: song.external_track_id || String(song.id).split(":")[1] || String(song.id),
        provider: song.provider || song.source || "external",
        title: song.title,
        artist: song.artist || "",
        streamUrl: song.stream_url || "",
        externalUrl: song.external_url || "",
      }
      : { songId: song.id };

    this.http.post(`${API}/api/playlists/${playlistId}/songs`, payload, this.authHeaders())
      .subscribe();
  }
}
