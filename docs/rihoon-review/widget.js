(() => {
  'use strict';
  const script = document.currentScript;
  if (!script?.src) return;
  const base = new URL('.', script.src);
  const version = new URL(script.src).searchParams.get('v');
  const asset = file => { const url=new URL(file,base); if(version)url.searchParams.set('v',version); return url; };
  const mount = document.getElementById('rihoon-review');
  if (!mount) return;
  const explicitGroup = mount.dataset.group || '';
  const auto = !explicitGroup && mount.hasAttribute('data-product-no');
  if (!auto && !/^[a-z0-9-]+$/.test(explicitGroup)) return;
  const style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = asset('widget.css');
  const readyStyle = () => new Promise((resolve, reject) => {
    style.addEventListener('load', resolve, {once:true});
    style.addEventListener('error', reject, {once:true});
    document.head.append(style);
  });
  const read = async file => {
    const response = await fetch(asset(file), {credentials:'omit'});
    if (!response.ok) throw Error(response.status);
    return response.json();
  };
  function syncProductRating({ratingValue, reviewCount}) {
    if (!Number.isFinite(ratingValue) || ratingValue < 1 || ratingValue > 5 || !Number.isSafeInteger(reviewCount) || reviewCount < 1) return;
    const selector = 'script[type="application/ld+json"]';
    const expected = {'@type':'AggregateRating', ratingValue, reviewCount, bestRating:5, worstRating:1};
    const fields = Object.keys(expected);
    const isProduct = item => [item?.['@type']].flat().some(type =>
      typeof type === 'string' && /^(?:https?:\/\/schema\.org\/)?(?:Product|ProductGroup)$/.test(type));
    function fix(element) {
      if (!element.isConnected || !element.matches(selector)) return;
      let data;
      try { data = JSON.parse(element.textContent); } catch { return; }
      let changed = false;
      // Only the root products: never walk hasVariant, offers or other nested objects.
      for (const item of Array.isArray(data) ? data : [data]) {
        if (!isProduct(item)) continue;
        const current = item.aggregateRating;
        if (current && Object.keys(current).length === fields.length && fields.every(key => current[key] === expected[key])) continue;
        item.aggregateRating = expected;
        changed = true;
      }
      if (changed) element.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
    }
    const watched = new WeakSet();
    const edits = new MutationObserver(changes => {
      const touched = new Set(changes.map(({target}) => target.nodeType === 1 ? target : target.parentElement));
      for (const element of touched) if (element) fix(element);
    });
    function watch(element) {
      if (!watched.has(element)) {
        edits.observe(element, {childList:true, characterData:true, subtree:true});
        watched.add(element);
      }
      fix(element);
    }
    const added = new MutationObserver(changes => {
      for (const change of changes) {
        if (change.type === 'attributes') {
          if (change.target.matches(selector)) watch(change.target);
          continue;
        }
        for (const element of change.addedNodes) {
          if (element.nodeType !== 1) continue;
          if (element.matches(selector)) watch(element);
          element.querySelectorAll(selector).forEach(watch);
        }
      }
    });
    for (const root of [document.head, document.body]) {
      if (root) added.observe(root, {childList:true, subtree:true, attributes:true, attributeFilter:['type']});
    }
    document.querySelectorAll(selector).forEach(watch);
  }
  function hideCremaList() {
    const section = mount.closest('#prdReview');
    if (!section) return;
    const selector = 'div.crema-product-reviews, iframe[id^="crema-product-reviews-"]';
    const hide = element => element.style.setProperty('display', 'none', 'important');
    section.querySelectorAll(selector).forEach(hide);
    // Crema can insert its list iframe after the replacement has loaded.
    new MutationObserver(changes => {
      for (const change of changes) for (const added of change.addedNodes) {
        if (added.nodeType !== 1) continue;
        if (added.matches(selector)) hide(added);
        added.querySelectorAll(selector).forEach(hide);
      }
    }).observe(section, {childList:true, subtree:true});
  }
  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className=cls; if (text != null) n.textContent=text; return n; };
  const fmt = n => n.toLocaleString('ko-KR');
  const dateFormat = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
  const displayDate = when => dateFormat.formatToParts(when).filter(part=>part.type!=='literal').map(part=>part.value).join('.');
  const stars = (rating, cls) => { const n = node('span', cls); const filled=Math.round(rating); n.append(node('span','','★'.repeat(filled)),node('span','rr-stars-empty','☆'.repeat(5-filled))); n.setAttribute('role','img'); n.setAttribute('aria-label', `5점 만점에 ${rating}점`); return n; };
  const imageUrl = input => { try { const u = new URL(input); return u.protocol === 'https:' && (/(^|\.)pstatic\.net$/.test(u.hostname) || /^assets\d*\.cre\.ma$/.test(u.hostname)) ? u.href : null; } catch { return null; } };
  function picture(url, label) {
    const link = node('a','rr-photo'); link.href=url; link.target='_blank'; link.rel='noopener noreferrer'; link.setAttribute('aria-label',label);
    const img=node('img'); img.alt=label; img.loading='lazy'; img.decoding='async'; img.referrerPolicy='no-referrer';
    img.addEventListener('error',()=>link.remove(),{once:true}); img.src=url; link.append(img); return link;
  }
  const reviewKey = r => [r.product_no,r.date,r.author].join('|');
  function start(data) {
    const pinned = new Map((Array.isArray(data.pinned)?data.pinned:[]).map((key,index)=>[key,index]));
    const rows=(Array.isArray(data.reviews)?data.reviews:[]).filter(r=>Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5&&r.body).map(r=>({...r,photos:Array.isArray(r.photos)?r.photos.map(imageUrl).filter(Boolean):[],when:Date.parse(r.date)||0}));
    const rank = r => pinned.get(reviewKey(r)) ?? pinned.size;
    const recommendation = (a,b) => (rank(a)-rank(b)) || Number(b.rating===5)-Number(a.rating===5) || Number(b.photos.length>0)-Number(a.photos.length>0) || b.body.trim().length-a.body.trim().length;
    const dist=[0,0,0,0,0,0]; rows.forEach(r=>dist[r.rating]++);
    const avg=rows.length?(rows.reduce((s,r)=>s+r.rating,0)/rows.length).toFixed(2):'0.00';
    const photos=rows.filter(r=>r.photos.length).sort((a,b)=>b.when-a.when);
    const heading=node('h2','rr-title','구매 후기'); const count=node('span','rr-count',fmt(rows.length)); heading.append(count);
    const note=data.preview_note?node('p','rr-notice',data.preview_note):null;
    const summary=node('div','rr-summary'); const score=node('div','rr-score');
    score.append(node('strong','rr-value',avg),stars(Number(avg),'rr-stars')); summary.append(score);
    const bars=node('div','rr-bars');
    for(let i=5;i>=1;i--){ const line=node('div','rr-bar'); const progress=node('progress'); progress.max=rows.length||1; progress.value=dist[i]; progress.setAttribute('aria-label',`${i}점 후기 ${dist[i]}개`); line.append(node('span','',`${i}점`),progress,node('span','rr-bar-n',fmt(dist[i]))); bars.append(line); } summary.append(bars);
    const gallery=node('section','rr-gallery'); const galleryTitle=node('h3','','포토 후기'); galleryTitle.append(node('span','rr-count',fmt(photos.length)));
    const strip=node('div','rr-strip'); strip.tabIndex=0; strip.setAttribute('role','region'); strip.setAttribute('aria-label','포토 후기 사진 목록');
    for(const r of photos.slice(0,14))strip.append(picture(r.photos[0],`${r.year||''}년 제품 후기 사진 크게 보기`));
    gallery.append(galleryTitle,photos.length?strip:node('p','rr-caption','등록된 포토 후기가 없어요.'));
    const controls=node('div','rr-controls'); const sort=node('select'); sort.setAttribute('aria-label','후기 정렬');
    for(const [id,label] of [['recommend','추천순'],['new','최신순'],['rating','별점순'],['photo','포토 먼저']]){const opt=node('option','',label);opt.value=id;sort.append(opt);}
    sort.value='recommend';
    const year=node('select');year.setAttribute('aria-label','제품 연도');
    for(const value of ['전체 연도',...[...new Set(rows.map(r=>r.year).filter(Boolean))].sort((a,b)=>b-a)]){const opt=node('option','',value==='전체 연도'?value:`${value}년 제품`);opt.value=value;year.append(opt);}
    for(const select of [year,sort]){
      const field=node('div','rr-select'); const arrow=node('span','rr-select-arrow','▾'); arrow.setAttribute('aria-hidden','true');
      field.append(select,arrow); controls.append(field);
    }
    const list=node('div','rr-list'); const more=node('button','rr-more','후기 더 보기');more.type='button';
    const live=node('p','rr-sr');live.setAttribute('aria-live','polite');
    mount.replaceChildren(heading,...(note?[note]:[]),summary,gallery,controls,list,more,live);
    let visible=0; let sorted=[]; let bodyId=0;
    function reviewBody(text){
      const block=node('div','rr-body-block');
      const body=node('p','rr-body',text); body.id=mount.id+'-body-'+(++bodyId);
      const toggle=node('button','rr-body-toggle','더보기'); toggle.type='button'; toggle.hidden=true;
      toggle.setAttribute('aria-controls',body.id); toggle.setAttribute('aria-expanded','false');
      function change(){
        const expanded=toggle.getAttribute('aria-expanded')!=='true';
        body.classList.toggle('rr-body-clamped',!expanded);
        toggle.setAttribute('aria-expanded',String(expanded)); toggle.textContent=expanded?'접기':'더보기';
      }
      toggle.addEventListener('click',change);
      body.addEventListener('click',()=>{if(!toggle.hidden&&!window.getSelection()?.toString())change();});
      block.append(body,toggle); return block;
    }
    function updateBodyClamps(){
      for(const block of list.querySelectorAll('.rr-body-block')){
        const body=block.firstElementChild, toggle=block.lastElementChild;
        if(!body.clientWidth)continue;
        const expanded=toggle.getAttribute('aria-expanded')==='true';
        body.classList.add('rr-body-clamped');
        const clipped=body.scrollHeight>body.clientHeight+1;
        body.classList.toggle('rr-body-clamped',clipped&&!expanded);
        block.classList.toggle('rr-body-can-toggle',clipped); toggle.hidden=!clipped;
        if(!clipped&&expanded){toggle.setAttribute('aria-expanded','false');toggle.textContent='더보기';}
      }
    }
    let listWidth;
    if(typeof ResizeObserver==='function')new ResizeObserver(([entry])=>{
      if(entry.contentRect.width!==listWidth){listWidth=entry.contentRect.width;updateBodyClamps();}
    }).observe(list);
    else window.addEventListener('resize',updateBodyClamps);
    style.addEventListener('load',updateBodyClamps,{once:true});
    document.fonts?.ready.then(updateBodyClamps);
    function cardPhotos(urls){
      const media=node('div','rr-media');
      const perPage=4;
      function show(offset){
        const end=Math.min(offset+perPage,urls.length), remaining=urls.length-end;
        const links=urls.slice(offset,end).map((url,i)=>picture(url,'후기 사진 '+(offset+i+1)+' 크게 보기'));
        let advance;
        if(remaining||offset){
          const tile=node('div','rr-photo-stack'); tile.append(links.pop());
          advance=node('button','rr-photo-next',remaining?'+'+remaining:'처음'); advance.type='button';
          advance.setAttribute('aria-label',remaining?'남은 후기 사진 '+remaining+'장 보기':'첫 후기 사진으로 돌아가기');
          advance.addEventListener('click',()=>show(remaining?end:0)?.focus());
          tile.append(advance); links.push(tile);
        }
        media.replaceChildren(...links); media.scrollLeft=0; return advance;
      }
      show(0); return media;
    }
    function card(r){const article=node('article','rr-card');
      const author=typeof r.author==='string'&&r.author.includes('*')?r.author:'구매자';
      const meta=[author,r.when?displayDate(r.when):'',r.year?`${r.year}년 제품`:'',r.source==='cafe24'?'리훈 자사몰':'네이버'];
      article.append(stars(r.rating,'rr-stars'),node('div','rr-meta',meta.filter(Boolean).join(' · ')));
      if(r.option)article.append(node('p','rr-option',`선택한 옵션: ${r.option}`)); article.append(reviewBody(r.body));
      if(r.photos.length)article.append(cardPhotos(r.photos)); return article;}
    function add(){const next=sorted.slice(visible,visible+10);next.forEach(r=>list.append(card(r)));updateBodyClamps();visible+=next.length;more.hidden=visible>=sorted.length;more.textContent=`후기 더 보기 (${fmt(visible)}/${fmt(sorted.length)})`;live.textContent=`후기 ${fmt(sorted.length)}개 중 ${fmt(visible)}개 표시`;}
    function reset(){sorted=rows.filter(r=>year.value==='전체 연도'||String(r.year)===year.value).sort((a,b)=>(sort.value==='recommend'?recommendation(a,b):sort.value==='rating'?b.rating-a.rating:sort.value==='photo'?Number(!!b.photos.length)-Number(!!a.photos.length):0)||b.when-a.when||String(b.id).localeCompare(String(a.id))); list.replaceChildren();visible=0;if(!sorted.length)list.append(node('p','rr-empty','표시할 후기가 없어요.'));add();}
    sort.addEventListener('change',reset);year.addEventListener('change',reset);more.addEventListener('click',add);reset();
    return {ratingValue:Number(avg), reviewCount:rows.length};
  }
  if (auto) {
    (async () => {
      const attribute = (mount.dataset.productNo || '').trim();
      const query = new URL(location.href).searchParams.get('product_no') || '';
      const canonical = location.pathname.match(/^\/product\/(?:[^/]+\/)?([1-9]\d*)(?:\/|$)/)?.[1] || '';
      const number = [attribute, query, canonical].find(value => /^[1-9]\d*$/.test(value));
      if (!number) return;
      const groups = await read('data/groups-map.json');
      if (!groups || !Object.hasOwn(groups, number)) return;
      const group = groups[number];
      if (typeof group !== 'string' || !/^[a-z0-9-]+$/.test(group)) return;
      const data = await read(`data/${group}.json`);
      if (!Array.isArray(data?.reviews) || !data.reviews.some(r => Number.isInteger(r?.rating) && r.rating >= 1 && r.rating <= 5 && typeof r.body === 'string' && r.body.trim())) return;
      await readyStyle();
      mount.classList.add('rr');
      const aggregate = start(data);
      hideCremaList();
      syncProductRating(aggregate);
    })().catch(() => {
      mount.classList.remove('rr');
      mount.replaceChildren();
      style.remove();
    });
  } else {
    mount.classList.add('rr');
    mount.textContent='구매 후기를 불러오는 중입니다.';
    document.head.append(style);
    read(`data/${explicitGroup}.json`).then(start).catch(() => mount.replaceChildren(node('p','rr-empty','후기를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.')));
  }
})();
