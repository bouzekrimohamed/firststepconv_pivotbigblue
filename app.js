'use strict';
const $=id=>document.getElementById(id);
let current=null,result=null,book=null,basename='stock';
function status(message,error=false){$('status').textContent=message;$('status').className=error?'error':'';}
function table(target,headers,rows){
  const t=document.createElement('table'),head=t.createTHead().insertRow();
  headers.forEach(v=>{const cell=document.createElement('th');cell.textContent=v;head.append(cell);});
  const body=t.createTBody();rows.slice(0,20).forEach(row=>{const tr=body.insertRow();row.forEach(v=>{const td=tr.insertCell();td.textContent=v;td.title=v;});});
  $(target).replaceChildren(t);
}
function reset(){current=null;result=null;book=null;$('original').hidden=true;$('result').hidden=true;$('sheetbox').hidden=true;$('filename').textContent='';}
function loadRows(rows){current=Stock.validate(rows);table('source-table',current.headers,current.rows);$('count').textContent=current.rows.length.toLocaleString('fr-FR')+' lignes';$('original').hidden=false;status('');}
function sheetRows(){
  const ws=book.Sheets[$('sheet').value];
  // raw:true conserve les cellules texte, même composées uniquement de chiffres.
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:true,defval:'',blankrows:true});
  if(rows.length){const width=rows[0].length;for(let i=1;i<rows.length;i++){while(rows[i].length<width)rows[i].push('');}}
  loadRows(rows);
}
async function load(file){
  reset();status('Lecture du fichier…');basename=file.name.replace(/\.[^.]+$/,'');$('filename').textContent=file.name;
  try{
    const bytes=await file.arrayBuffer();
    if(/\.csv$/i.test(file.name)){
      let text;
      const b=new Uint8Array(bytes);
      if(b[0]===255&&b[1]===254)text=new TextDecoder('utf-16le').decode(bytes);
      else if(b[0]===254&&b[1]===255)text=new TextDecoder('utf-16be').decode(bytes);
      else{try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch(e){text=new TextDecoder('windows-1252').decode(bytes);}}
      loadRows(Stock.detectCSV(text));
    }else if(/\.xlsx?$/i.test(file.name)){
      book=XLSX.read(bytes,{type:'array',cellText:false});
      $('sheet').replaceChildren(...book.SheetNames.map(name=>new Option(name,name)));
      $('sheetbox').hidden=false;sheetRows();
    }else throw Error('Format non accepté. Utilisez CSV, XLS ou XLSX.');
  }catch(e){current=null;$('original').hidden=true;status(e.message,true);}
}
$('file').addEventListener('change',e=>{if(e.target.files[0])load(e.target.files[0]);e.target.value='';});
$('sheet').addEventListener('change',()=>{current=null;$('original').hidden=true;$('result').hidden=true;try{sheetRows();}catch(e){status(e.message,true);}});
for(const name of ['dragenter','dragover'])$('drop').addEventListener(name,e=>{e.preventDefault();$('drop').classList.add('drag');});
for(const name of ['dragleave','drop'])$('drop').addEventListener(name,e=>{e.preventDefault();$('drop').classList.remove('drag');});
$('drop').addEventListener('drop',e=>{if(e.dataTransfer.files[0])load(e.dataTransfer.files[0]);});
$('drop').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click();}});
$('convert').onclick=()=>{
  if(!current)return;
  try{
    result=Stock.convert(current);table('result-table',result.headers,result.rows);
    $('result-count').textContent=result.rows.length.toLocaleString('fr-FR')+' lignes traitées';
    $('checks').replaceChildren(...result.checks.map(([label])=>{const li=document.createElement('li');li.textContent='✓ '+label;return li;}));
    $('issues').replaceChildren();
    if(result.anomalies.length){const h=document.createElement('h3');h.textContent=result.anomalies.length+' anomalies à vérifier avant utilisation';$('issues').append(h);const d=document.createElement('div');d.id='issue-table';d.className='tablewrap';$('issues').append(d);table('issue-table',['Enregistrement','Colonne','Valeur','Anomalie'],result.anomalies);}
    $('report').hidden=!result.anomalies.length;$('result').hidden=false;status(result.anomalies.length?'Conversion terminée avec anomalies.':'Conversion terminée sans anomalie.');
  }catch(e){status(e.message,true);}
};
function download(content,name){const url=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('export').onclick=()=>{if(result)download(Stock.csv([result.headers,...result.rows]),basename+'_standardise.csv');};
$('report').onclick=()=>{if(result)download(Stock.csv([['enregistrement','colonne','valeur','anomalie'],...result.anomalies]),basename+'_anomalies.csv');};
