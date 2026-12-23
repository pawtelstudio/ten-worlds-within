'use strict';
{
  const films=Array.from(document.querySelectorAll('video'));
  for(const film of films)film.addEventListener('play',()=>{
    for(const other of films)if(other!==film&&!other.paused)other.pause();
  });
  document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>{
    for(const film of films)if(!film.paused&&!film.closest(link.hash))film.pause();
  }));
}
