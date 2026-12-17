const assert=require('node:assert/strict');
async function folded(area,count=1){
  const controls=area.locator('.occ-fold[data-kind=emoji]');
  await controls.first().waitFor({state:'visible'});
  assert.deepEqual(await controls.allTextContents(),Array(count).fill('[이모지]'));
  assert.equal(await area.locator('.occ-unicode-emoji:visible').count(),0);
  return controls.first();
}
async function search(p){
  const title=p.locator('main ._comp_column_header__title').first();
  const menu=p.locator('main .search__popout');
  const input=p.locator('main form.search input').first();
  await title.evaluate(el=>el.textContent='"💔"에 대한 검색');
  await input.fill('🌸');
  await menu.evaluate(el=>{
    el.innerHTML=['게시물','프로필'].map(label=>'<button type="button" class="search__popout__menu__item"><mark>🌸</mark>에 맞는 '+label+'</button>').join('')+
      '<div class="search__popout__menu__item" role="button"><span>최근 💔</span><button class="icon-button" type="button">삭제</button></div>';
    el.onmousedown=el.onclick=()=>el.dataset.selected='yes';
    el.querySelector('.icon-button').onclick=e=>{e.stopPropagation();e.currentTarget.parentElement.remove()};
  });
  await folded(title);
  await folded(menu,3);
  const suggestions=menu.locator('button.search__popout__menu__item');
  const toggle=await folded(suggestions.first().locator('mark'));
  const profile=await folded(suggestions.last().locator('mark'));
  assert.equal(await suggestions.locator('button').count(),0);
  await toggle.click();
  assert.equal(await input.inputValue(),'🌸');
  assert(await input.evaluate(el=>document.activeElement===el));
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await toggle.press('Space');
  await profile.press('Enter');
  assert.equal(await profile.getAttribute('aria-expanded'),'true');
  await profile.click();
  await folded(menu,3);
  assert.equal(await menu.getAttribute('data-selected'),null);
  await menu.locator('mark').first().evaluate(el=>el.firstChild.data='👩🏽‍💻');
  await p.waitForSelector('mark .occ-fold[title="👩🏽‍💻"]');
  await folded(menu,3);
  const remove=menu.locator('button.icon-button');
  assert.deepEqual(await remove.evaluate(b=>[getComputedStyle(b,'::before').content,b.innerText,
    getComputedStyle(b,'::after').content]),['"["','삭제','"]"']);
  await remove.evaluate(b=>{b.setAttribute('aria-label','최근 검색 기록 삭제');b.innerHTML='<svg></svg>'});
  await remove.locator('svg').waitFor({state:'hidden'});
  assert.equal(await remove.evaluate(b=>getComputedStyle(b,'::before').content),'"[삭제"');
  assert.equal(await suggestions.first().getAttribute('data-occ-body-button'),null);
  await remove.click();
  await folded(menu,2);
  await suggestions.first().click({position:{x:10,y:10}});
  assert.equal(await menu.getAttribute('data-selected'),'yes');
  await menu.evaluate(el=>{el.onmousedown=el.onclick=null;el.textContent='추천'});
  await input.fill('');
  await title.evaluate(el=>el.textContent='검색');
}
async function dm(p){
  const room=p.locator('.dm-chat-room-item').first();
  await room.evaluate(el=>{
    el.onclick=e=>{e.preventDefault();el.dataset.visited='yes'};
    el.querySelector('.dm-chat-room-item__name').textContent='방 🌸';
    el.querySelector('.dm-chat-room-item__preview').textContent='💙💙💙';
  });
  const info=p.locator('.dm-chat-room-header__info').first();
  const body=p.locator('.dm-message-bubble').first();
  await info.evaluate(el=>el.textContent='방 🌸');
  await body.evaluate(el=>el.innerHTML='메시지 👨‍👩‍👧‍👦 <a href="#test">💙</a>');
  await folded(info);
  await folded(body,2);
  await folded(room.locator('.dm-chat-room-item__name'));
  const toggle=await folded(room.locator('.dm-chat-room-item__preview'),3);
  assert.equal(await p.locator('.dm-chat-room-list__items > .occ-fold[data-kind=emoji]').count(),0);
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.equal(await room.getAttribute('data-visited'),null);
  const preview=room.locator('.dm-chat-room-item__preview');
  const longText='최근 메시지 테스트 길이가 긴 미리보기 💙💙💙';
  await preview.evaluate((el,text)=>el.textContent=text,longText);
  await folded(preview,3);
  const narrow=await preview.evaluate(el=>{
    const cell=el.getBoundingClientRect();
    const buttons=[...el.querySelectorAll('.occ-fold')];
    return {
      width:cell.width,
      overflow:el.scrollWidth>el.clientWidth && getComputedStyle(el).textOverflow==='ellipsis',
      fragments:buttons.map(b=>b.getClientRects().length),
      singleLine:buttons.every(b=>b.getBoundingClientRect().top===buttons[0].getBoundingClientRect().top)
        && cell.height<2*parseFloat(getComputedStyle(el).lineHeight)
    };
  });
  assert.deepEqual(narrow,{width:132,overflow:true,fragments:[1,1,1],singleLine:true});
  const original=p.viewportSize();
  const shell=p.locator('.dm-shell');
  await shell.evaluate(el=>el.classList.remove('dm-shell--room-open'));
  await p.setViewportSize({width:760,height:880});
  await p.waitForSelector('html[data-occ-dm=list]');
  await folded(preview,3);
  assert(await preview.evaluate(el=>{
    const cell=el.getBoundingClientRect();
    return [...el.querySelectorAll('.occ-fold')].every(btn=>{
      const r=btn.getBoundingClientRect();
      return r.width>0 && r.left>=cell.left && r.right<=cell.right;
    });
  }));
  await room.locator('.dm-chat-room-item__time').click();
  assert.equal(await room.getAttribute('data-visited'),'yes');
  await shell.evaluate(el=>el.classList.add('dm-shell--room-open'));
  await p.setViewportSize(original);
  await p.waitForSelector('html[data-occ-dm=both]');
  console.log('Search heading, suggestions, recent queries and DM emoji at desktop and 760px passed');
}
module.exports={search,dm,folded};
