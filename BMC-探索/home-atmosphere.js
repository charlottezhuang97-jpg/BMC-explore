/* Pointer position is applied once per animation frame, without triggering layout writes. */
(() => {
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('#wm .shell > main').forEach(card=>{
    let frame=0,point=null;
    card.addEventListener('pointermove',event=>{
      if(event.pointerType==='touch'||reduced.matches||document.querySelector('#wm').dataset.activeView!=='home')return;
      point={x:event.clientX,y:event.clientY};
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;if(!point)return;const rect=card.getBoundingClientRect();
        card.style.setProperty('--halo-x',`${point.x-rect.left}px`);
        card.style.setProperty('--halo-y',`${point.y-rect.top}px`);
        card.classList.add('has-pointer-halo');
      });
    });
    function leave(){point=null;cancelAnimationFrame(frame);frame=0;card.classList.remove('has-pointer-halo');}
    card.addEventListener('pointerleave',leave);card.addEventListener('pointercancel',leave);
    reduced.addEventListener('change',leave);
  });
})();
