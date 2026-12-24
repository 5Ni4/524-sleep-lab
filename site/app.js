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
// Old records only contain the previously published primary interval.
function sleepSessions(r){
  return Array.isArray(r.sessions)&&r.sessions.length?r.sessions:[{
    startDate:r.startDate,start:r.start,end:r.end,minutes:r.minutes,kind:'main'
  }];
}
const stamp=(day,time)=>Date.parse(day+'T'+time+':00Z');
function sessionLabel(s,r){
  const start=s.startDate===r.date?s.start:shortDate(s.startDate)+' '+s.start;
  return start+' 〜 '+s.end;
}
function renderSessions(container,r,compact=false){
  const sessions=sleepSessions(r);
  container.replaceChildren();
  if(!r.sessions){
    if(!compact)container.append(el('p','sessions-note','主睡眠のみの記録（分割データの反映待ち）'));
    return;
  }
  const title=el('div','sessions-heading');
  title.append(el('span','',sessions.length+'回のねむり'),el('small','','起床日で集計'));
  container.append(title);
  if(!compact&&sessions.length>1){
    const begin=stamp(sessions[0].startDate,sessions[0].start);
    const end=stamp(r.date,sessions.at(-1).end);
    const span=end-begin;
    if(span>0){
      const timeline=el('div','session-timeline');
      timeline.setAttribute('role','img');
      timeline.setAttribute('aria-label','記録された睡眠区間：'+sessions.map(s=>sessionLabel(s,r)).join('、'));
      for(const session of sessions){
        const a=stamp(session.startDate,session.start),b=stamp(r.date,session.end);
        if(Number.isFinite(a)&&Number.isFinite(b)&&b>a){
          const part=el('span','session-block'+(session.kind==='nap'?' nap':''));
          part.style.left=100*(a-begin)/span+'%';
          part.style.width=100*(b-a)/span+'%';
          part.title=sessionLabel(session,r);
          timeline.append(part);
        }
      }
      container.append(timeline);
      const axis=el('div','session-axis');
      axis.append(el('span','',sessionLabel(sessions[0],r).split(' 〜 ')[0]),el('span','',sessions.at(-1).end));
      container.append(axis);
    }
  }
  const list=el('ul','session-list');
  for(const [index,session] of sessions.entries()){
    const row=el('li','session-row');
    const kind=session.kind==='nap'?'昼寝':session.kind==='main'?'主睡眠':'睡眠';
    row.append(el('span','session-kind',sessions.length>1?(index+1)+'. '+kind:kind),el('span','session-time',sessionLabel(session,r)),el('span','session-length',formatMinutes(session.minutes)));
    list.append(row);
  }
  container.append(list);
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
  const multiple=sleepSessions(latest).length>1;
  $('start-label').textContent=multiple?'最初にねた':'ねた';
  $('end-label').textContent=multiple?'最後におきた':'おきた';
  $('total-label').textContent=multiple?'合計のねむり':'ねむった時間';
  renderSessions($('latest-sessions'),latest);
  applyArt($('diary-art'),latest);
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
    body.append(date);
    if(!r.sessions)body.append(el('span','hours',`🌙 ${r.start}　☀️ ${r.end}`));
    body.append(el('strong','',`💤 ${formatMinutes(r.minutes)}`));
    if(r.sessions){
      const details=el('div','archive-sessions');
      renderSessions(details,r,true);
      body.append(details);
    }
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
  const hour=60*60*1000;
  let daylight=0,intervals=0;
  for(const session of sleepSessions(record)){
    const start=stamp(session.startDate,session.start),end=stamp(record.date,session.end);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start)continue;
    intervals+=end-start;
    for(let midnight=Math.floor(start/(24*hour))*24*hour;midnight<end;midnight+=24*hour){
      daylight+=Math.max(0,Math.min(end,midnight+18*hour)-Math.max(start,midnight+6*hour));
    }
  }
  return {level,daytime:intervals>0&&daylight>=intervals/2};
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
        const count=sleepSessions(r).length;
        if(count>1)node.append(el('span','session-count',String(count)));
        const description=`${date} 睡眠 ${formatMinutes(r.minutes)}${count>1?'、'+count+'回':''}${timing}`;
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
