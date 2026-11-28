/* ============================================================
   DARK SAGA ART — навигация по сериям (поведение, без данных).
   Разметку (вид «все» + главы + оглавление) рендерит app.js → renderSeries().
   Этот модуль только «оживляет» её и ничего не знает о DSA.

   Контракт разметки:
     [data-series-nav][data-view="all|series"]  — корень; data-view = вид по умолчанию
       .snav .snav-list a[href="#…"]            — оглавление (настоящие якоря:
                                                  работают без JS и дают deep-link)
       .series-all#series-all                   — вид «все работы» (необязателен)
       .series-chapters > section.series#…      — главы
       [data-snav-avail]                        — тумблер «Available only» (необязателен);
                                                  карточки/главы/пункты помечены data-avail
       [data-snav-open]                         — кнопка, открывающая шторку со списком серий
       [data-snav-label] / [data-snav-pos]      — куда писать текущую серию / «6/15»
   Видимость видов и фильтра переключает CSS по [data-view] / [data-only-avail];
   JS меняет только атрибуты (фильтр ставится и на корень, и на шторку — она вне корня).
   Отступ под липкую шапку задаётся в CSS (scroll-margin-top), JS высоты не меряет.

   Что делает:
     1. переключает вид: ссылка на .series-all → «все», на главу → «по сериям»;
     2. scroll-spy в виде «по сериям» — подсвечивает текущую главу (.on + aria-current);
     3. плавный переход по клику (+ обновляет #hash без прыжка);
     4. фильтр «Available only» (скрывает купленных и пустые серии);
     5. шторка со списком серий (список клонируется из оглавления → один источник).
   Подключать ПОСЛЕ app.js (defer): разметка к этому моменту уже отрисована.
   ============================================================ */
