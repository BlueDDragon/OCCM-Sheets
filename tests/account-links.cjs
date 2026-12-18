const assert=require('node:assert/strict');

// OCCM stretches the title anchor over its positioned wrapper. Reproduce the
// native rule and click coordinates so a different row intercepting is visible.
module.exports=async function checkAccountLinks(p,route){
  const original=p.viewportSize();
  const style=await p.addStyleTag({content:`
    .item-list, ._comp_account_list_item__main {position:relative}
    ._comp_lockup__title a.focusable::before {content:"";position:absolute;inset:0}
  `});
  const rows=p.locator('main .item-list [data-occ-result]');
  const count=await rows.count();
  assert(count>=2);
  await rows.evaluateAll(rows=>rows.forEach((row,i)=>{
    const link=row.querySelector('._comp_lockup__title a,.account__display-name');
    link.classList.add('focusable');
    link.href='#profile-'+i;
  }));
  for(const width of [1440,360]){
    await p.setViewportSize({width,height:900});
    for(let i=0;i<count;i++){
      const row=rows.nth(i);
      await row.scrollIntoViewIfNeeded();
      const targets=row.locator('._comp_lockup__title,._comp_lockup__subtitle,.account__contents,.account__details');
      assert.equal(await targets.count(),2);
      for(const target of await targets.all()){
        const box=await target.boundingBox();
        await p.evaluate(()=>history.replaceState(history.state,'',location.pathname+location.search));
        await p.mouse.click(box.x+6,box.y+Math.min(8,box.height/2));
        assert.equal(await p.evaluate(()=>location.hash),'#profile-'+i,route+' '+width+' '+await target.getAttribute('class'));
      }
      assert(await row.evaluate(row=>[...row.querySelectorAll('button,.account__relationship a,._comp_account_list_item__button a,ul')].every(el=>{
        const b=el.getBoundingClientRect();
        if(!b.width||!b.height)return true;
        return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      })),route+' '+width+' blocked controls or stats');
    }
  }
  await p.evaluate(()=>history.replaceState(history.state,'',location.pathname+location.search));
  await style.evaluate(s=>s.remove());
  await p.setViewportSize(original);
};
