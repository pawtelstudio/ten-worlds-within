'use strict';
function createPassport(){
  const stamps = [
    ['Atlas','arch','Illustrated Arch',-5],
    ['Italian street','lake','Alpine Lake',3],
    ['Lake and boat','books','The Bookshop',-4],
    ['Bookshop','lisbon','Lisbon',4],
    ['Lisbon','court','Moroccan Courtyard',-5],
    ['Courtyard','desert','Sahara',4],
    ['Sahara','fuji','Mount Fuji',-4],
    ['Fuji','garden','Japanese Garden',3],
    ['Japanese garden','galway','Galway',-5],
    ['Galway','atlas','Back to the Atlas',4]
  ];
  const key='pawtel.ten-worlds.passport.v1';
  const button=document.querySelector('#passport'), dialog=document.querySelector('#journal');
  const get=id=>document.getElementById(id);
  const confirm=dialog.querySelector('.confirm');
  const valid=new Set(stamps.map(s=>s[1]));
  let persistent=true;
  function read(){
    try{
      const data=JSON.parse(localStorage.getItem(key)||'[]');
      return new Set(Array.isArray(data)?data.filter(k=>valid.has(k)):[]);
    }catch{persistent=false;return new Set();}
  }
  let collected=read();
  function save(){
    try{
      if(collected.size)localStorage.setItem(key,JSON.stringify([...collected]));
      else localStorage.removeItem(key);
      persistent=true;
    }catch{persistent=false;}
    refresh();
  }
  function refresh(){
    get('tally').textContent=collected.size+'/10';
    get('stamp-count').textContent=collected.size+' / 10';
    get('save-state').textContent=persistent?'Saved in this browser':'This session only';
    get('clear').disabled=!collected.size;
    button.classList.toggle('complete',collected.size===10);
    if(dialog.open)render();
  }
  // Paint inside a reserved slot. A late image must never replace a newer discovery.
  const icon=get('new-seal'), live=get('earned');
  let generation=0, timer;
  function dismissSeal(){
    generation++;
    clearTimeout(timer);
    button.classList.remove('stamped');
    icon.hidden=true;
  }
  function showSeal(stamp){
    dismissSeal();
    const id=generation;
    live.textContent=stamp[2]+'. Stamp '+collected.size+' of 10.'+(collected.size===10?' Passport complete.':'');
    icon.onload=()=>{
      if(id!==generation || dialog.open || !collected.has(stamp[1]))return;
      icon.hidden=false;
      button.classList.add('stamped');
      timer=setTimeout(dismissSeal,1900);
    };
    icon.src='stamps/'+stamp[1]+'.svg';
  }
  function render(){
    const items=stamps.map(([,id,title,angle],i)=>{
      const item=document.createElement('li');
      const n=String(i+1).padStart(2,'0');
      if(collected.has(id)){
        const art=document.createElement('img');
        art.src='stamps/'+id+'.svg';
        art.alt=n+' · '+title;
        art.style.setProperty('--tilt',angle+'deg');
        art.width=200;art.height=184;
        item.append(art);
      }else{
        const place=document.createElement('span');
        place.className='blank';
        place.textContent=n;
        place.setAttribute('aria-hidden','true');
        item.setAttribute('aria-label','Stamp '+n+', undiscovered');
        item.append(place);
      }
      return item;
    });
    get('marks').replaceChildren(...items);
    const info=get('passport-info');
    const complete=collected.size===10;
    info.textContent=complete?'Ten worlds. One journey.':collected.size?'Every stamp holds a detail you found.':'Your journey starts in the atlas.';
    const sub=document.createElement('span');
    sub.textContent=complete?"You're back where it all began.":collected.size?'Keep exploring to fill the page.':'Zoom into a hidden world to collect your first stamp.';
    info.append(sub);
  }
  function confirmation(enabled){
    for(const node of dialog.querySelectorAll('.book-top,.paper,.book-end')) node.inert=enabled;
    confirm.hidden=!enabled;
    if(enabled) {dialog.scrollTop=0;get('keep').focus({preventScroll:true});}
    else if(dialog.open)(get('clear').disabled?get('close-book'):get('clear')).focus({preventScroll:true});
  }
  button.addEventListener('click',()=>{
    if(dialog.open)return;
    dismissSeal();
    render();
    dialog.showModal();
    dialog.scrollTop=0;
  });
  get('close-book').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{
    if(!confirm.hidden){e.preventDefault();confirmation(false);}
  });
  dialog.addEventListener('close',()=>{
    confirmation(false);
    button.focus({preventScroll:true});
  });
  get('clear').onclick=()=>confirmation(true);
  get('keep').onclick=()=>confirmation(false);
  get('erase').onclick=()=>{dismissSeal();live.textContent="";collected.clear();save();confirmation(false);dialog.scrollTop=0;};
  window.addEventListener('storage',e=>{
    if(persistent && (e.key===key || e.key===null)) {dismissSeal();collected=read();refresh();}
  });
  refresh();
  return {dialog,button,get open(){return dialog.open;},record(label){
    const stamp=stamps.find(s=>s[0]===label);
    if(!stamp || collected.has(stamp[1]))return;
    collected.add(stamp[1]);save();showSeal(stamp);
  }};
}
