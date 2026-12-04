/*!
 * Alien Preloader
 * Підключення: <script src="preloader.js"></script> — першим рядком у <head>.
 * Налаштування (необов'язково), ДО підключення скрипта:
 *   <script>window.ALIEN_PRELOADER = { minTime: 0 };</script>
 */
(function () {
  var cfg = Object.assign(
    {
      text: "created by alien", // напис (літери: A B C D E I L N R T Y)
      bg: "#f4f5f8",            // фон (як на сайті)
      ink: "#0a0a0a",           // колір напису
      minTime: 0,               // мінімум мс показу (0 = рівно стільки, скільки триває анімація)
      maxTime: 8000,            // максимум мс
      zoomSite: true,           // сайт плавно "наїжджає" під час розкриття
      waitImages: false,        // true = чекати, поки завантажаться всі картинки
      hold: 500,                // пауза в мс: готовий напис стоїть, щоб його прочитали
      speed: 0.7                // швидкість анімації: менше = повільніше (0.5 — удвічі повільніше), 1 = базова, 2 = удвічі швидше
    },
    window.ALIEN_PRELOADER || {}
  );

  var ease = "cubic-bezier(.76,0,.24,1)";
  var K = 1 / (cfg.speed || 1);                          // множник часу
  function T(sec) { return (sec * K).toFixed(3) + "s"; } // тривалість у CSS

  // Широкий геометричний шрифт у стилі логотипа ALIEN.
  // Кожна літера: [ширина, svg]. Висота 100, товщина штриха ~23.
  // F = залита фігура, S = лінія зі штрихом 23.
  function F(d) { return '<path d="' + d + '"/>'; }
  function S(d) { return '<path class="s" d="' + d + '"/>'; }
  var G = {
    A: [150, '<path fill-rule="evenodd" d="M0 100 52 0h46l52 100h-27l-10-20H37l-10 20ZM48 58h54L75 7Z"/>'],
    B: [120, S("M11.5 0V100M0 11.5H84A19.25 19.25 0 0 1 84 50H0M84 50H88A19.25 19.25 0 0 1 88 88.5H0")],
    C: [115, S("M115 11.5H42A30.5 30.5 0 0 0 11.5 42V58A30.5 30.5 0 0 0 42 88.5H115")],
    D: [120, S("M11.5 0V100M0 11.5H78A30.5 30.5 0 0 1 108.5 42V58A30.5 30.5 0 0 1 78 88.5H0")],
    E: [115, F("M0 0h115v22H24v17h86v22H24v17h91v22H0Z")],
    I: [24,  F("M0 0h24v100H0Z")],
    L: [110, F("M0 0h24v78h86v22H0Z")],
    N: [120, F("M0 0h26l70 64V0h24v100H94L24 36v64H0Z")],
    R: [118, S("M11.5 0V100M0 11.5H83A23.25 23.25 0 0 1 83 58H0") + F("M62 62h28l28 38H90Z")],
    T: [115, F("M0 0h115v22H69.5v78h-24V22H0Z")],
    Y: [130, F("M0 0h28l37 40 37-40h28L77 56v44H53V56Z")]
  };
  var GAP = 14;

  var li = 0; // наскрізний номер літери для затримки анімації
  function word(w) {
    var x = 0, out = "";
    w.toUpperCase().split("").forEach(function (ch) {
      var g = G[ch];
      if (!g) return;
      // парні літери летять знизу, непарні — згори
      var y = li % 2 ? -125 : 125;
      out += '<g transform="translate(' + x + ' 0)"><g class="ap-ch" style="--d:' + T(0.03 + li++ * 0.015) + ";--y:" + y + 'px">' + g[1] + "</g></g>";
      x += g[0] + GAP;
    });
    x -= GAP;
    return '<svg viewBox="0 0 ' + x + ' 100" style="aspect-ratio:' + x + '/100" aria-hidden="true">' + out + "</svg>";
  }

  var line = cfg.text.split(/\s+/).filter(Boolean).map(function (w) {
    return '<span class="ap-word' + (/alien/i.test(w) ? " ap-brand" : "") + '">' + word(w) + "</span>";
  }).join("");
  var total = (0.03 + li * 0.015 + 0.38) * K; // коли остання літера стала на місце
  var brandAt = total - 0.15 * K;        // коли на ALIEN наїжджає чорна плашка

  var out = "cubic-bezier(.22,1,.36,1)";
  // Висота напису: на весь екран телефону, але не більше 56px
  var H = "min(calc((100vw - 32px) / 20), 56px)";
  var css =
    "#alien-preloader{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:0 16px;background:" + cfg.bg + ";clip-path:inset(0 0 0 0);transition:clip-path " + T(.42) + " cubic-bezier(.3,.75,.2,1)}" +
    "#alien-preloader .ap-inner{--h:" + H + ";display:flex;flex-direction:column;align-items:stretch}" +
    "#alien-preloader .ap-line{display:flex;gap:calc(var(--h) * .55)}" +
    "#alien-preloader svg{display:block;height:var(--h);width:auto;overflow:hidden;fill:" + cfg.ink + "}" +
    "#alien-preloader svg .s{fill:none;stroke:" + cfg.ink + ";stroke-width:23}" +
    // поява: літери вилітають знизу/згори, витягнуті від швидкості, з пружинним доскоком
    "#alien-preloader .ap-ch{transform-box:fill-box;transform-origin:50% 50%;transform:translateY(var(--y));animation:ap-in " + T(.38) + " " + out + " var(--d) both}" +
    // після збирання — короткий «удар» усього напису
    "#alien-preloader .ap-line{animation:ap-punch " + T(.3) + " " + out + " " + (brandAt + 0.05 * K).toFixed(3) + "s both}" +
    // бренд-момент: чорна плашка за ALIEN, слово стає білим
    "#alien-preloader .ap-word{position:relative;display:block}" +
    "#alien-preloader .ap-brand{margin-left:calc(var(--h) * .35)}" +
    "#alien-preloader .ap-brand::before{content:'';position:absolute;inset:calc(var(--h) * -.38) calc(var(--h) * -.55);border-radius:999px;background:" + cfg.ink + ";transform:scaleX(0);transform-origin:left;animation:ap-wipe " + T(.28) + " " + out + " " + brandAt.toFixed(3) + "s both}" +
    "#alien-preloader .ap-brand svg{position:relative;animation:ap-white .01s linear " + (brandAt + 0.08 * K).toFixed(3) + "s both}" +
    "#alien-preloader.ap-out .ap-brand::before{animation:ap-unwipe " + T(.2) + " cubic-bezier(.4,0,1,1) both}" +
    // розкриття: екран стискається до лінії по центру
    "#alien-preloader.ap-hide{transform:none;clip-path:inset(50% 0 50% 0)}" +
    "html.ap-zoom body{animation:ap-zoom " + T(.8) + " " + out + " both}" +
    // зникнення: літери розлітаються в протилежний бік
    "#alien-preloader.ap-out .ap-ch{animation:ap-leave " + T(.24) + " cubic-bezier(.4,0,1,1) calc(var(--d) * .15) both}" +
    "@keyframes ap-in{0%{transform:translateY(var(--y)) scaleY(1.6)}60%{transform:translateY(calc(var(--y) * -.07)) scaleY(.92)}80%{transform:translateY(calc(var(--y) * .02)) scaleY(1.02)}100%{transform:none}}" +
    "@keyframes ap-leave{from{transform:none}to{transform:translateY(calc(var(--y) * -1)) scaleY(1.6)}}" +
    "@keyframes ap-wipe{to{transform:none}}" +
    "@keyframes ap-unwipe{from{transform:none;transform-origin:right}to{transform:scaleX(0);transform-origin:right}}" +
    "@keyframes ap-white{to{fill:" + cfg.bg + "}}" +
    "@keyframes ap-zoom{from{transform:scale(1.08);filter:blur(6px)}to{transform:none;filter:none}}" +
    "@keyframes ap-punch{0%,100%{transform:none}35%{transform:scale(1.045)}}" +
    "@media (prefers-reduced-motion:reduce){#alien-preloader,#alien-preloader *{animation:none!important;transition:opacity .3s!important}#alien-preloader .ap-ch,#alien-preloader .ap-line{transform:none}#alien-preloader .ap-brand::before{transform:none}#alien-preloader .ap-brand svg{fill:" + cfg.bg + "}html.ap-zoom body{animation:none!important}#alien-preloader.ap-hide{transform:none;opacity:0}}" +
    "html.ap-lock,html.ap-lock body{overflow:hidden!important}";

  var start = Date.now();
  var root, done = false;

  function mount() {
    if (document.getElementById("alien-preloader")) return;
    var style = document.createElement("style");
    style.textContent = css;
    (document.head || document.documentElement).appendChild(style);

    root = document.createElement("div");
    root.id = "alien-preloader";
    root.setAttribute("role", "status");
    root.setAttribute("aria-label", cfg.text);
    root.innerHTML =
      '<div class="ap-inner">' +
        '<div class="ap-line">' + line + "</div>" +
      "</div>";
    (document.body || document.documentElement).appendChild(root);
    document.documentElement.classList.add("ap-lock");
  }

  function finish() {
    if (done) return;
    done = true;
    // плашка доїхала за ALIEN -> пауза hold, щоб прочитали -> зникнення
    var wait = Math.max(0, Math.max(cfg.minTime, (brandAt + 0.28 * K) * 1000 + cfg.hold) - (Date.now() - start));
    setTimeout(function () {
      if (!root) return;
      var html = document.documentElement;
      root.classList.add("ap-out", "ap-hide"); // літери розлітаються + екран розкривається одночасно
      html.classList.remove("ap-lock");
      if (cfg.zoomSite) html.classList.add("ap-zoom");
      setTimeout(function () { root.remove(); }, 500 * K);
      setTimeout(function () { html.classList.remove("ap-zoom"); }, 850 * K);
    }, wait);
  }

  mount();

  // Чекаємо тільки HTML сторінки, не картинки — вони довантажаться вже на відкритому сайті.
  // Якщо треба чекати всі картинки: window.ALIEN_PRELOADER = { waitImages: true }
  if (cfg.waitImages) {
    if (document.readyState === "complete") finish();
    else window.addEventListener("load", finish);
  } else {
    if (document.readyState !== "loading") finish();
    else document.addEventListener("DOMContentLoaded", finish);
  }
  setTimeout(finish, cfg.maxTime);

  // Можна закрити вручну: window.alienPreloaderDone()
  window.alienPreloaderDone = finish;
})();
