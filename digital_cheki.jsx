import { useState, useRef, useEffect } from "react";

/* ───────────────────────────────────────────────
   デジタルチェキ — POCKET INSTANT CAMERA (MVP)
   ・レンズの中にライブビュー
   ・シャッター → フラッシュ → スリットから排出
   ・乳白色のフィルムを「こすって」現像
   ・現像トレーに散らばる / ことばを書いて保存
   ─────────────────────────────────────────────── */

const FILM_RATIO = 86 / 54; // チェキ判 54×86mm
const IMG_W = 552;          // 画像部 46×62mm × 12
const IMG_H = 744;
const DEV_MS = 12000;       // 自然現像 約12秒

/* ===== 撮影画像 → フィルム調に焼き込み ===== */
function processToFilm(source, sw, sh, mirror) {
  const c = document.createElement("canvas");
  c.width = IMG_W; c.height = IMG_H;
  const x = c.getContext("2d");

  // 中央クロップ（縦長 46:62）
  const R = IMG_W / IMG_H;
  let cw = sw, ch = sw / R;
  if (ch > sh) { ch = sh; cw = sh * R; }
  const sx = (sw - cw) / 2, sy = (sh - ch) / 2;

  x.save();
  if (mirror) { x.translate(IMG_W, 0); x.scale(-1, 1); }
  const exp = 1.02 + Math.random() * 0.06; // 露出の個体差
  x.filter = `brightness(${exp.toFixed(3)}) contrast(0.94) saturate(1.16) sepia(0.13) hue-rotate(-4deg)`;
  x.drawImage(source, sx, sy, cw, ch, 0, 0, IMG_W, IMG_H);
  x.restore();
  x.filter = "none";

  // 周辺減光
  const vg = x.createRadialGradient(IMG_W / 2, IMG_H / 2, IMG_H * 0.30, IMG_W / 2, IMG_H / 2, IMG_H * 0.74);
  vg.addColorStop(0, "rgba(40,28,18,0)");
  vg.addColorStop(1, "rgba(40,28,18,0.22)");
  x.fillStyle = vg;
  x.fillRect(0, 0, IMG_W, IMG_H);

  // ときどき光漏れ
  if (Math.random() < 0.35) {
    x.globalCompositeOperation = "screen";
    const lg = x.createLinearGradient(IMG_W, 0, IMG_W * 0.4, IMG_H * 0.55);
    lg.addColorStop(0, "rgba(255,128,66,0.30)");
    lg.addColorStop(0.45, "rgba(255,170,120,0.10)");
    lg.addColorStop(1, "rgba(255,170,120,0)");
    x.fillStyle = lg;
    x.fillRect(0, 0, IMG_W, IMG_H);
    x.globalCompositeOperation = "source-over";
  }

  // 粒状感
  const n = document.createElement("canvas");
  n.width = 120; n.height = 160;
  const nx = n.getContext("2d");
  const idata = nx.createImageData(120, 160);
  const d = idata.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = (110 + Math.random() * 70) | 0;
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  nx.putImageData(idata, 0, 0);
  x.globalAlpha = 0.16;
  x.globalCompositeOperation = "overlay";
  x.drawImage(n, 0, 0, IMG_W, IMG_H);
  x.globalAlpha = 1;
  x.globalCompositeOperation = "source-over";

  // 日付スタンプ（フィルムカメラ風）
  const now = new Date();
  const stamp = `'${String(now.getFullYear()).slice(2)} ${now.getMonth() + 1} ${now.getDate()}`;
  x.font = "600 30px 'Courier New', monospace";
  x.textAlign = "right";
  x.textBaseline = "alphabetic";
  x.shadowColor = "rgba(255,120,40,0.9)";
  x.shadowBlur = 7;
  x.fillStyle = "rgba(255,152,66,0.95)";
  x.fillText(stamp, IMG_W - 26, IMG_H - 26);
  x.shadowBlur = 0;

  return c.toDataURL("image/jpeg", 0.86);
}

/* ===== ダウンロード用：白フチごと1枚のPNGに ===== */
function composeFilmPNG(photo, cb) {
  const S = 12, W = 54 * S, H = 86 * S;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d");
  x.fillStyle = "#FEFCF5";
  x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(70,57,46,0.08)";
  x.lineWidth = 2;
  x.strokeRect(1, 1, W - 2, H - 2);
  const img = new Image();
  img.onload = () => {
    x.fillStyle = "#0a0a0a";
    x.fillRect(4 * S, 6 * S, 46 * S, 62 * S);
    x.drawImage(img, 4 * S, 6 * S, 46 * S, 62 * S);
    if (photo.caption) {
      x.save();
      x.translate(W / 2, H - 9 * S);
      x.rotate(-0.018);
      x.fillStyle = "#4c4337";
      x.font = "400 40px 'Klee One','Hiragino Maru Gothic ProN','ヒラギノ丸ゴ ProN W4',sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(photo.caption, 0, 0);
      x.restore();
    }
    cb(c.toDataURL("image/png"));
  };
  img.src = photo.src;
}

