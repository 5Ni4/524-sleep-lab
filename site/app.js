const $ = id => document.getElementById(id);
const jstDay = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const fmtDate = d => d.replaceAll('-', '.');
const shortDate = d => d.slice(5).replace('-', '/');
const formatMinutes = n => `${Math.floor(n/60)}h${String(n%60).padStart(2,'0')}m`;
const dayAt = (date,offset) => {const d = new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)};
function element(tag,cls,text) {const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
function render(records){
  const ordered=[...records].sort((a,b)=>b.date.localeCompare(a.date));
  const map=new Map(ordered.map(r=>[r.date,r]));
  const today=jstDay();
  const latest=ordered[0];
  $('count').textContent=`観察 ${ordered.length} 日`;
  if(latest){
    $('latest-date').textContent=fmtDate(latest.date);
    const duration=$('duration');
    duration.replaceChildren(document.createTextNode(Math.floor(latest.minutes/60)),element('small','','h '),document.createTextNode(String(latest.minutes%60).padStart(2,'0')),element('small','','m'));
    $('meter-bar').style.width=Math.min(100,latest.minutes/480*100)+'%';
    $('observation').textContent='Fitbitで計測した推定睡眠時間';
    $('start').textContent=latest.start;$('end').textContent=latest.end;
    $('sleep-date').textContent=shortDate(latest.startDate);$('wake-date').textContent=shortDate(latest.date);
    $('log-comment').textContent=latest.comment;
    if(latest.post)$('post-link').href=latest.post;
  }
  const chart=$('chart');chart.replaceChildren();
  const chartMax=Math.max(480,...ordered.filter(r=>r.date>=dayAt(today,-6)&&r.date<=today).map(r=>r.minutes));
  for(let offset=-6;offset<=0;offset++){
    const day=dayAt(today,offset),r=map.get(day),column=element('div','chart-col');
    column.append(element('span','bar-label',r?formatMinutes(r.minutes):'—'));
    const bar=element('div',r?'bar has-record':'bar');bar.style.height=r?Math.max(5,Math.min(110,r.minutes/chartMax*110))+'px':'2px';column.append(bar,element('span','day-label',shortDate(day)));chart.append(column);
  }
  let month=(latest?.date||today).slice(0,7);
  const firstMonth='2026-12',currentMonth=today.slice(0,7);
  function changeMonth(offset){const [y,m]=month.split('-').map(Number);month=new Date(Date.UTC(y,m-1+offset,1)).toISOString().slice(0,7);calendar()}
  function calendar(){const [y,m]=month.split('-').map(Number),c=$('calendar');$('month').textContent=`${y}年 ${m}月`;c.replaceChildren();for(const day of ['日','月','火','水','木','金','土'])c.append(element('span','weekday',day));for(let i=0;i<new Date(Date.UTC(y,m-1,1)).getUTCDay();i++)c.append(element('span','day'));for(let n=1;n<=new Date(Date.UTC(y,m,0)).getUTCDate();n++){const date=month+'-'+String(n).padStart(2,'0'),r=map.get(date);const e=element(r?'a':'span','day'+(r?' recorded':'')+(date===today?' today':''),n);if(r){e.href='#day-'+date;e.setAttribute('aria-label',`${date} 睡眠 ${formatMinutes(r.minutes)}`)}c.append(e)}$('prev').disabled=month<=firstMonth;$('next').disabled=month>=currentMonth}
  $('prev').onclick=()=>changeMonth(-1);$('next').onclick=()=>changeMonth(1);calendar();
  const list=$('record-list');list.replaceChildren();for(const r of ordered){const row=element('article','record');row.id='day-'+r.date;row.append(element('span','date',fmtDate(r.date)),element('span','hours',`🌙 ${r.start}　☀️ ${r.end}`),element('strong','',formatMinutes(r.minutes)),element('span','comment',r.comment));list.append(row)}
}
fetch('records.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(render).catch(()=>{$('latest-date').textContent='記録の取得に失敗しました';$('record-list').textContent='再読み込みしてください。'});
