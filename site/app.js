const $ = id => document.getElementById(id);
const firstDay = '2026-12-20';
const jstDay = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Tokyo', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
const fmtDate = d => d.replaceAll('-', '.');
const shortDate = d => d.slice(5).replace('-', '/');
const formatMinutes = n => `${Math.floor(n/60)}h${String(n%60).padStart(2,'0')}m`;
const weekday = d => ['日','月','火','水','木','金','土'][new Date(d+'T00:00:00Z').getUTCDay()];
function dayAt(date, offset) {
  const d = new Date(date+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
}
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}
function artFor(minutes){
  if(minutes < 360) return {src:'assets/diary-tired.webp',alt:'床に溶ける524'};
  if(minutes < 420) return {src:'assets/diary-coffee.webp',alt:'マグカップのそばでひと休みする524'};
  return {src:'assets/diary-ready.webp',alt:'ひらめいた524'};
}
function applyArt(img,r){
  const art=artFor(r.minutes);
  img.src=art.src;
  img.alt=art.alt;
}
function renderLatest(latest){
  if(!latest)return;
  $('latest-date').textContent=fmtDate(latest.date);
  $('latest-date').dateTime=latest.date;
  $('latest-weekday').textContent=weekday(latest.date);
  $('duration').replaceChildren(document.createTextNode(Math.floor(latest.minutes/60)),el('small','','h '),document.createTextNode(String(latest.minutes%60).padStart(2,'0')),el('small','','m'));
  $('start').textContent=latest.start;
  $('end').textContent=latest.end;
  $('sleep-date').textContent=shortDate(latest.startDate);
  $('wake-date').textContent=shortDate(latest.date);
  applyArt($('diary-art'),latest);
  if(latest.post){
    $('post-link').href=latest.post;
    $('post-link').textContent='この日のポスト ↗';
  }
}
function renderArchive(records){
  const list=$('record-list');
  list.replaceChildren();
  for(const r of records){
    const row=el('article','record');
    row.id='day-'+r.date;
    const photo=el('div','record-photo');
    const image=el('img');
    image.width=72;image.height=72;image.loading='lazy';
    applyArt(image,r);
    photo.append(image);
    const body=el('div','record-body');
    const date=el('time','date',fmtDate(r.date)+' '+weekday(r.date));
    date.dateTime=r.date;
    body.append(date,el('span','hours',`🌙 ${r.start}　☀️ ${r.end}`),el('strong','',`💤 ${formatMinutes(r.minutes)}`));
    if(r.post){const link=el('a','post','この日のポスト ↗');link.href=r.post;link.rel='noreferrer';body.append(link)}
    row.append(photo,body);
    list.append(row);
  }
}
function renderChart(records,map,today){
  const chart=$('chart');
  chart.replaceChildren();
  const chartMax=Math.max(480,...records.filter(r=>r.date>=dayAt(today,-6)&&r.date<=today).map(r=>r.minutes));
  for(let offset=-6;offset<=0;offset++){
    const day=dayAt(today,offset),r=map.get(day),column=el('div','chart-col');
    column.append(el('span','bar-label',r?formatMinutes(r.minutes):'—'));
    const bar=el('div',r?'bar has-record':'bar');
    bar.style.height=r?Math.max(5,Math.min(110,r.minutes/chartMax*110))+'px':'2px';
    column.append(bar,el('span','day-label',shortDate(day)));
    chart.append(column);
  }
}
function calendarStatus(record){
  const duration=record.minutes;
  const level=duration<360?'short':duration<420?'medium':'enough';
  const start=Date.parse(record.startDate+'T'+record.start+':00Z');
  const end=Date.parse(record.date+'T'+record.end+':00Z');
  const hour=60*60*1000;
  let daylight=0;
  // Both timestamps are interpreted on the same local clock for overlap calculation.
  if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
    for(let midnight=Math.floor(start/(24*hour))*24*hour;midnight<end;midnight+=24*hour){
      daylight+=Math.max(0,Math.min(end,midnight+18*hour)-Math.max(start,midnight+6*hour));
    }
  }
  return {level,daytime:end>start&&daylight>=(end-start)/2};
}
function renderCalendar(latest,map,today){
  let month=(latest?.date||today).slice(0,7);
  const currentMonth=today.slice(0,7);
  const firstMonth=firstDay.slice(0,7);
  function changeMonth(offset){
    const [y,m]=month.split('-').map(Number);
    month=new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7);
    calendar();
  }
  function calendar(){
    const [y,m]=month.split('-').map(Number),c=$('calendar');
    $('month').textContent=`${y}年 ${m}月`;
    c.replaceChildren();
    for(const day of ['日','月','火','水','木','金','土'])c.append(el('span','weekday',day));
    for(let i=0;i<new Date(Date.UTC(y,m-1,1)).getUTCDay();i++)c.append(el('span','day'));
    for(let n=1;n<=new Date(Date.UTC(y,m,0)).getUTCDate();n++){
      const date=month+'-'+String(n).padStart(2,'0'),r=map.get(date);
      const node=el(r?'a':'span','day'+(r?' recorded':'')+(date===today?' today':''),n);
      if(r){
        const status=calendarStatus(r);
        node.classList.add(status.level);
        if(status.daytime)node.classList.add('daytime');
        const timing=status.daytime?'、昼夜逆転ぎみ':'';
        const description=`${date} 睡眠 ${formatMinutes(r.minutes)}${timing}`;
        node.href='#day-'+date;
        node.setAttribute('aria-label',description);
        node.title=description;
      }
      c.append(node);
    }
    $('prev').disabled=month<=firstMonth;
    $('next').disabled=month>=currentMonth;
  }
  $('prev').onclick=()=>changeMonth(-1);
  $('next').onclick=()=>changeMonth(1);
  calendar();
}
function render(records){
  const ordered=[...records].sort((a,b)=>b.date.localeCompare(a.date));
  const map=new Map(ordered.map(r=>[r.date,r]));
  const today=jstDay(),latest=ordered[0];
  renderLatest(latest);
  renderArchive(ordered);
  renderChart(ordered,map,today);
  renderCalendar(latest,map,today);
}
fetch('records.json',{cache:'no-cache'})
  .then(response=>{if(!response.ok)throw Error('Records unavailable');return response.json()})
  .then(render)
  .catch(()=>{$('latest-date').textContent='記録の取得に失敗しました';$('record-list').textContent='再読み込みしてください。'});
