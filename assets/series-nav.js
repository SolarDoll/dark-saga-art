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
   Видимость видов переключает CSS по [data-view]; JS меняет только атрибут.
   Отступ под липкую шапку задаётся в CSS (scroll-margin-top), JS высоты не меряет.

   Что делает:
     1. переключает вид: ссылка на .series-all → «все», на главу → «по сериям»;
     2. scroll-spy в виде «по сериям» — подсвечивает текущую главу (.on + aria-current);
     3. плавный переход по клику (+ обновляет #hash без прыжка);
     4. на узких экранах — плавающая кнопка «текущая серия ▾» и шторка
        со списком (список клонируется из оглавления → один источник).
   Подключать ПОСЛЕ app.js (defer): разметка к этому моменту уже отрисована.
   ============================================================ */
(function(){
  'use strict';
  var SPY_LINE = 0.35;   // доля высоты окна: глава «текущая», когда её верх выше этой линии

  function targetOf(a){ return document.getElementById(a.getAttribute('href').slice(1)); }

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
    var current = null;                                  // href активного пункта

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
      ui.label.textContent = a.querySelector('.snav-n').textContent;
      ui.pos.textContent = pos || '';
    }

    /* ---- 1. вид ---- */
    function view(){ return allLink ? root.getAttribute('data-view') : 'series'; }
    function setView(v){
      if(!allLink) return;
      root.setAttribute('data-view', v);
      if(v === 'all') setCurrent(allLink, allLink.querySelector('.snav-c').textContent);
      else spy();
    }

    /* ---- 2. scroll-spy (только в виде «по сериям») ---- */
    function spy(){
      if(view() !== 'series') return;
      var line = window.innerHeight*SPY_LINE, act = 0;
      for(var i=0;i<chapters.length;i++){ if(chapters[i].el.getBoundingClientRect().top <= line) act = i; else break; }
      setCurrent(chapters[act].a, (act+1)+'/'+chapters.length);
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

    /* ---- 4. мобильная шторка ---- */
    function openSheet(){
      ui.sheet.hidden = false; ui.fab.setAttribute('aria-expanded','true');
      document.documentElement.classList.add('snav-lock');
      var on = ui.sheet.querySelector('a.on'); if(on) on.scrollIntoView({block:'center'});
      ui.close.focus({preventScroll:true});
    }
    function closeSheet(){
      if(ui.sheet.hidden) return;
      ui.sheet.hidden = true; ui.fab.setAttribute('aria-expanded','false');
      document.documentElement.classList.remove('snav-lock');
    }
    ui.fab.addEventListener('click', openSheet);
    ui.sheet.addEventListener('click', function(e){ if(e.target.closest('[data-snav-close]')){ closeSheet(); ui.fab.focus(); } });
    document.addEventListener('keydown', function(e){ if(e.key==='Escape' && !ui.sheet.hidden){ closeSheet(); ui.fab.focus(); } });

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
    fab.innerHTML = '<span class="snav-fab-n"></span><span class="snav-fab-p"></span>'+
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

    var sheet = document.createElement('div');
    sheet.className = 'snav-sheet'; sheet.hidden = true;
    sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true'); sheet.setAttribute('aria-label', title);
    var list = root.querySelector('.snav-list').cloneNode(true);
    list.removeAttribute('id');
    sheet.innerHTML = '<div class="snav-sheet-bk" data-snav-close></div>'+
      '<div class="snav-sheet-p"><div class="snav-sheet-h"><span>'+title+'</span>'+
      '<button type="button" class="snav-sheet-x" data-snav-close aria-label="Close">✕</button></div></div>';
    sheet.querySelector('.snav-sheet-p').appendChild(list);

    document.body.appendChild(fab);
    document.body.appendChild(sheet);
    return {
      fab:fab, sheet:sheet, close:sheet.querySelector('.snav-sheet-x'),
      label:fab.querySelector('.snav-fab-n'), pos:fab.querySelector('.snav-fab-p'),
      links:[].slice.call(list.querySelectorAll('a'))
    };
  }

  function boot(){ [].forEach.call(document.querySelectorAll('[data-series-nav]'), init); }
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
