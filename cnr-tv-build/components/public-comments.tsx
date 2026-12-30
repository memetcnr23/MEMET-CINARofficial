"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MessageCircle, Send, RefreshCw } from "lucide-react";

type CommentItem = { id: string; display_name: string; message: string; created_at: string };

export default function PublicComments({ limit = 100 }: { limit?: number }) {
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/comments?limit=" + Math.min(100, Math.max(1, limit)), { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Yorumlar yüklenemedi.");
      setComments(Array.isArray(body.comments) ? body.comments : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Yorumlar yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 60000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, message })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Yorum gönderilemedi.");
      setName("");
      setMessage("");
      setNotice("Yorumun kalıcı olarak kaydedildi ve herkese açık listeye eklendi.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Yorum gönderilemedi.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="az-public-comments">
      <div className="az-public-comments__heading">
        <div><span>AZMET TV® · TOPLULUK</span><h2>İzleyici yorumları</h2><p>Paylaşılan yorumlar tüm ziyaretçilere görünür ve veritabanında kalıcı olarak saklanır.</p></div>
        <span className="az-public-comments__count"><MessageCircle size={17}/>{comments.length}</span>
      </div>
      <form className="az-public-comments__form" onSubmit={submit}>
        <label>Görünen ad<input value={name} onChange={e => setName(e.target.value)} maxLength={60} minLength={2} required placeholder="Adın veya kullanıcı adın"/></label>
        <label>Yorumun<textarea value={message} onChange={e => setMessage(e.target.value)} maxLength={1200} minLength={3} required rows={4} placeholder="AzMet TV hakkında düşünceni yaz…"/></label>
        <div className="az-public-comments__form-foot"><small>{message.length}/1200 · Yorum gönderildiğinde herkese açık olur.</small><button type="submit" disabled={sending}><Send size={15}/>{sending ? "Gönderiliyor…" : "YORUMU YAYINLA"}</button></div>
      </form>
      {notice && <div className="az-public-comments__notice">{notice}</div>}
      {error && <div className="az-public-comments__error">{error}</div>}
      <div className="az-public-comments__list-head"><b>Topluluktan son yorumlar</b><button onClick={() => void load()} disabled={loading}><RefreshCw size={14}/>{loading ? "Yükleniyor" : "Yenile"}</button></div>
      {loading && comments.length === 0 ? <div className="az-public-comments__empty">Yorumlar yükleniyor…</div>
        : comments.length === 0 ? <div className="az-public-comments__empty">Henüz yorum yok. İlk yorumu sen paylaş.</div>
        : <div className="az-public-comments__list">{comments.map(item => <article key={item.id}><span className="az-public-comments__avatar">{(item.display_name.trim()[0] || "A").toLocaleUpperCase("tr-TR")}</span><div><b>{item.display_name}</b><small>{new Date(item.created_at).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" })}</small><p>{item.message}</p></div></article>)}</div>}
    </section>
  );
}
