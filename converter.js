/* Conversion textuelle : aucune opération flottante sur les valeurs métier. */
(function (root) {
  'use strict';
  const WAREHOUSE_EXTERNAL_ID = 'CHATRE3';
  const INPUT = ['Containers → Location Code','Product Sku','Locations - Location Code → Aisle Code','Locations - Location Code → Aisle Side','dimensions','Products - Product Sku → Display Name','Product Sku → Weight','Sum of Quantity'];
  const OUTPUT = ['warehouse_external_id','product_sku','display_name','location_code','location_format_type','finance_display_name','container_id','merchant_id','units_in_stock','lot_code','lot_expiration_date','weight','width','depth','height'];
  const number = /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;
  const header = s => String(s ?? '').replace(/^\uFEFF/, '').trim().replace(/\s+/g,' ').replace(/\s*→\s*/g,' → ');
  function parseCSV(text, sep) {
    const rows=[]; let row=[], value='', quoted=false, closed=false, start=true;
    text=text.replace(/^\uFEFF/,'');
    for(let i=0;i<text.length;i++) {
      const c=text[i];
      if(quoted) {if(c==='"') {if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=c; continue;}
      if(c==='"' && start){quoted=true;start=false;continue;}
      if(c===sep){row.push(value);value='';start=true;closed=false;continue;}
      if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value='';start=true;closed=false;continue;}
      if(closed)throw Error('Caractère inattendu après un champ entre guillemets.');
      if(c==='"')throw Error('Guillemet mal placé dans le CSV.');
      value+=c;start=false;
    }
    if(quoted)throw Error('Champ CSV entre guillemets non terminé.');
    if(value!==''||row.length||!start){row.push(value);rows.push(row);}
    return rows;
  }
  function detectCSV(text){
    let best=null;
    for(const sep of [';',',','\t','|']){
      try{const rows=parseCSV(text,sep);const score=(rows[0]||[]).filter(c=>INPUT.includes(header(c))).length;
        if(!best||score>best.score)best={rows,score};}catch(e){/* Essayer le séparateur suivant. */}
    }
    if(!best?.score)throw Error('En-têtes ou séparateur CSV non reconnus.');
    return best.rows;
  }
  function validate(rows){
    if(!rows.length)throw Error('Le fichier est vide.');
    const names=rows[0].map(header);
    if(new Set(names).size!==names.length)throw Error('Noms de colonnes dupliqués.');
    const missing=INPUT.filter(c=>!names.includes(c));
    if(missing.length)throw Error('Colonnes absentes : '+missing.join(', '));
    rows.slice(1).forEach((r,i)=>{if(r.length!==names.length)throw Error(`Enregistrement ${i+2} : ${r.length} champs au lieu de ${names.length}.`);});
    return {headers:names,rows:rows.slice(1).map(r=>r.map(v=>String(v??'')))};
  }
  function convert(table){
    const anomalies=[];
    const at=(r,key)=>r[table.headers.indexOf(key)];
    const warn=(line,col,value,message)=>anomalies.push([String(line),col,value,message]);
    function numeric(v,line,col){v=String(v??'').trim();if(!number.test(v)){warn(line,col,v,'Valeur manquante ou invalide : remplacée par un point.');return '.';}return v.replace('.',',');}
    const rows=table.rows.map((r,i)=>{
      const line=i+2;
      const required=k=>{const v=at(r,k);if(!v.trim()||v==='.') {warn(line,k,v,'Valeur manquante : remplacée par un point.');return '.';}return v;};
      const sku=required('Product Sku');
      if(sku!=='.'&&Array.from(sku).length<4)warn(line,'merchant_id',sku,'SKU de moins de quatre caractères.');
      let parts=at(r,'dimensions').split(/[xX×]/);
      if(parts.length!==3)warn(line,'dimensions',at(r,'dimensions'),'Trois dimensions attendues.');
      if(parts.length>3)parts=['','',''];
      const dims=['width','depth','height'].map((col,j)=>numeric(parts[j],line,col));
      return [WAREHOUSE_EXTERNAL_ID,sku,required(INPUT[5]),required(INPUT[0]),'.','.','.',sku==='.'?'.':Array.from(sku).slice(0,4).join(''),numeric(at(r,INPUT[7]),line,'units_in_stock'),'.','.',numeric(at(r,INPUT[6]),line,'weight'),...dims];
    });
    const checks=[
      ['Nombre de lignes conservé',rows.length===table.rows.length],
      ['15 colonnes, aucun champ vide',rows.every(r=>r.length===15&&r.every(v=>v!==''))],
      ['Ordre des produits et doublons conservés',rows.every((r,i)=>r[1]===(at(table.rows[i],INPUT[1]).trim()?at(table.rows[i],INPUT[1]):'.'))],
      ['Merchant ID conformes',rows.every(r=>r[7]===Array.from(r[1]).slice(0,4).join(''))],
      ['Quantités valides conservées',rows.every((r,i)=>{const v=at(table.rows[i],INPUT[7]).trim();return !number.test(v)||r[8]===v.replace('.',',');})],
      ['Décimales à virgule',rows.every(r=>[8,11,12,13,14].every(j=>r[j]==='.'||!r[j].includes('.')))],
      ['Valeurs fixes conformes',rows.every(r=>r[0]===WAREHOUSE_EXTERNAL_ID&&[4,5,6,9,10].every(j=>r[j]==='.'))]
    ];
    if(checks.some(c=>!c[1]))throw Error('Échec des contrôles de cohérence.');
    return {headers:OUTPUT,rows,anomalies,checks};
  }
  function csv(rows){return '\uFEFF'+rows.map(r=>r.map(v=>/[";\r\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':String(v)).join(';')).join('\n')+'\n';}
  const api={WAREHOUSE_EXTERNAL_ID,INPUT,OUTPUT,parseCSV,detectCSV,validate,convert,csv};
  if(typeof module!=='undefined')module.exports=api;else root.Stock=api;
})(globalThis);
