/* WS Original's — Studio IA médias : vidéos promo générées dans le navigateur (0 €) */
(function () {
  const $ = id => document.getElementById(id);
  const STYLES = {
    grill: { accent: '#ff8a1f', bg1: '#1a0d05', bg2: '#050302', tint: 'rgba(255,110,20,0.16)' },
    luxe: { accent: '#e8d8b0', bg1: '#14120e', bg2: '#050505', tint: 'rgba(232,216,176,0.10)' },
    neon: { accent: '#19f5c8', bg1: '#071a1f', bg2: '#020608', tint: 'rgba(25,245,200,0.12)' },
    chaud: { accent: '#ffb347', bg1: '#24120a', bg2: '#080402', tint: 'rgba(255,170,70,0.14)' }
  };
  let current = null; // { blob, kind }

  function aiCopy(it) {
    const n = (it.name + ' ' + (it.desc || '')).toLowerCase();
    let tag = 'Fait maison, servi chaud';
    if (/chicken|poulet|crispy|tender|nugget/.test(n)) tag = 'Croustillant à souhait';
    else if (/spicy|piment|epic|harissa/.test(n)) tag = 'Ça pique, on adore';
    else if (/bacon|beef|steak|burger|smash/.test(n)) tag = 'Smashé minute, fondant à cœur';
    else if (/bowl|salade/.test(n)) tag = 'Frais, léger, généreux';
    else if (/tiramisu|cookie|brownie|dessert|glace|cheesecake/.test(n)) tag = 'La touche sucrée';
    else if (/frite|potatoes|wings/.test(n)) tag = 'Dorées et irrésistibles';
    const sub = String(it.desc || '').replace(/\s+/g, ' ').slice(0, 90);
    return { tag, sub };
  }

  function loadImg(src) {
    return new Promise(res => {
      if (!src) return res(null);
      const i = new Image(); i.crossOrigin = 'anonymous';
      i.onload = () => res(i); i.onerror = () => res(null); i.src = src;
    });
  }
  function pickMime() {
    const c = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    return c.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }
  function cover(ctx, img, W, H, zoom, px, py) {
    const s = Math.max(W / img.width, H / img.height) * zoom;
    const w = img.width * s, h = img.height * s;
    ctx.drawImage(img, (W - w) / 2 + px, (H - h) / 2 + py, w, h);
  }
  function wrapText(ctx, text, x, y, maxW, lh) {
    const words = text.split(' '); let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = t;
    }
    if (line) ctx.fillText(line, x, y);
  }

  async function renderVideo(slides, perSlide, styleKey, outroText) {
    if (!window.MediaRecorder) throw new Error('Votre navigateur ne sait pas créer de vidéo (utilisez Chrome, Edge ou Safari récent).');
    const W = 1280, H = 720, FPS = 30, st = STYLES[styleKey] || STYLES.grill;
    const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    const mime = pickMime();
    const rec = new MediaRecorder(canvas.captureStream(FPS), mime ? { mimeType: mime, videoBitsPerSecond: 2500000 } : { videoBitsPerSecond: 2500000 });
    const chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise(r => { rec.onstop = r; });
    const slideMs = perSlide * 1000, outroMs = 1300, total = slideMs * slides.length + outroMs;
    const parts = Array.from({ length: 70 }, (_, i) => ({ x: (i * 977) % W, y: (i * 523) % H, r: 1.5 + (i % 5), sp: 25 + (i % 9) * 9, ph: i }));
    rec.start(250);
    const t0 = performance.now();
    await new Promise(resolve => {
      function frame(now) {
        const el = now - t0;
        ctx.fillStyle = '#050505'; ctx.fillRect(0, 0, W, H);
        const si = Math.min(slides.length - 1, Math.floor(el / slideMs));
        const inOutro = el >= slideMs * slides.length;
        const s = slides[si];
        const lt = inOutro ? 1 : (el - si * slideMs) / slideMs;
        const fade = Math.min(1, lt / 0.12, (1 - lt) / 0.12);
        ctx.globalAlpha = Math.max(0, fade);
        if (s.img) cover(ctx, s.img, W, H, 1 + 0.16 * lt, -30 * lt, -18 * lt);
        else { const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, st.bg1); g.addColorStop(1, st.bg2); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = st.tint; ctx.fillRect(0, 0, W, H);
        const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.95);
        v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.7)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
        const b = ctx.createLinearGradient(0, H * 0.45, 0, H); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,0.82)'); ctx.fillStyle = b; ctx.fillRect(0, 0, W, H);
        // braises
        ctx.fillStyle = st.accent;
        for (const p of parts) {
          const y = ((p.y - el * p.sp / 1000) % H + H) % H;
          const x = p.x + Math.sin(el / 700 + p.ph) * 16;
          ctx.globalAlpha = 0.18 + 0.3 * Math.abs(Math.sin(el / 500 + p.ph));
          ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (!inOutro) {
          const ta = Math.max(0, Math.min(1, lt / 0.2, (1 - lt) / 0.12));
          const slide = (1 - Math.min(1, lt / 0.25)) * 24;
          ctx.globalAlpha = ta; ctx.textBaseline = 'alphabetic';
          ctx.fillStyle = st.accent; ctx.font = '700 28px Inter, Arial, sans-serif';
          ctx.fillText(String(s.tag || '').toUpperCase(), 70, H - 225 + slide);
          ctx.fillStyle = '#fff'; ctx.font = '800 72px Inter, Arial, sans-serif';
          wrapText(ctx, s.title, 70, H - 145 + slide, W - 420, 78);
          ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.font = '500 27px Inter, Arial, sans-serif';
          wrapText(ctx, s.sub || '', 70, H - 62 + slide, W - 420, 34);
          if (s.price != null) {
            const bx = W - 150, by = 130, sc = 0.85 + 0.15 * Math.min(1, lt / 0.3);
            ctx.save(); ctx.translate(bx, by); ctx.scale(sc, sc);
            ctx.fillStyle = st.accent; ctx.beginPath(); ctx.arc(0, 0, 82, 0, 6.283); ctx.fill();
            ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.font = '800 42px Inter, Arial, sans-serif';
            ctx.fillText(Number(s.price).toFixed(2).replace('.', ',') + ' €', 0, 15);
            ctx.restore(); ctx.textAlign = 'left';
          }
          ctx.globalAlpha = 1;
        } else {
          const o = Math.min(1, (el - slideMs * slides.length) / 400);
          ctx.fillStyle = `rgba(5,5,5,${0.82 * o})`; ctx.fillRect(0, 0, W, H);
          ctx.globalAlpha = o; ctx.textAlign = 'center';
          ctx.fillStyle = '#fff'; ctx.font = '800 96px Inter, Arial, sans-serif'; ctx.fillText('WS', W / 2, H / 2 - 10);
          ctx.fillStyle = st.accent; ctx.font = '700 30px Inter, Arial, sans-serif'; ctx.fillText(outroText, W / 2, H / 2 + 50);
          ctx.textAlign = 'left'; ctx.globalAlpha = 1;
        }
        if (el < total) requestAnimationFrame(frame); else resolve();
      }
      requestAnimationFrame(frame);
    });
    rec.stop(); await stopped;
    const type = (mime || 'video/webm').split(';')[0];
    return new Blob(chunks, { type });
  }

  function setStatus(t) { const e = $('studioStatus'); if (e) e.textContent = t; }
  function showResult(blob, kind) {
    current = { blob, kind };
    const url = URL.createObjectURL(blob);
    const v = $('studioPreview'); v.src = url; v.muted = true; v.play().catch(() => {});
    $('studioPubDish').disabled = kind !== 'dish';
    $('studioPubHero').disabled = false;
    const dl = $('studioDl'); dl.href = url; dl.download = blob.type.includes('mp4') ? 'ws-video.mp4' : 'ws-video.webm'; dl.style.display = 'inline-flex';
    setStatus(`Vidéo prête (${(blob.size / 1048576).toFixed(1)} Mo). Vérifiez l’aperçu puis publiez.`);
  }
  async function guarded(fn) {
    try { await fn(); } catch (e) { setStatus(e.message || 'Erreur'); showToast(e.message || 'Erreur'); }
  }

  window.studioFillDishes = function () {
    const s = $('studioDish'); if (!s || !menu) return;
    const cur = s.value;
    s.innerHTML = menu.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join('');
    if (cur) s.value = cur;
  };
  window.studioGenDish = () => guarded(async () => {
    const it = menu.find(m => m.id === $('studioDish').value);
    if (!it) throw new Error('Choisissez un plat.');
    setStatus('Création de la vidéo… ne changez pas d’onglet.');
    const c = aiCopy(it);
    const img = await loadImg(it.img);
    const blob = await renderVideo([{ img, title: it.name, tag: c.tag, sub: c.sub, price: it.price }], 5, $('studioStyle').value, 'ORIGINAL’S • COMMANDEZ EN LIGNE');
    showResult(blob, 'dish');
  });
  window.studioGenReel = () => guarded(async () => {
    const pool = menu.filter(m => m.available);
    const picks = [...pool.filter(m => m.popular), ...pool.filter(m => !m.popular)].slice(0, 4);
    if (!picks.length) throw new Error('Aucun plat disponible.');
    setStatus('Création du montage… ne changez pas d’onglet.');
    const slides = [];
    for (const it of picks) { const c = aiCopy(it); slides.push({ img: await loadImg(it.img), title: it.name, tag: c.tag, sub: c.sub, price: it.price }); }
    const blob = await renderVideo(slides, 2.6, $('studioStyle').value, 'ORIGINAL’S • LA CARTE EN LIGNE');
    showResult(blob, 'reel');
  });

  async function uploadBlob(blob) {
    const clean = new Blob([blob], { type: (blob.type || 'video/webm').split(';')[0] });
    if (clean.size > 11.5 * 1024 * 1024) throw new Error('Vidéo trop lourde (12 Mo max).');
    const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(clean); });
    return api('/api/admin/upload-media', { method: 'POST', body: JSON.stringify({ dataUrl }) });
  }
  async function setDishVideo(id, url) {
    const r = await api(`/api/admin/menu/${id}`, { method: 'PUT', body: JSON.stringify({ videoUrl: url }) });
    if (r.menu) menu = r.menu; renderAdminMenu(); renderMenu();
  }
  async function setHero(url) {
    const r = await api('/api/admin/store', { method: 'PUT', body: JSON.stringify({ heroVideoUrl: url }) });
    adminStore = r.store; if (store) store.heroVideoUrl = url; if (typeof renderStoreHero === 'function') renderStoreHero();
  }
  window.studioPublish = target => guarded(async () => {
    if (!current) throw new Error('Créez d’abord une vidéo.');
    setStatus('Publication…');
    const up = await uploadBlob(current.blob);
    if (target === 'dish') await setDishVideo($('studioDish').value, up.url); else await setHero(up.url);
    setStatus('Publié.'); showToast(target === 'dish' ? 'Vidéo publiée sur le plat.' : 'Vidéo de bannière publiée.');
  });
  window.studioUploadFile = (input, target) => guarded(async () => {
    const f = input.files?.[0]; if (!f) return;
    if (f.size > 9 * 1024 * 1024) throw new Error('Fichier trop lourd (9 Mo max).');
    setStatus('Envoi du fichier…');
    const up = await uploadBlob(f);
    if (target === 'dish') await setDishVideo($('studioDish').value, up.url); else await setHero(up.url);
    input.value = ''; setStatus('Publié.'); showToast('Média publié.');
  });
  window.studioRemoveHero = () => guarded(async () => { await setHero(''); showToast('Vidéo de bannière retirée.'); });
  window.studioApplyAnim = all => guarded(async () => {
    const anim = $('studioAnim').value;
    const targets = all ? menu.filter(m => m.popular && m.available) : menu.filter(m => m.id === $('studioDish').value);
    if (!targets.length) throw new Error('Aucun plat concerné.');
    let r;
    for (const it of targets) r = await api(`/api/admin/menu/${it.id}`, { method: 'PUT', body: JSON.stringify({ mediaAnim: anim }) });
    if (r?.menu) menu = r.menu; renderAdminMenu(); renderMenu();
    showToast(`Animation appliquée à ${targets.length} plat(s).`);
  });
})();
