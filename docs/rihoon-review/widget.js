(() => {
  'use strict';
  const script = document.currentScript;
  if (!script?.src) return;
  const base = new URL('.', script.src);
  const version = new URL(script.src).searchParams.get('v');
  const asset = file => { const url=new URL(file,base); if(version)url.searchParams.set('v',version); return url; };
  const mount = document.getElementById('rihoon-review');
  if (!mount || !/^[a-z0-9-]+$/.test(mount.dataset.group || '')) return;
  const style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = asset('widget.css');
  document.head.append(style);
  mount.classList.add('rr');
  const node = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className=cls; if (text != null) n.textContent=text; return n; };
  const fmt = n => n.toLocaleString('ko-KR');
  const stars = (rating, cls) => { const n = node('span', cls); const filled=Math.round(rating); n.append(node('span','','★'.repeat(filled)),node('span','rr-stars-empty','☆'.repeat(5-filled))); n.setAttribute('role','img'); n.setAttribute('aria-label', `5점 만점에 ${rating}점`); return n; };
  const imageUrl = input => { try { const u = new URL(input); return u.protocol === 'https:' && /(^|\.)pstatic\.net$/.test(u.hostname) ? u.href : null; } catch { return null; } };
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
    const tip=node('p','rr-intro','같은 제품의 연도별 구매 후기를 모았어요. 후기마다 제품 연도를 표시합니다.');
    const note=data.preview_note?node('p','rr-notice',data.preview_note):null;
    const summary=node('div','rr-summary'); const score=node('div','rr-score');
    score.append(node('strong','rr-value',avg),node('span','rr-out',' / 5'),stars(Number(avg),'rr-stars'),node('span','rr-caption',`후기 ${fmt(rows.length)}개`)); summary.append(score);
    const bars=node('div','rr-bars');
    for(let i=5;i>=1;i--){ const line=node('div','rr-bar'); const progress=node('progress'); progress.max=rows.length||1; progress.value=dist[i]; progress.setAttribute('aria-label',`${i}점 후기 ${dist[i]}개`); line.append(node('span','',`${i}점`),progress,node('span','rr-bar-n',fmt(dist[i]))); bars.append(line); } summary.append(bars);
    const gallery=node('section','rr-gallery'); const galleryTitle=node('h3','','포토 후기'); galleryTitle.append(node('span','rr-count',fmt(photos.length)));
    const strip=node('div','rr-strip'); for(const r of photos.slice(0,14))strip.append(picture(r.photos[0],`${r.year||''}년 제품 후기 사진 크게 보기`));
    gallery.append(galleryTitle,photos.length?strip:node('p','rr-caption','등록된 포토 후기가 없어요.'));
    const controls=node('div','rr-controls'); const sort=node('select'); sort.setAttribute('aria-label','후기 정렬');
    for(const [id,label] of [['recommend','추천순'],['new','최신순'],['rating','별점순'],['photo','포토 먼저']]){const opt=node('option','',label);opt.value=id;sort.append(opt);}
    sort.value='recommend';
    const year=node('select');year.setAttribute('aria-label','제품 연도');
    for(const value of ['전체 연도',...[...new Set(rows.map(r=>r.year).filter(Boolean))].sort((a,b)=>b-a)]){const opt=node('option','',value==='전체 연도'?value:`${value}년 제품`);opt.value=value;year.append(opt);}
    controls.append(year,sort);
    const list=node('div','rr-list'); const more=node('button','rr-more','후기 더 보기');more.type='button';
    const live=node('p','rr-sr');live.setAttribute('aria-live','polite');
    mount.replaceChildren(heading,tip,...(note?[note]:[]),summary,gallery,controls,list,more,live);
    let visible=0; let sorted=[];
    function card(r){const article=node('article','rr-card'); const top=node('div','rr-cardtop'); const marks=node('div','rr-marks'); if(pinned.has(reviewKey(r)))marks.append(node('span','rr-pinned','추천')); marks.append(node('span','rr-source',r.source==='cafe24'?'리훈 공식몰':'네이버 스마트스토어')); top.append(stars(r.rating,'rr-stars'),marks);
      const meta=node('div','rr-meta'); const author=typeof r.author==='string'&&r.author.includes('*')?r.author:'구매자';
      const date=r.when?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul'}).format(r.when):'';
      meta.append(node('span','',author),node('span','',date)); if(r.year)meta.append(node('span','rr-year',`${r.year}년 제품 후기`)); article.append(top,meta);
      if(r.option)article.append(node('p','rr-option',`선택한 옵션: ${r.option}`)); article.append(node('p','rr-body',r.body));
      if(r.photos.length){const media=node('div','rr-media');r.photos.forEach((u,i)=>media.append(picture(u,`후기 사진 ${i+1} 크게 보기`)));article.append(media);} return article;}
    function add(){const next=sorted.slice(visible,visible+10);next.forEach(r=>list.append(card(r)));visible+=next.length;more.hidden=visible>=sorted.length;more.textContent=`후기 더 보기 (${fmt(visible)}/${fmt(sorted.length)})`;live.textContent=`후기 ${fmt(sorted.length)}개 중 ${fmt(visible)}개 표시`;}
    function reset(){sorted=rows.filter(r=>year.value==='전체 연도'||String(r.year)===year.value).sort((a,b)=>(sort.value==='recommend'?recommendation(a,b):sort.value==='rating'?b.rating-a.rating:sort.value==='photo'?Number(!!b.photos.length)-Number(!!a.photos.length):0)||b.when-a.when||String(b.id).localeCompare(String(a.id))); list.replaceChildren();visible=0;if(!sorted.length)list.append(node('p','rr-empty','표시할 후기가 없어요.'));add();}
    sort.addEventListener('change',reset);year.addEventListener('change',reset);more.addEventListener('click',add);reset();
  }
  mount.textContent='구매 후기를 불러오는 중입니다.';
  fetch(asset(`data/${mount.dataset.group}.json`),{credentials:'omit'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json();}).then(start).catch(()=>mount.replaceChildren(node('p','rr-empty','후기를 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.')));
})();
