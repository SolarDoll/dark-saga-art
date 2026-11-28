/* ============================================================
   DARK SAGA ART — фильтр галереи по сериям (поведение, без данных).
   Разметку (заголовки + одна сетка + оглавление) рендерит app.js → renderSeries().
   Этот модуль только «оживляет» её и ничего не знает о DSA.

   Выбор серии и «Available only» — это ФИЛЬТР: карточки скрываются/показываются
   на месте, страница не прокручивается к якорям и ничего не анимирует.

   Контракт разметки:
     [data-series-nav]                          — корень
       .snav .snav-list a[href="#series-…"]     — пункты оглавления (#series-all = «все»)
       [data-series-head="series-…"]            — заголовок для каждого варианта выбора
       .series-grid .card[data-series][data-avail] — карточки (серия / доступна ли)
       .series-empty                            — текст «нечего показать» (необязателен)
       [data-snav-avail]                        — тумблер «Available only» (необязателен)
       [data-snav-open]                         — кнопка, открывающая шторку со списком серий
       [data-snav-label] / [data-snav-count]    — куда писать выбранную серию / число работ
   Состояние: выбранная серия → #hash (ссылку можно отправить), фильтр — только в сессии.
   Корень и шторка получают data-series / data-only-avail — для чисто визуальных правил в CSS.
   ============================================================ */
(function(){
  'use strict';
  var ALL = 'series-all';

  function $$(sel, ctx){ return [].slice.call((ctx || document).querySelectorAll(sel)); }
  function idOf(a){ return a.getAttribute('href').slice(1); }

  function init(root){
    var links = $$('.snav a[href^="#series-"]', root);
    if(!links.length) return;
    var sheet    = buildSheet(root);
    var navLinks = links.concat(sheet.links);              // оглавление + его клон в шторке
    var cards    = $$('.series-grid .card', root);
    var heads    = $$('[data-series-head]', root);
    var empty    = root.querySelector('.series-empty');
    var openers  = $$('[data-snav-open]', root);
    var labels   = $$('[data-snav-label]', root);
    var counts   = $$('[data-snav-count]', root);
    var toggles  = $$('[data-snav-avail]', root).concat(sheet.toggles);
    var known    = links.map(idOf);
    var state    = {series: ALL, onlyAvail: false};
    var lastOpener = null;

    /* ---- применить состояние к разметке (без прокрутки) ---- */
    function apply(){
      var shown = 0;
      cards.forEach(function(c){
        var ok = (state.series === ALL || c.getAttribute('data-series') === state.series) &&
                 (!state.onlyAvail || c.hasAttribute('data-avail'));
        c.hidden = !ok;
        if(ok) shown++;
      });
      heads.forEach(function(h){ h.hidden = h.getAttribute('data-series-head') !== state.series; });
      if(empty) empty.hidden = shown > 0;

      [root, sheet.el].forEach(function(el){
        el.setAttribute('data-series', state.series);
        el.toggleAttribute('data-only-avail', state.onlyAvail);
      });
      var name = '';
      navLinks.forEach(function(a){
        var on = idOf(a) === state.series;
        a.classList.toggle('on', on);
        if(on){ a.setAttribute('aria-current','true'); name = a.querySelector('.snav-n').textContent; }
        else a.removeAttribute('aria-current');
      });
      labels.forEach(function(el){ el.textContent = name; });
      counts.forEach(function(el){ el.textContent = shown; });
      toggles.forEach(function(t){ t.setAttribute('aria-pressed', String(state.onlyAvail)); });
    }

    /* Если пользователь уже внутри галереи, после смены фильтра её начало МГНОВЕННО ставится
       под липкую шапку (иначе он окажется посреди пустоты/в футере). Никакой анимации:
       behavior:'instant' перебивает html{scroll-behavior:smooth}. Отступ — scroll-margin-top из CSS. */
    function settle(){
      var margin = parseFloat(getComputedStyle(root).scrollMarginTop) || 0;
      if(root.getBoundingClientRect().top < margin) root.scrollIntoView({block:'start', behavior:'instant'});
    }

    function update(change){
      for(var k in change) state[k] = change[k];
      apply(); settle();
    }

    /* ---- выбор серии (оглавление + шторка) ---- */
    function pick(e){
      var a = e.target.closest('a[href^="#series-"]'); if(!a) return;
      e.preventDefault();                                  // фильтр, а не переход к якорю
      closeSheet();
      update({series: idOf(a)});
      try{ history.replaceState(null,'', state.series === ALL ? location.pathname+location.search : '#'+state.series); }catch(_){}
    }
    root.addEventListener('click', pick);
    sheet.el.addEventListener('click', pick);

    /* ---- «Available only» ---- */
    toggles.forEach(function(t){ t.addEventListener('click', function(){ update({onlyAvail: !state.onlyAvail}); }); });

    /* ---- шторка ---- */
    function setExpanded(v){ openers.forEach(function(b){ b.setAttribute('aria-expanded', String(v)); }); }
    function openSheet(e){
      lastOpener = e.currentTarget;
      sheet.el.hidden = false; setExpanded(true);
      document.documentElement.classList.add('snav-lock');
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

    /* старт: серия из ссылки (#series-raku) — сразу отфильтрованный вид, без прокрутки */
    var fromHash = location.hash.slice(1);
    if(known.indexOf(fromHash) >= 0) state.series = fromHash;
    apply();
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
