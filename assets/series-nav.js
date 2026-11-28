/* ============================================================
   DARK SAGA ART — навигация по сериям (поведение, без данных).
   Разметку (вид «все» + главы + оглавление) рендерит app.js → renderSeries().
   Этот модуль только «оживляет» её и ничего не знает о DSA.

   Контракт разметки:
     [data-series-nav][data-view="all|series"]  — корень; data-view = вид по умолчанию
       .snav a[href="#…"]                       — ссылки оглавления (настоящие якоря:
                                                  работают без JS и дают deep-link)
       .series-all#series-all                   — вид «все работы» (необязателен)
       .series-chapters > section.series#…      — главы
       [data-snav-avail]                        — тумблер «Available only» (необязателен);
                                                  карточки/главы/пункты помечены data-avail
       [data-snav-open]                         — любая кнопка, открывающая шторку серий
       [data-snav-label] / [data-snav-pos]      — куда писать текущую серию / «6/15»
   Видимость видов и фильтра переключает CSS по [data-view] / [data-only-avail];
   JS меняет только атрибуты (фильтр ставится и на корень, и на шторку — она вне корня).
   Отступ под липкую шапку задаётся в CSS (scroll-margin-top), JS высоты не меряет.

   Что делает:
     1. переключает вид: ссылка на .series-all → «все», на главу → «по сериям»;
     2. scroll-spy в виде «по сериям» — подсвечивает текущую главу (.on + aria-current);
     3. плавный переход по клику (+ обновляет #hash без прыжка);
     4. фильтр «Available only» (скрывает купленных и пустые серии);
     5. на узких экранах — плавающая кнопка «текущая серия ▾» и шторка
        со списком (список клонируется из оглавления → один источник).
   Подключать ПОСЛЕ app.js (defer): разметка к этому моменту уже отрисована.
   ============================================================ */
