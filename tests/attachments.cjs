const assert=require('node:assert/strict');
const action=name=>`<button type="button" class="_comp_button__iconOnly _comp_button__expandHitArea"><svg></svg><span class="sr-only">${name}</span></button>`;
const media=`<div class="_feat_compose__attachments"><div class="_compose_components_attachments__mediaRoot _comp_status_image__mediaRoot _comp_status_image__mediaSingle">
<div class="_comp_status_image__image"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'/%3E">
<button type="button" class="_compose_components_attachments__mediaMenuAltButton _comp_button__base _comp_button__solid _comp_button__media"><span class="_comp_button__label">ALT</span></button>
<div class="_compose_components_attachments__mediaMenuButtons">${action('모든 미디어 흐리게')+action('이미지 제거')}</div></div>
<div class="_compose_components_attachments__mediaSpoilerShowButton">게시하면 미디어가 흐리게 표시됩니다<button type="button">실행 취소</button></div></div></div>`;
module.exports=async(p,width)=>{
  const css=await p.addStyleTag({content:`._compose_components_attachments__mediaRoot{aspect-ratio:1}
    ._compose_components_attachments__mediaMenuAltButton,._compose_components_attachments__mediaMenuButtons{position:absolute;top:0}
    ._comp_status_image__image{color-scheme:dark}
    ._comp_button__solid::before{border:1px solid black}
    ._feat_compose__calloutWrapper{gap:4px}
    ._comp_callout_redesign__content{margin-left:-24px}
    ._compose_components_attachments__mediaSpoilerShowButton{justify-content:center;background:#eee}
    .sr-only{position:absolute;clip:rect(0,0,0,0);width:1px;height:1px;overflow:hidden}`});
  await p.evaluate(html=>{
    document.querySelector('main ._feat_compose__textareaWrapper').insertAdjacentHTML('beforeend',html);
    document.querySelector('main footer').insertAdjacentHTML('beforebegin','<div class="_feat_compose__calloutWrapper"><div class="_comp_callout_redesign__rootLarge"><div class="_comp_callout_redesign__content"><svg></svg><div class="_comp_callout_redesign__textWrapper">첨부파일에 대체 텍스트가 없습니다.</div></div></div></div>');
  },media);
  const root=p.locator('main ._comp_status_image__image');
  const toggle=root.locator('.occ-fold');
  await toggle.waitFor({timeout:3000});
  for(const open of [false,true]){
    if(open)await toggle.evaluate(b=>b.click());
    const {offsets,inset,results}=await root.evaluate((el,open)=>{
      const buttons=[...el.querySelectorAll('button')];
      const boxes=buttons.map(b=>b.getBoundingClientRect());
      const img=el.querySelector('img').getBoundingClientRect();
      const notice=document.querySelector('main ._comp_callout_redesign__textWrapper');
      const blur=document.querySelector('main ._compose_components_attachments__mediaSpoilerShowButton');
      const ref=getComputedStyle(document.querySelector('main footer button'));
      const textOffset=element=>{
        const range=document.createRange();
        range.selectNodeContents(element.firstChild);
        return range.getClientRects()[0].left-el.getBoundingClientRect().left;
      };
      const inset=parseFloat(getComputedStyle(el).getPropertyValue('--occ-cell-x'));
      const results=[
        buttons.every(b=>getComputedStyle(b).color===ref.color&&getComputedStyle(b).borderRightColor===ref.borderRightColor),
        getComputedStyle(buttons[1],'::before').borderLeftWidth==='0px',
        getComputedStyle(blur).backgroundColor==='rgba(0, 0, 0, 0)', 
        boxes.length===4,el.scrollWidth<=el.clientWidth,
        boxes.every((b,i)=>b.width>1 && b.height>1 && boxes.slice(i+1).every(c=>c.left>=b.right||c.top>=b.bottom)),
        buttons.slice(1).every(b=>getComputedStyle(b,'::before').content==='"["'&&getComputedStyle(b,'::after').content==='"]"'),
        [...el.querySelectorAll('.sr-only')].every(s=>s.offsetWidth>1),
        open?img.height>0&&boxes.every(b=>b.bottom<=img.top):img.height===0&&el.offsetHeight<200,
        !document.querySelector('main ._feat_compose__calloutWrapper svg').getClientRects().length
      ];
      return {offsets:[textOffset(notice),textOffset(blur)],inset,results};
    },open);
    assert.deepEqual(offsets,[inset,inset],`Attachment offsets at ${width}px, expanded=${open}: ${offsets.join(', ')}px`);
    if(process.env.OCC_PREVIEW)await p.screenshot({path:process.env.OCC_PREVIEW+'-media-'+width+'-'+open+'.png'});
    assert(results.every(Boolean),width+' '+open+' '+JSON.stringify(results));
  }
  // OCCM renders the shared controls inside the second attachment.
  const grid=p.locator('main ._compose_components_attachments__mediaRoot');
  await grid.evaluate((g,actions)=>{
    g.classList.replace('_comp_status_image__mediaSingle','_comp_status_image__mediaGrid');
    const row=g.firstElementChild;
    row.querySelector('.occ-fold').click();
    row.querySelector('button._comp_button__iconOnly').remove();
    for(let n=0;n<2;n++){
      const copy=row.cloneNode(true);
      copy.querySelector('.occ-fold').remove();
      row.after(copy);
    }
    g.children[1].querySelector('._compose_components_attachments__mediaMenuButtons').insertAdjacentHTML('afterbegin',actions);
  },action('모든 미디어 흐리게')+action('이미지 순서 바꾸기'));
  await grid.locator('.occ-fold').nth(2).waitFor({state:'attached'});
  await grid.locator('.occ-fold').nth(1).evaluate(b=>b.click());
  const multi=await grid.evaluate(g=>{
    const rect=e=>e.getBoundingClientRect();
    const [first,second,third]=g.children;
    const [blur,sort,remove]=second.querySelectorAll('._compose_components_attachments__mediaMenuButtons button');
    return [rect(blur).bottom<=rect(first).top,rect(sort).bottom<=rect(first).top,
      rect(first).bottom<=rect(remove).top,rect(remove).bottom<=rect(second.querySelector('img')).top,
      rect(second.querySelector('img')).bottom<=rect(third).top,g.scrollWidth<=g.clientWidth+1];
  });
  if(process.env.OCC_PREVIEW)await p.screenshot({path:process.env.OCC_PREVIEW+'-multi-'+width+'.png'});
  assert(multi.every(Boolean),width+' multi '+JSON.stringify(multi));
  const list=p.locator('#test-sort');
  await p.evaluate(()=>{
    const ol=document.createElement('ol');
    ol.id='test-sort';
    ol.innerHTML='<li role="button" class="_compose_modals_modals__attachmentItem"><button type="button">드래그</button><img></li>'.repeat(3);
    document.querySelector('#mastodon').append(ol);
  });
  await list.locator('.occ-fold').nth(2).waitFor({state:'attached'});
  for(let i=0;i<4;i++){
    await list.evaluate(ol=>ol.prepend(ol.lastElementChild));
    assert(await list.evaluate(ol=>ol.children.length===3 && [...ol.children].every(li=>
      li.querySelectorAll('.occ-fold').length===1 &&
      li.querySelector('.occ-fold').getAttribute('aria-controls')===li.querySelector('img').id)));
  }
  await list.evaluate(ol=>ol.remove());
  await p.locator('main ._feat_compose__attachments,main ._feat_compose__calloutWrapper').evaluateAll(nodes=>nodes.forEach(n=>n.remove()));
  await css.evaluate(s=>s.remove());
};