(function(){
  'use strict';
  var SPY_LINE = 0.35;   // доля высоты окна: глава «текущая», когда её верх выше этой линии

  function $$(sel, ctx){ return [].slice.call((ctx || document).querySelectorAll(sel)); }
  function targetOf(a){ return document.getElementById(a.getAttribute('href').slice(1)); }
  function isShown(el){ return el.offsetParent !== null; }   // display:none (вид/фильтр) → null

  function init(root){
    var links = $$('.snav a[href^="#"]', root);
    var allLink = null, chapters = [];
    links.forEach(function(a){
      var el = targetOf(a); if(!el) return;
      if(el.classList.contains('series-all')) allLink = a;
      else if(el.classList.contains('series')) chapters.push({a:a, el:el});
    });
    if(!chapters.length) return;

    var sheet    = buildSheet(root);
    var navLinks = links.concat(sheet.links);              // оглавление + его клон в шторке
    var openers  = $$('[data-snav-open]', root);
    var labels   = $$('[data-snav-label]', root);
    var posEls   = $$('[data-snav-pos]', root);
    var toggles  = $$('[data-snav-avail]', root).concat(sheet.toggles);
    var current = null;                                    // href активного пункта
    var onlyAvail = false;
    var lastOpener = null;

    /* ---- подсветка активного пункта + подписи текущей серии ---- */
    function countOf(a){
      var c = a.querySelector(onlyAvail ? '.snav-c-av' : '.snav-c-all') || a.querySelector('.snav-c');
      return c ? c.textContent : '';
    }
    function setCurrent(a, pos){
      var href = a.getAttribute('href');
      if(href === current) return;
      current = href;
      navLinks.forEach(function(l){
        var on = l.getAttribute('href') === href;
        l.classList.toggle('on', on);
        if(on) l.setAttribute('aria-current','true'); else l.removeAttribute('aria-current');
      });
      var name = a.querySelector('.snav-n').textContent;
      labels.forEach(function(el){ el.textContent = name; });
      posEls.forEach(function(el){ el.textContent = pos || ''; });
    }

    /* ---- 1. вид ---- */
    function view(){ return allLink ? root.getAttribute('data-view') : 'series'; }
    function setView(v){
      if(allLink) root.setAttribute('data-view', v);
      if(v === 'all' && allLink) setCurrent(allLink, countOf(allLink));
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
      var isAll = !!allLink && el === targetOf(allLink);
      if(!isAll && !el.classList.contains('series')) return;
      e.preventDefault();
      closeSheet();
      setView(isAll ? 'all' : 'series');                   // сначала показать вид, потом скроллить
      el.scrollIntoView({behavior:'smooth', block:'start'});   // отступ = scroll-margin-top из CSS
      try{ history.replaceState(null,'', isAll ? location.pathname+location.search : a.getAttribute('href')); }catch(_){}
    }
    root.addEventListener('click', go);
    sheet.el.addEventListener('click', go);

    /* ---- 4. фильтр «Available only» ---- */
    function setOnlyAvail(on){
      onlyAvail = on;
      [root, sheet.el].forEach(function(el){ el.toggleAttribute('data-only-avail', on); });
      toggles.forEach(function(t){ t.setAttribute('aria-pressed', String(on)); });
      // сетка поменялась: в главах остаёмся на текущей серии (если она видна), иначе — к началу галереи
      var keep = view() === 'series' && current ? document.getElementById(current.slice(1)) : null;
      if(keep && isShown(keep)) keep.scrollIntoView({block:'start'});
      else if(root.getBoundingClientRect().top < 0) root.scrollIntoView({block:'start'});
      current = null; setView(view());                     // пересчитать подсветку и подписи
    }
    toggles.forEach(function(t){ t.addEventListener('click', function(){ setOnlyAvail(!onlyAvail); }); });

    /* ---- 5. шторка ---- */
    function setExpanded(v){ openers.forEach(function(b){ b.setAttribute('aria-expanded', String(v)); }); }
    function openSheet(e){
      lastOpener = e.currentTarget;
      sheet.el.hidden = false; setExpanded(true);
      document.documentElement.classList.add('snav-lock');
      var on = sheet.el.querySelector('a.on'); if(on) on.scrollIntoView({block:'center'});
      sheet.close.focus({preventScroll:true});
    }
    function closeSheet(){
      if(sheet.el.hidden) return;
      sheet.el.hidden = true; setExpanded(false);
      document.documentElement.classList.remove('snav-lock');
    }
    function dismiss(){ closeSheet(); if(lastOpener) lastOpener.focus({preventScroll:true}); }
    openers.forEach(function(b){ b.addEventListener('click', openSheet); });
    sheet.el.addEventListener('click', function(e){ if(e.target.closest('[data-snav-close]')) dismiss(); });
    document.addEventListener('keydown', function(e){ if(e.key==='Escape' && !sheet.el.hidden) dismiss(); });

    /* стартовый вид: deep-link на главу (#series-raku) открывает «по сериям» */
    var startEl = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    setView(startEl && startEl.classList.contains('series') ? 'series' : view());
  }

  /* Шторка: тумблер фильтра + список серий — клоны из оглавления (без дублирования данных). */
  function buildSheet(root){
    var title = root.getAttribute('data-series-title') || 'Series';
    var el = document.createElement('div');
    el.className = 'snav-sheet'; el.hidden = true;
    el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label', title);
    el.innerHTML = '<div class="snav-sheet-bk" data-snav-close></div>'+
      '<div class="snav-sheet-p"><div class="snav-sheet-h"><span>'+title+'</span>'+
      '<button type="button" class="snav-sheet-x" data-snav-close aria-label="Close">✕</button></div></div>';
    var panel = el.querySelector('.snav-sheet-p');
    var toggle = root.querySelector('.snav [data-snav-avail]');
    if(toggle) panel.appendChild(toggle.cloneNode(true));
    var list = root.querySelector('.snav-list').cloneNode(true);
    list.removeAttribute('id');
    panel.appendChild(list);
    document.body.appendChild(el);
    return {
      el:el, close:el.querySelector('.snav-sheet-x'),
      links:$$('a', list), toggles:$$('[data-snav-avail]', panel)
    };
  }

  function boot(){ $$('[data-series-nav]').forEach(init); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