(function(){
  'use strict';
  var SPY_LINE = 0.35;   // доля высоты окна: глава «текущая», когда её верх выше этой линии

  function targetOf(a){ return document.getElementById(a.getAttribute('href').slice(1)); }
  function isShown(el){ return el.offsetParent !== null; }   // display:none (вид/фильтр) → null

  function init(root){
    var links = [].slice.call(root.querySelectorAll('.snav a[href^="#"]'));
    var allLink = null, chapters = [];
    links.forEach(function(a){
      var el = targetOf(a); if(!el) return;
      if(el.classList.contains('series-all')) allLink = a;
      else if(el.classList.contains('series')) chapters.push({a:a, el:el});
    });
    if(!chapters.length) return;

    var ui = buildMobileUI(root);
    // плавающая кнопка — лишь одна из «открывашек»/подписей; остальные — в разметке корня
    var openers = [ui.fab].concat([].slice.call(root.querySelectorAll('[data-snav-open]')));
    var labels  = [ui.label].concat([].slice.call(root.querySelectorAll('[data-snav-label]')));
    var posEls  = [ui.pos].concat([].slice.call(root.querySelectorAll('[data-snav-pos]')));
    var lastOpener = ui.fab;
    var current = null;                                  // href активного пункта
    var onlyAvail = false;

    /* ---- подсветка активного пункта (оглавление + шторка + кнопка) ---- */
    function setCurrent(a, pos){
      var href = a.getAttribute('href');
      if(href === current) return;
      current = href;
      [links, ui.links].forEach(function(list){
        list.forEach(function(l){
          var on = l.getAttribute('href') === href;
          l.classList.toggle('on', on);
          if(on) l.setAttribute('aria-current','true'); else l.removeAttribute('aria-current');
        });
      });
      var name = a.querySelector('.snav-n').textContent;
      labels.forEach(function(el){ el.textContent = name; });
      posEls.forEach(function(el){ el.textContent = pos || ''; });
    }

    function countOf(a){ var c = a.querySelector(onlyAvail ? '.snav-c-av' : '.snav-c-all') || a.querySelector('.snav-c'); return c ? c.textContent : ''; }

    /* ---- 1. вид ---- */
    function view(){ return allLink ? root.getAttribute('data-view') : 'series'; }
    function setView(v){
      if(!allLink) return;
      root.setAttribute('data-view', v);
      if(v === 'all') setCurrent(allLink, countOf(allLink));
      else spy();
    }

    /* ---- 2. scroll-spy (только в виде «по сериям») ---- */
    function spy(){
      if(view() !== 'series') return;
      var vis = chapters.filter(function(c){ return isShown(c.el); });   // фильтр мог скрыть главы
      if(!vis.length) return;
      var line = window.innerHeight*SPY_LINE, act = 0;
      for(var i=0;i<vis.length;i++){ if(vis[i].el.getBoundingClientRect().top <= line) act = i; else break; }
      setCurrent(vis[act].a, (act+1)+'/'+vis.length);
    }
    var ticking = false;
    addEventListener('scroll', function(){ if(!ticking){ ticking = true; requestAnimationFrame(function(){ ticking = false; spy(); }); } }, {passive:true});
    addEventListener('resize', spy);

    /* ---- 3. переход по клику (оглавление + шторка) ---- */
    function go(e){
      var a = e.target.closest('a[href^="#"]'); if(!a) return;
      var el = targetOf(a); if(!el) return;
      var isAll = el === (allLink && targetOf(allLink));
      if(!isAll && !el.classList.contains('series')) return;
      e.preventDefault();
      closeSheet();
      setView(isAll ? 'all' : 'series');               // сначала показать вид, потом скроллить
      el.scrollIntoView({behavior:'smooth', block:'start'});   // отступ = scroll-margin-top из CSS
      try{ history.replaceState(null,'', isAll ? location.pathname+location.search : a.getAttribute('href')); }catch(_){}
    }
    root.addEventListener('click', go);
    ui.sheet.addEventListener('click', go);

    /* стартовый вид: deep-link на главу (#series-raku) открывает «по сериям» */
    var startEl = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    setView(startEl && startEl.classList.contains('series') ? 'series' : view());
    spy();

    /* ---- 4. фильтр «Available only» ---- */
    var toggles = [].slice.call(root.querySelectorAll('[data-snav-avail]')).concat(ui.toggles);
    function setOnlyAvail(on){
      onlyAvail = on;
      [root, ui.sheet].forEach(function(el){ el.toggleAttribute('data-only-avail', on); });
      toggles.forEach(function(t){ t.setAttribute('aria-pressed', String(on)); });
      // сетка поменялась: в главах остаёмся на текущей серии (если она видна), иначе — к началу галереи
      var keep = view() === 'series' && current ? document.getElementById(current.slice(1)) : null;
      if(keep && isShown(keep)) keep.scrollIntoView({block:'start'});
      else if(root.getBoundingClientRect().top < 0) root.scrollIntoView({block:'start'});
      current = null; setView(view());                 // пересчитать подсветку и счётчик кнопки
    }
    toggles.forEach(function(t){ t.addEventListener('click', function(){ setOnlyAvail(!onlyAvail); }); });

    /* ---- 5. мобильная шторка ---- */
    function setExpanded(v){ openers.forEach(function(b){ b.setAttribute('aria-expanded', String(v)); }); }
    function openSheet(e){
      lastOpener = e && e.currentTarget || ui.fab;
      ui.sheet.hidden = false; setExpanded(true);
      document.documentElement.classList.add('snav-lock');
      var on = ui.sheet.querySelector('a.on'); if(on) on.scrollIntoView({block:'center'});
      ui.close.focus({preventScroll:true});
    }
    function closeSheet(){
      if(ui.sheet.hidden) return;
      ui.sheet.hidden = true; setExpanded(false);
      document.documentElement.classList.remove('snav-lock');
    }
    openers.forEach(function(b){ b.addEventListener('click', openSheet); });
    ui.sheet.addEventListener('click', function(e){ if(e.target.closest('[data-snav-close]')){ closeSheet(); lastOpener.focus(); } });
    document.addEventListener('keydown', function(e){ if(e.key==='Escape' && !ui.sheet.hidden){ closeSheet(); lastOpener.focus(); } });

    // кнопка видна только пока на экране сама галерея (не над обложкой и не в футере)
    if('IntersectionObserver' in window){
      new IntersectionObserver(function(es){ ui.fab.classList.toggle('in', es[0].isIntersecting); }).observe(root);
    } else { ui.fab.classList.add('in'); }
  }

  /* Плавающая кнопка + шторка. Список — клон оглавления (без дублирования данных). */
  function buildMobileUI(root){
    var title = root.getAttribute('data-series-title') || 'Series';
    var fab = document.createElement('button');
    fab.type = 'button'; fab.className = 'snav-fab';
    fab.setAttribute('aria-haspopup','dialog'); fab.setAttribute('aria-expanded','false');
    fab.innerHTML = '<span class="snav-fab-k">Series</span><span class="snav-fab-n"></span><span class="snav-fab-p"></span>'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

    var sheet = document.createElement('div');
    sheet.className = 'snav-sheet'; sheet.hidden = true;
    sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true'); sheet.setAttribute('aria-label', title);
    var list = root.querySelector('.snav-list').cloneNode(true);
    list.removeAttribute('id');
    sheet.innerHTML = '<div class="snav-sheet-bk" data-snav-close></div>'+
      '<div class="snav-sheet-p"><div class="snav-sheet-h"><span>'+title+'</span>'+
      '<button type="button" class="snav-sheet-x" data-snav-close aria-label="Close">✕</button></div></div>';
    var panel = sheet.querySelector('.snav-sheet-p');
    var toggle = root.querySelector('[data-snav-avail]');
    if(toggle) panel.appendChild(toggle.cloneNode(true));
    panel.appendChild(list);

    document.body.appendChild(fab);
    document.body.appendChild(sheet);
    return {
      fab:fab, sheet:sheet, close:sheet.querySelector('.snav-sheet-x'),
      label:fab.querySelector('.snav-fab-n'), pos:fab.querySelector('.snav-fab-p'),
      links:[].slice.call(list.querySelectorAll('a')),
      toggles:[].slice.call(panel.querySelectorAll('[data-snav-avail]'))
    };
  }

  function boot(){ [].forEach.call(document.querySelectorAll('[data-series-nav]'), init); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
