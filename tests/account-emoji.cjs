const assert=require('node:assert/strict');

// Search and reaction lists link the whole account. Followers link just the title.
module.exports=async function checkAccountEmoji(p,row){
  const original=p.viewportSize();
  const link=row.locator('.account__display-name, ._comp_lockup__title a');
  await link.evaluate(a=>{
    a.href='#profile';
    a.onclick=e=>{e.preventDefault();a.dataset.visits=String(Number(a.dataset.visits||0)+1)};
    const name=document.createElement('span');
    name.className=a.matches('.account__display-name')?'display-name__html':'_comp_account_list_item__displayName';
    name.textContent='계정 💔';
    const host=a.querySelector('.account__contents')||a;
    host.firstChild.replaceWith(name);
    name.style.cssText='display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  });
  const avatar=row.locator('.occ-fold[data-kind=avatars]');
  const emojis=row.locator('.occ-fold[data-kind=emoji]');
  const name=link.locator('.display-name__html,._comp_account_list_item__displayName');
  const check=async count=>{
    await emojis.nth(count-1).waitFor({state:'visible'});
    await row.scrollIntoViewIfNeeded();
    assert.equal(await emojis.count(),count);
    const errors=await row.evaluate(row=>{
      const errors=[];
      const rect=e=>e.getBoundingClientRect();
      const a=rect(row.querySelector('.occ-fold[data-kind=avatars]'));
      const b=rect(row.querySelector('.account__contents,._comp_lockup__main'));
      const controls=[...row.querySelectorAll('.occ-fold')];
      for(const [i,button] of controls.entries()){
        const r=rect(button);
        if(button.dataset.kind==='emoji' && (r.left<a.right || r.left<b.left || r.right>b.right+1 ||
           r.top<b.top-1 || r.bottom>b.bottom+1 || button.getClientRects().length!==1))errors.push('outside name '+i);
        if(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)!==button)errors.push('blocked '+i);
        for(const other of controls.slice(i+1)){
          const s=rect(other);
          if(r.left<s.right && s.left<r.right && r.top<s.bottom && s.top<r.bottom)errors.push('overlap '+i);
        }
      }
      return errors;
    });
    assert.deepEqual(errors,[]);
  };
  await check(1);
  await name.evaluate(n=>n.insertAdjacentHTML('beforeend','<img class="emojione" alt=":test:" width="18" height="18">'));
  for(const width of [1440,360]){
    await p.setViewportSize({width,height:900});
    await check(2);
    await avatar.click();
    assert.equal(await avatar.getAttribute('aria-expanded'),'true');
    await check(2);
    await avatar.click();
    for(const i of [0,1]){
      await emojis.nth(i).click();
      assert.equal(await emojis.nth(i).getAttribute('aria-expanded'),'true');
      assert.equal(await emojis.nth(1-i).getAttribute('aria-expanded'),'false');
      await check(2);
      await emojis.nth(i).press(i?'Enter':'Space');
      assert.equal(await emojis.nth(i).getAttribute('aria-expanded'),'false');
    }
  }
  // Reuse the same row with a long name and adjacent Unicode graphemes.
  await name.evaluate(n=>n.textContent='긴닉네임'.repeat(6)+'💔👩🏽‍💻');
  await check(2);
  assert.deepEqual(await emojis.allTextContents(),['[이모지]','[이모지]']);
  await emojis.last().click();
  assert.equal(await emojis.first().getAttribute('aria-expanded'),'false');
  assert.equal(await emojis.last().getAttribute('aria-expanded'),'true');
  await check(2);
  await emojis.last().click();
  assert.equal(await link.getAttribute('data-visits'),null);
  await name.click({position:{x:5,y:8}});
  assert.equal(await link.getAttribute('data-visits'),'1');
  await p.setViewportSize(original);
};
