'use strict';
const $ = id => document.getElementById(id);
const bytes = str => Uint8Array.from(atob(str), c=>c.charCodeAt(0));
const fmt = (v,n=6) => Number.isFinite(v) ? v.toLocaleString('fr-CH',{maximumFractionDigits:n}) : '—';
const dateLabel = d => d ? d.replace(/^(\d{4})-?(\d{2})-?(\d{2})$/, '$3.$2.$1') : '—';
async function decrypt(pem, envelope) {
  const der = bytes(pem.replace(/-----[A-Z ]+-----|\s/g,''));
  const rsa = await crypto.subtle.importKey('pkcs8',der,{name:'RSA-OAEP',hash:'SHA-256'},false,['unwrapKey']);
  const [wrapped,iv,cipher] = envelope.map(bytes);
  const key = await crypto.subtle.unwrapKey('raw',wrapped,rsa,'RSA-OAEP','AES-GCM',false,['decrypt']);
  const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv},key,cipher);
  return JSON.parse(new TextDecoder().decode(plain));
}
function card(label,value){
  const box=document.createElement('div');
  box.className='stat-item';
  box.append(document.createElement('span'),document.createElement('strong'));
  box.firstChild.textContent=label;
  box.lastChild.textContent=value;
  $('summary').append(box);
}
function render(data){
  const rows=data.rows.filter(r=>['STK','FUT'].includes(r.asset));
  const estimate=data.source==='FIFO';
  $('heading').textContent=estimate?'Positions estimées · FIFO':'Positions IBKR · '+dateLabel(data.date);
  $('source').textContent=estimate?
    'Reconstitution des achats et ventes disponibles. Des positions anciennes ou déjà clôturées peuvent apparaître. Cours Yahoo Finance différés sur actions USD, P&L estimé hors frais. Vérifie les quantités chez IBKR.':
    'Prix moyens, cours et P&L du relevé IBKR. Les transactions ultérieures ne sont pas encore incluses.';
  const totals=new Map();
  let count=0;
  for(const r of rows){
    const tr=$('rows').insertRow();
    for(const v of [r.symbol,r.asset==='FUT'?'Future':'Action',r.qty<0?'Short':'Long',fmt(Math.abs(r.qty)),r.currency,fmt(r.entry),fmt(r.price),dateLabel(r.date),fmt(r.pnl,2),'—','—']){
      tr.insertCell().textContent=v;
    }
    if(Number.isFinite(r.pnl)){
      tr.cells[8].className=r.pnl<0?'pnl-bad':'pnl-good';
      totals.set(r.currency,(totals.get(r.currency)||0)+r.pnl);
      count++;
    }
  }
  card('Positions',rows.length);
  card('P&L disponible',count+' / '+rows.length);
  for(const [ccy,total] of totals)card('P&L '+(count<rows.length?'partiel ':'latent ')+ccy,fmt(total,2));
  if(!rows.length)$('source').textContent+=' Aucune position dans ces données.';
  $('results').hidden=!rows.length;
  $('summary').hidden=$('lock').hidden=false;
  $('unlock').hidden=true;
}
$('lock').onclick=()=>location.reload();
window.addEventListener('pagehide',()=>{
  $('rows').replaceChildren();
  $('summary').replaceChildren();
  $('key').value='';
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
$('key').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file)return;
  event.target.disabled=true;
  let ready=false;
  try{
    const response=await fetch('data/trades.json',{cache:'no-store'});
    if(!response.ok)throw Error();
    const payload=await response.json();
    if(!payload.positions){
      const initial=await (await fetch('data/initial-positions.json')).json();
      if(initial.last_updated!==payload.last_updated)throw Error();
      payload.positions=initial.positions;
    }
    ready=true;
    if(file.size>10000)throw Error();
    render(await decrypt(await file.text(),payload.positions));
    $('updated').textContent='Import du '+payload.last_updated;
  }catch{
    $('source').textContent=ready?'Clé incorrecte ou fichier illisible. Sélectionne Journal-IBKR.pem.':'Import indisponible. Réessaie après la prochaine mise à jour.';
  }finally{event.target.disabled=false}
};