/* ===== プリント（白フチ＋写真＋乳白レイヤー） ===== */
function Print({ photo, width, regImg, regMilk, onRub, bottom, alt }) {
  const h = Math.round(width * FILM_RATIO);
  return (
    <div className="film" style={{ width, height: h }}>
      <div className="ph" onPointerMove={onRub} onPointerDown={onRub}>
        <img ref={regImg} src={photo.src} alt={alt || "チェキ写真"} draggable={false} />
        <div className="milk" ref={regMilk} aria-hidden="true" />
        <div className="sheen" aria-hidden="true" />
      </div>
      <div className="fbottom" style={{ fontSize: Math.max(10, width * 0.082) }}>
        {bottom}
      </div>
    </div>
  );
}

export default function DigitalCheki() {
  const [photos, setPhotos] = useState([]);       // 現像トレー（新しい順）
  const [slotPhoto, setSlotPhoto] = useState(null); // 排出中の1枚
  const [sel, setSel] = useState(null);            // 拡大表示中のid
  const [flash, setFlash] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camState, setCamState] = useState("idle"); // idle|loading|on|err
  const [facing, setFacing] = useState("environment");
  const [confirmDel, setConfirmDel] = useState(false);
  const [deny, setDeny] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileRef = useRef(null);
  const progress = useRef({});   // id -> 0..1（現像進行）
  const els = useRef({});        // id -> {img, milk}
  const acRef = useRef(null);
  const capTimer = useRef(null);

  /* ── フォント読み込み（失敗してもフォールバック） ── */
  useEffect(() => {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@500;700;900&family=Klee+One:wght@600&display=swap";
    document.head.appendChild(l);
    return () => l.remove();
  }, []);

  /* ── 保存済み写真の読み込み（window.storage / 任意） ── */
  useEffect(() => {
    (async () => {
      const st = typeof window !== "undefined" ? window.storage : null;
      if (!st) return;
      try {
        const r = await st.list("cheki-photo:");
        const keys = (r && r.keys) || [];
        const out = [];
        for (const k of keys) {
          try {
            const g = await st.get(k);
            if (g && g.value) {
              const p = JSON.parse(g.value);
              p.done = true;
              progress.current[p.id] = 1;
              out.push(p);
            }
          } catch (e) { /* skip broken */ }
        }
        out.sort((a, b) => Number(b.id) - Number(a.id));
        if (out.length) setPhotos(out);
      } catch (e) { /* storage無しでも動く */ }
    })();
  }, []);

  const persist = (p) => {
    const st = window.storage;
    if (!st) return;
    st.set("cheki-photo:" + p.id, JSON.stringify({ id: p.id, src: p.src, caption: p.caption || "", rot: p.rot }))
      .catch(() => {});
  };
  const unpersist = (id) => {
    const st = window.storage;
    if (!st) return;
    st.delete("cheki-photo:" + id).catch(() => {});
  };

  /* ── 現像エンジン：refで直接スタイルを動かす ── */
  const applyDev = (id) => {
    const e = els.current[id];
    if (!e || !e.img) return;
    const t = Math.min(1, progress.current[id] ?? 1);
    const k = Math.pow(t, 0.85);
    if (t >= 1) {
      e.img.style.opacity = "1";
      e.img.style.filter = "none";
      if (e.milk) e.milk.style.opacity = "0";
      return;
    }
    e.img.style.opacity = String(Math.min(1, t * 1.5));
    e.img.style.filter =
      `contrast(${(0.25 + 0.75 * k).toFixed(3)}) saturate(${(0.12 + 0.88 * k).toFixed(3)}) ` +
      `brightness(${(1.72 - 0.72 * k).toFixed(3)}) blur(${((1 - k) * 1.4).toFixed(2)}px)`;
    if (e.milk) e.milk.style.opacity = String(Math.max(0, 1 - t * 1.12));
  };

  const mkReg = (id, key) => (el) => {
    if (!el) return;
    if (!els.current[id]) els.current[id] = {};
    els.current[id][key] = el;
    applyDev(id);
  };

  const rubOn = (id) => (ev) => {
    if ((progress.current[id] ?? 1) >= 1) return;
    const add = ev.type === "pointerdown" ? 0.012 : 0.0055;
    progress.current[id] = Math.min(1, (progress.current[id] ?? 0) + add);
    applyDev(id);
  };

  useEffect(() => {
    let raf, last = performance.now();
    const loop = (t) => {
      const dt = t - last; last = t;
      const doneNow = [];
      for (const id in progress.current) {
        let p = progress.current[id];
        if (p >= 1) continue;
        p = Math.min(1, p + dt / DEV_MS);
        progress.current[id] = p;
        applyDev(id);
        if (p >= 1) doneNow.push(id);
      }
      if (doneNow.length) {
        setPhotos((ps) => ps.map((x) => (doneNow.includes(x.id) ? { ...x, done: true } : x)));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* ── サウンド（合成音・小さめ） ── */
  const ensureAC = () => {
    if (muted) return null;
    try {
      if (!acRef.current) acRef.current = new (window.AudioContext || window.webkitAudioContext)();
      if (acRef.current.state === "suspended") acRef.current.resume();
      return acRef.current;
    } catch (e) { return null; }
  };
  const playClick = () => {
    const a = ensureAC(); if (!a) return;
    const t = a.currentTime;
    const o = a.createOscillator(), g = a.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(2400, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + 0.09);
  };
  const playWhirr = (dur = 1.8) => {
    const a = ensureAC(); if (!a) return;
    const t = a.currentTime;
    const o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
    const lfo = a.createOscillator(), lg = a.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(92, t);
    o.frequency.linearRampToValueAtTime(108, t + dur);
    lfo.type = "sine"; lfo.frequency.value = 26;
    lg.gain.value = 9;
    lfo.connect(lg); lg.connect(o.frequency);
    f.type = "lowpass"; f.frequency.value = 850;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.1);
    g.gain.setValueAtTime(0.05, t + dur - 0.25);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(a.destination);
    o.start(t); lfo.start(t);
    o.stop(t + dur); lfo.stop(t + dur);
  };

  /* ── カメラ ── */
  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
  };
  useEffect(() => () => stopStream(), []);

  const startCamera = async (face) => {
    setCamState("loading");
    try {
      stopStream();
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: face, width: { ideal: 1080 }, height: { ideal: 1440 } },
      });
      streamRef.current = s;
      const v = videoRef.current;
      v.srcObject = s;
      await v.play();
      setFacing(face);
      setCamState("on");
    } catch (e) {
      setCamState("err");
    }
  };
  const flipCamera = () => {
    if (camState !== "on") return;
    startCamera(facing === "user" ? "environment" : "user");
  };

  /* ── 排出 ── */
  const eject = (src) => {
    const id = String(Date.now());
    const p = { id, src, caption: "", rot: +(Math.random() * 8 - 4).toFixed(1), done: false };
    progress.current[id] = 0;
    setSlotPhoto(p);
    playWhirr();
  };

  const shoot = () => {
    if (slotPhoto) {
      setDeny(true);
      setTimeout(() => setDeny(false), 380);
      return;
    }
    if (camState !== "on") {
      startCamera(facing); // シャッター＝電源も兼ねる
      return;
    }
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    playClick();
    setFlash(true);
    setTimeout(() => setFlash(false), 300);
    const src = processToFilm(v, v.videoWidth, v.videoHeight, facing === "user");
    eject(src);
  };

  const onPickFile = (ev) => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file || slotPhoto) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const src = processToFilm(img, img.naturalWidth, img.naturalHeight, false);
      URL.revokeObjectURL(url);
      eject(src);
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const takeFromSlot = () => {
    if (!slotPhoto) return;
    const p = { ...slotPhoto, done: (progress.current[slotPhoto.id] ?? 0) >= 1 };
    setPhotos((ps) => [p, ...ps]);
    persist(p);
    setSlotPhoto(null);
  };

  /* ── キャプション・保存・削除 ── */
  const onCaption = (photo, v) => {
    setPhotos((ps) => ps.map((x) => (x.id === photo.id ? { ...x, caption: v } : x)));
    clearTimeout(capTimer.current);
    capTimer.current = setTimeout(() => {
      persist({ id: photo.id, src: photo.src, caption: v, rot: photo.rot });
    }, 500);
  };

  const downloadPhoto = (p) => {
    composeFilmPNG(p, (url) => {
      const a = document.createElement("a");
      a.href = url;
      a.download = `cheki_${p.id}.png`;
      a.click();
    });
  };

  const deletePhoto = (p) => {
    setPhotos((ps) => ps.filter((x) => x.id !== p.id));
    unpersist(p.id);
    delete progress.current[p.id];
    delete els.current[p.id];
    setSel(null);
    setConfirmDel(false);
  };

  /* ── 拡大モーダル：Escで閉じる ── */
  useEffect(() => {
    if (!sel) return;
    const onKey = (e) => { if (e.key === "Escape") { setSel(null); setConfirmDel(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel]);

  const selPhoto = sel ? photos.find((p) => p.id === sel) : null;
  const filmCount = photos.length + (slotPhoto ? 1 : 0);
  const developing = photos.some((p) => !p.done);
  const bigW = Math.min(300, Math.floor((typeof window !== "undefined" ? window.innerWidth : 360) * 0.68));

  return (
    <div className="ck-app">
      <style>{CSS}</style>
      {flash && <div className="flashfx" aria-hidden="true" />}

      <header className="hd">
        <h1 className="logo">デジタルチェキ</h1>
        <p className="logo-en">POCKET INSTANT CAMERA</p>
        <button className="snd" onClick={() => setMuted((m) => !m)} aria-label="効果音の切り替え">
          {muted ? "♪ オフ" : "♪ オン"}
        </button>
      </header>

      <main className="stage">
        <div className="cam-wrap">
          {/* 排出ゾーン */}
          <div className="eject-zone">
            {slotPhoto ? (
              <>
                <span className="take-chip">タップして取り出してね</span>
                <button className="slot-pop" onClick={takeFromSlot} aria-label="写真を取り出す">
                  <Print
                    photo={slotPhoto}
                    width={138}
                    regImg={mkReg(slotPhoto.id, "img")}
                    regMilk={mkReg(slotPhoto.id, "milk")}
                    onRub={rubOn(slotPhoto.id)}
                  />
                </button>
              </>
            ) : (
              <div className="ghost">ここから写真が出ます</div>
            )}
          </div>

          {/* カメラ本体 */}
          <div className={"cam" + (deny ? " deny" : "")}>
            <div className="slit" aria-hidden="true" />
            <div className="cam-top">
              <div className="flash-unit" aria-hidden="true"><i /><i /><i /></div>
              <div className="brand">POCKET CHEKI</div>
              <div className="counter">
                <span>{String(filmCount).padStart(2, "0")}</span>
                <label>FILM</label>
              </div>
            </div>
            <div className="face">
              <div className="mirror" aria-hidden="true" />
              <div className="cam-mid">
                <div className="lens-ring">
                  <div className="lens-glass">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className={facing === "user" ? "mirrored" : ""}
                      style={{ opacity: camState === "on" ? 1 : 0 }}
                    />
                    {camState !== "on" && (
                      <button className="lens-cta" onClick={() => startCamera(facing)}>
                        {camState === "loading" && "起動中…"}
                        {camState === "idle" && "タップしてカメラ起動"}
                        {camState === "err" && (
                          <>カメラを使えませんでした<br /><small>「アルバムから」で写真を選べます<br />（タップで再挑戦）</small></>
                        )}
                      </button>
                    )}
                    <div className="lens-flare" aria-hidden="true" />
                  </div>
                </div>
                <div className="side">
                  <button
                    className="shutter"
                    onClick={shoot}
                    disabled={!!slotPhoto}
                    aria-label="シャッターを切る"
                  />
                  <div className="shutter-label">SHUTTER</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="ctrl">
          <button className="btn" onClick={() => fileRef.current && fileRef.current.click()}>
            アルバムから
          </button>
          <button className="btn" onClick={flipCamera} disabled={camState !== "on"}>
            カメラ切替
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={onPickFile}
          style={{ display: "none" }}
        />
      </main>

      {/* 現像トレー */}
      <section className="tray">
        <div className="tray-hd">
          <span className="tray-t">現像トレー</span>
          <span className="tray-n">{photos.length}枚</span>
        </div>
        {developing && (
          <p className="hint">白い写真は、指でやさしくこすると早く浮かび上がります</p>
        )}
        {photos.length === 0 && !slotPhoto && (
          <p className="empty">まだ写真がありません。シャッターを押して、はじめての1枚をどうぞ。</p>
        )}
        <div className="grid">
          {photos.map((p) => (
            <button
              key={p.id}
              className="cell"
              onClick={() => { if (p.done) { setSel(p.id); setConfirmDel(false); } }}
              aria-label={p.done ? "写真をひらく" : "現像中の写真（こすって現像）"}
            >
              <span className="cellin" style={{ transform: `rotate(${p.rot}deg)` }}>
                <Print
                  photo={p}
                  width={106}
                  regImg={mkReg(p.id, "img")}
                  regMilk={mkReg(p.id, "milk")}
                  onRub={rubOn(p.id)}
                  bottom={p.caption ? <span className="cap-txt">{p.caption}</span> : null}
                />
              </span>
            </button>
          ))}
        </div>
      </section>

      <footer className="ft">写真はこのアプリの中にだけ保存されます。「画像を保存」でプリントを書き出せます。</footer>

      {/* 拡大ビュー */}
      {selPhoto && (
        <div className="mback" onClick={() => { setSel(null); setConfirmDel(false); }}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label="写真の拡大表示" onClick={(e) => e.stopPropagation()}>
            <Print
              photo={selPhoto}
              width={bigW}
              regImg={mkReg(selPhoto.id, "img")}
              regMilk={mkReg(selPhoto.id, "milk")}
              bottom={
                <input
                  className="cap-in"
                  value={selPhoto.caption}
                  maxLength={16}
                  placeholder="ことばを書く"
                  onChange={(e) => onCaption(selPhoto, e.target.value)}
                  style={{ fontSize: Math.max(13, bigW * 0.082) }}
                />
              }
            />
            <div className="mrow">
              <button className="btn solid" onClick={() => downloadPhoto(selPhoto)}>画像を保存</button>
              <button
                className="btn warn"
                onClick={() => (confirmDel ? deletePhoto(selPhoto) : setConfirmDel(true))}
              >
                {confirmDel ? "ほんとうに削除する" : "削除"}
              </button>
              <button className="btn" onClick={() => { setSel(null); setConfirmDel(false); }}>とじる</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────── スタイル ─────────────── */
const CSS = `
:root{
  --paper:#F1E9DA; --paper-deep:#E7DCC6;
  --ink:#46392E; --ink-soft:rgba(70,57,46,.62);
  --blush-1:#F6C7D1; --blush-2:#EFB3C0; --blush-3:#E5A2B1;
  --cream:#FBF5E9; --film:#FEFCF5;
  --persimmon:#E4584A; --persimmon-deep:#C23E33;
  --milk-1:#E9EEE1; --milk-2:#D3D9CD;
}
html,body{margin:0;padding:0;}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
.ck-app{
  min-height:100vh; color:var(--ink);
  font-family:'Zen Maru Gothic','Hiragino Maru Gothic ProN','ヒラギノ丸ゴ ProN W4','Yu Gothic UI',sans-serif;
  background:
    radial-gradient(1100px 600px at 50% -10%, #F8F2E6 0%, rgba(248,242,230,0) 60%),
    radial-gradient(900px 700px at 85% 105%, #ECDFC9 0%, rgba(236,223,201,0) 55%),
    var(--paper);
  position:relative; overflow-x:hidden;
}
.ck-app::before{
  content:""; position:fixed; inset:0; pointer-events:none; z-index:0;
  background-image:url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2"/><feColorMatrix type="saturate" values="0"/></filter><rect width="180" height="180" filter="url(%23n)" opacity="0.05"/></svg>');
}
.ck-app>*{position:relative; z-index:1;}
button{font-family:inherit;}
button:focus-visible{outline:3px solid rgba(228,88,74,.55); outline-offset:3px; border-radius:14px;}

/* ── ヘッダー ── */
.hd{ text-align:center; padding:30px 16px 0; position:relative; }
.logo{ margin:0; font-weight:900; font-size:24px; letter-spacing:.32em; text-indent:.32em; }
.logo-en{ margin:6px 0 0; font-size:9.5px; letter-spacing:.42em; text-indent:.42em; color:var(--ink-soft); font-weight:700; }
.snd{
  position:absolute; top:26px; right:16px;
  border:1.5px solid rgba(70,57,46,.25); background:rgba(251,245,233,.7);
  color:var(--ink); border-radius:999px; padding:5px 12px; font-size:11px; font-weight:700; cursor:pointer;
}

/* ── ステージ ── */
.stage{ display:flex; flex-direction:column; align-items:center; padding:0 16px; }
.cam-wrap{ position:relative; margin-top:244px; }

/* 排出ゾーン（スリットの位置で写真をクリップ） */
.eject-zone{
  position:absolute; bottom:calc(100% - 28px); left:50%; transform:translateX(-50%);
  width:220px; height:262px; overflow:hidden; z-index:5; pointer-events:none;
}
.eject-zone>*{ pointer-events:auto; }
.ghost{
  position:absolute; bottom:12px; left:50%; transform:translateX(-50%);
  border:2px dashed rgba(70,57,46,.28); border-radius:9px;
  padding:7px 14px; font-size:11px; color:rgba(70,57,46,.5); white-space:nowrap; font-weight:700;
}
.take-chip{
  position:absolute; top:6px; left:50%; transform:translateX(-50%);
  background:var(--ink); color:var(--cream); font-size:11px; font-weight:700;
  padding:6px 13px; border-radius:999px; white-space:nowrap; z-index:6;
  animation:chipBob 1.6s ease-in-out infinite;
}
@keyframes chipBob{ 0%,100%{transform:translate(-50%,0)} 50%{transform:translate(-50%,-4px)} }
.slot-pop{
  position:absolute; left:50%; bottom:0; border:0; background:none; padding:0; cursor:pointer;
  transform:translate(-50%,3.5%);
  animation:ejectUp 1.9s cubic-bezier(.22,.68,.32,1) both, bobble 3.6s ease-in-out 2.1s infinite;
}
@keyframes ejectUp{
  0%{ transform:translate(-50%,104%); }
  80%{ transform:translate(-50%,1.5%); }
  90%{ transform:translate(-50%,5%); }
  100%{ transform:translate(-50%,3.5%); }
}
@keyframes bobble{ 0%,100%{transform:translate(-50%,3.5%)} 50%{transform:translate(-50%,1.8%)} }

/* ── カメラ本体 ── */
.cam{
  position:relative; width:min(92vw,400px);
  border-radius:36px; padding:30px 22px 26px;
  background:linear-gradient(180deg,var(--blush-1) 0%,var(--blush-2) 58%,var(--blush-3) 100%);
  box-shadow:
    0 34px 54px -30px rgba(70,40,40,.55),
    0 5px 12px rgba(120,70,80,.18),
    inset 0 2px 2px rgba(255,255,255,.7),
    inset 0 -12px 20px rgba(160,90,105,.28);
}
.cam.deny{ animation:shakeNo .38s ease; }
@keyframes shakeNo{ 0%,100%{transform:rotate(0)} 25%{transform:rotate(-1.3deg)} 65%{transform:rotate(1.3deg)} }
.slit{
  position:absolute; top:15px; left:50%; transform:translateX(-50%);
  width:60%; height:9px; border-radius:9px;
  background:linear-gradient(180deg,#241c18,#3a2f29);
  box-shadow:inset 0 2px 3px rgba(0,0,0,.85), 0 1px 0 rgba(255,255,255,.55);
}
.cam-top{ display:flex; align-items:center; justify-content:space-between; gap:12px; margin-top:8px; }
.flash-unit{
  width:62px; height:32px; border-radius:9px; display:flex; align-items:stretch; gap:4px; padding:5px 7px;
  background:linear-gradient(180deg,#f4f1ea,#cfc9bd);
  box-shadow:inset 0 1px 2px rgba(255,255,255,.9), inset 0 -2px 3px rgba(80,70,55,.35), 0 1px 2px rgba(120,70,80,.25);
}
.flash-unit i{ flex:1; border-radius:3px; background:linear-gradient(180deg,#fffdf6,#d8d2c5); box-shadow:inset 0 -1px 2px rgba(90,80,60,.4); }
.brand{
  font-size:10px; font-weight:900; letter-spacing:.3em; text-indent:.3em;
  color:rgba(120,60,75,.85); text-shadow:0 1px 0 rgba(255,255,255,.65);
}
.counter{
  width:48px; text-align:center; background:linear-gradient(180deg,#2a211c,#403229);
  border-radius:9px; padding:4px 0 5px;
  box-shadow:inset 0 2px 4px rgba(0,0,0,.75), 0 1px 0 rgba(255,255,255,.5);
}
.counter span{ display:block; font-family:'Courier New',monospace; font-weight:700; font-size:15px; color:#FBE9CE; line-height:1; }
.counter label{ display:block; font-size:6.5px; letter-spacing:.3em; text-indent:.3em; color:rgba(251,233,206,.55); margin-top:2px; }
.face{
  position:relative; margin-top:16px; border-radius:26px; padding:18px;
  background:linear-gradient(180deg,#FCF7EC,#F3EBD7);
  box-shadow:inset 0 2px 4px rgba(255,255,255,.85), inset 0 -4px 8px rgba(120,90,60,.16), 0 2px 5px rgba(120,70,80,.22);
}
.mirror{
  position:absolute; top:14px; left:16px; width:17px; height:17px; border-radius:5px;
  background:radial-gradient(circle at 32% 28%, #fefefe, #b9c2cc 55%, #828b96);
  box-shadow:inset 0 -1px 2px rgba(0,0,0,.35), 0 1px 1px rgba(255,255,255,.7);
}
.cam-mid{ display:flex; align-items:center; justify-content:center; gap:20px; }
.lens-ring{
  width:176px; height:176px; border-radius:50%; padding:13px; flex:none;
  background:conic-gradient(from 210deg,#d9d4cc,#ffffff,#b3ada3,#efece6,#c9c3ba,#ffffff,#d9d4cc);
  box-shadow:0 10px 18px -7px rgba(70,57,46,.5), inset 0 -3px 6px rgba(0,0,0,.2), inset 0 2px 3px rgba(255,255,255,.9);
}
.lens-glass{
  position:relative; width:100%; height:100%; border-radius:50%; overflow:hidden;
  background:radial-gradient(circle at 35% 30%, #2c3340 0%, #14171d 55%, #0a0c10 100%);
  box-shadow:inset 0 0 0 4px rgba(0,0,0,.55), inset 0 6px 14px rgba(0,0,0,.6);
}
.lens-glass video{
  position:absolute; inset:0; width:100%; height:100%; object-fit:cover; transition:opacity .35s;
}
.lens-glass video.mirrored{ transform:scaleX(-1); }
.lens-cta{
  position:absolute; inset:0; border:0; cursor:pointer;
  background:rgba(10,12,16,.55); color:var(--cream);
  font-weight:700; font-size:12.5px; line-height:1.7; padding:14px; border-radius:50%;
}
.lens-cta small{ font-weight:500; font-size:10px; opacity:.85; }
.lens-flare{
  position:absolute; inset:0; pointer-events:none; border-radius:50%;
  background:
    radial-gradient(closest-side at 30% 24%, rgba(255,255,255,.45), transparent 42%),
    radial-gradient(closest-side at 68% 72%, rgba(150,170,255,.22), transparent 34%);
}
.side{ display:flex; flex-direction:column; align-items:center; gap:7px; }
.shutter{
  width:72px; height:72px; border-radius:50%; border:0; cursor:pointer;
  background:radial-gradient(circle at 32% 28%, #F4796C, var(--persimmon) 55%, var(--persimmon-deep));
  box-shadow:0 6px 0 #A93428, 0 14px 18px -6px rgba(170,40,30,.5), inset 0 2px 3px rgba(255,255,255,.5);
  transition:transform .07s, box-shadow .07s, filter .2s;
}
.shutter:active:not(:disabled){ transform:translateY(5px); box-shadow:0 1px 0 #A93428, 0 6px 10px -5px rgba(170,40,30,.5), inset 0 2px 3px rgba(255,255,255,.5); }
.shutter:disabled{ cursor:not-allowed; filter:grayscale(.55) brightness(1.06); box-shadow:0 5px 0 #b3a497, inset 0 2px 3px rgba(255,255,255,.5); }
.shutter-label{ font-size:7.5px; letter-spacing:.34em; text-indent:.34em; color:rgba(120,60,75,.7); font-weight:900; }

/* ── 操作ボタン ── */
.ctrl{ display:flex; gap:10px; margin-top:18px; }
.btn{
  border:1.5px solid rgba(70,57,46,.25); background:var(--cream); color:var(--ink);
  border-radius:999px; padding:10px 18px; font-size:13px; font-weight:700; cursor:pointer;
  box-shadow:0 3px 0 rgba(70,57,46,.16);
  transition:transform .07s, box-shadow .07s;
}
.btn:active:not(:disabled){ transform:translateY(2px); box-shadow:0 1px 0 rgba(70,57,46,.16); }
.btn:disabled{ opacity:.45; cursor:not-allowed; }
.btn.solid{ background:var(--ink); color:var(--cream); border-color:var(--ink); box-shadow:0 3px 0 rgba(40,30,22,.5); }
.btn.warn{ color:var(--persimmon-deep); border-color:rgba(194,62,51,.5); }

/* ── プリント ── */
.film{
  position:relative; flex:none; border-radius:4px;
  background:linear-gradient(180deg,#FFFEFA,var(--film) 40%,#FAF4E6);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.9), 0 12px 22px -12px rgba(70,57,46,.5), 0 2px 6px rgba(70,57,46,.16);
}
.ph{
  position:absolute; left:7.4%; top:7%; width:85.2%; height:72.1%;
  background:#0b0b0c; overflow:hidden; cursor:grab; touch-action:pan-y;
}
.ph img{
  position:absolute; inset:0; width:100%; height:100%; object-fit:cover; display:block;
  user-select:none; -webkit-user-drag:none;
}
.milk{ position:absolute; inset:0; background:linear-gradient(160deg,var(--milk-1) 0%,#DDE3D5 55%,var(--milk-2) 100%); }
.sheen{
  position:absolute; inset:0; pointer-events:none; mix-blend-mode:screen;
  background:linear-gradient(115deg, rgba(255,255,255,.22) 0%, rgba(255,255,255,0) 28%, rgba(255,255,255,0) 70%, rgba(255,255,255,.1) 100%);
}
.fbottom{
  position:absolute; left:7.4%; right:7.4%; top:79.1%; bottom:3%;
  display:flex; align-items:center; justify-content:center; overflow:hidden;
}
.cap-txt, .cap-in{
  font-family:'Klee One','Hiragino Maru Gothic ProN','ヒラギノ丸ゴ ProN W4',sans-serif;
  color:#4c4337; transform:rotate(-1deg);
}
.cap-txt{ white-space:nowrap; }
.cap-in{
  width:100%; border:0; background:transparent; text-align:center; outline:none;
  border-bottom:1.5px dashed rgba(76,67,55,0); padding:2px 4px;
}
.cap-in:focus{ border-bottom-color:rgba(76,67,55,.35); }
.cap-in::placeholder{ color:rgba(76,67,55,.32); }

/* ── 現像トレー ── */
.tray{ max-width:560px; margin:42px auto 0; padding:0 18px; }
.tray-hd{ display:flex; align-items:baseline; gap:10px; border-bottom:2px dashed rgba(70,57,46,.2); padding-bottom:9px; }
.tray-t{ font-weight:900; font-size:14px; letter-spacing:.22em; }
.tray-t::before{
  content:""; display:inline-block; width:10px; height:10px; border-radius:3px;
  background:linear-gradient(180deg,var(--blush-1),var(--blush-3)); margin-right:9px;
  box-shadow:0 1px 2px rgba(120,70,80,.4);
}
.tray-n{ font-size:11.5px; color:var(--ink-soft); font-weight:700; }
.hint, .empty{ text-align:center; font-size:12px; color:var(--ink-soft); margin:16px 6px 2px; line-height:1.9; }
.grid{ display:flex; flex-wrap:wrap; justify-content:center; gap:22px 16px; padding:22px 4px 12px; }
.cell{ border:0; background:none; padding:0; cursor:pointer; animation:popIn .5s cubic-bezier(.34,1.56,.64,1) both; }
.cellin{ display:block; transition:transform .18s; }
.cell:hover .cellin{ transform:rotate(0deg) translateY(-3px) !important; }
@keyframes popIn{ from{ transform:scale(.55); opacity:0; } to{ transform:scale(1); opacity:1; } }

.ft{ text-align:center; font-size:11px; color:rgba(70,57,46,.48); margin:30px 20px 46px; line-height:1.9; }

/* ── フラッシュ ── */
.flashfx{
  position:fixed; inset:0; z-index:90; pointer-events:none;
  background:radial-gradient(circle at 50% 38%, #fff 0%, #fff 38%, rgba(255,255,255,.92) 60%, rgba(255,255,255,.75) 100%);
  animation:flashA .3s ease-out both;
}
@keyframes flashA{ 0%{opacity:0} 12%{opacity:1} 100%{opacity:0} }

/* ── 拡大ビュー ── */
.mback{
  position:fixed; inset:0; z-index:60; padding:20px;
  background:rgba(56,44,36,.46); backdrop-filter:blur(3px);
  display:flex; align-items:center; justify-content:center;
}
.sheet{
  background:linear-gradient(180deg,#F8F0E0,#F0E5CE);
  border-radius:24px; padding:28px 24px 22px;
  box-shadow:0 40px 80px -30px rgba(40,28,18,.65);
  display:flex; flex-direction:column; align-items:center; gap:18px; max-width:94vw;
}
.sheet .film{ transform:rotate(-1.2deg); }
.mrow{ display:flex; gap:9px; flex-wrap:wrap; justify-content:center; }

@media (max-width:380px){
  .lens-ring{ width:148px; height:148px; }
  .shutter{ width:64px; height:64px; }
  .cam-wrap{ margin-top:232px; }
}
@media (prefers-reduced-motion:reduce){
  .slot-pop, .cell, .take-chip{ animation:none !important; }
  .flashfx{ display:none; }
}
`;
