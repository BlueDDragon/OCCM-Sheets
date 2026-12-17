// Match OCCM's nested Title component and keep the native order of its controls.
const assert=require('node:assert/strict');
const icon='<button type="button" class="_comp_button__base _comp_button__ghost _comp_button__iconOnly" aria-label="닫기">×</button>';
const action=(text,variant='ghost')=>`<button type="button" class="_comp_button__base _comp_button__${variant} _comp_button__accent">${text}</button>`;
const closeIcon=cls=>icon.replace('_comp_button__base',cls+' _comp_button__base');
const title=(text,close='')=>`<header class="_comp_modal_shell_redesign__titleWrapper"><h1 class="_comp_modal_shell_redesign__title">${text}</h1>${close}</header>`;
const fields=(label,values)=>`<fieldset><legend>${label}</legend><div class="_compose_components_schedule__fields">${values.map(value=>`<div class="_comp_form_fields_select__wrapper"><select class="_comp_form_fields_select__select"><option>${value}</option></select></div>`).join('')}</div></fieldset>`;
const shell='_comp_modal_shell_redesign__modal';
const schedule=(list=false)=>`<form class="${shell} _compose_components_schedule__modal ${list?'_compose_components_schedule__listModal':''}">
  <header class="_compose_components_schedule__header">${list?icon.replace('×','←').replace('닫기','돌아가기'):icon}
    ${title(list?'예약 게시물':'예약하기')}
    ${list?action('편집'):action('확인','solid').replace('type="button"','type="submit"')}</header>
  ${list?'<div class="_compose_components_schedule__list"><div class="_compose_components_schedule__empty">예약한 게시물이 없습니다.</div></div>':
    `<div class="_compose_components_schedule__body">${fields('날짜',['2026','12','18'])}<input type="date" value="2026-12-18">${fields('시간',['10','00','AM'])}<div>시간대<br>Asia/Seoul</div></div>`}
  <footer class="_compose_components_schedule__actions">${action(list?'새로고침':'예약 게시물')}</footer>
</form>`;
const legacy=(edit)=>`<div class="modal-root__modal dialog-modal"><div class="dialog-modal__header">
  ${edit?action('완료','solid'):closeIcon('dialog-modal__header__close')}<h1 class="dialog-modal__header__title">첨부 정보</h1>${edit?action('취소'):''}</div>
  <div class="dialog-modal__content">내용</div></div>`;
const cards={
  schedule:schedule(),list:schedule(true),
  notification:`<div class="${shell}">${title('알림 설정',closeIcon('_comp_modal_shell_redesign__closeButton'))}<div class="_comp_modal_shell_redesign__body">알림 표시</div><div class="_comp_modal_shell_redesign__actions">${action('완료','solid')}</div></div>`,
  editor:legacy(true),adder:legacy(false),
  confirmation:`<div class="modal-root__modal safety-action-modal"><div class="safety-action-modal__top"><div class="safety-action-modal__confirmation"><h1>삭제할까요?</h1><p style="margin:0">확인 안내</p></div></div><div class="safety-action-modal__bottom"><div class="safety-action-modal__actions">${action('취소')}${action('삭제','destructive _comp_button__solid')}</div></div></div>`,
  report:`<div class="modal-root__modal report-dialog-modal"><div class="report-modal__target">${icon.replace('_comp_button__base','report-modal__close _comp_button__base')}신고</div><div class="report-dialog-modal__container"><h1 class="report-dialog-modal__title">신고 사유</h1><div class="report-dialog-modal__actions">${action('다음','solid')}</div></div></div>`,
  ...Object.fromEntries(['dm-new-chat-modal','dm-room-settings-modal','account-switcher__manage'].map(name=>{
    const sep=name.startsWith('dm')?'__':'-';
    return [name,`<div class="${name+sep+(sep==='-'?'modal':'content')}"><div class="${name+sep}header"><h1 class="${name+sep}title">설정</h1>${closeIcon(name+sep+(sep==='-'?'close':'close-btn'))}</div><div class="${sep==='-'?'account-switcher__manage-list':''}">내용</div></div>`];
  }))
};
async function checkDialogs(p){
  const original=p.viewportSize();
  const initialSize=await p.evaluate(()=>document.documentElement.style.getPropertyValue('--occ-size'));
  const mount=await p.evaluateHandle(()=>{
    const host=document.createElement('div');
    host.id='dialog-check';
    host.style.cssText='position:fixed;inset:0;display:grid;grid-template-columns:minmax(0,1fr);place-items:center;z-index:2147483647;background:#666;padding:12px';
    document.body.append(host);
    return host;
  });
  const base=await p.addStyleTag({content:`
    #dialog-check {--space-2:8px;--space-3:12px;--space-4:16px;--space-5:20px}
    :where(#dialog-check)>* {width:min(512px,100%);box-sizing:border-box}
    :where(#dialog-check) .report-modal__target {display:block}
    .account-switcher__manage-list {margin-inline-end:-28px;padding-inline-end:28px}
    .dm-empty-conversation button {margin-top:8px}
    :where(#dialog-check) .safety-action-modal {display:flex;flex-direction:column}
    :where(#dialog-check) .safety-action-modal__top {display:flex;flex-direction:column}
    :where(#dialog-check) fieldset {margin:0;min-width:0;padding:0;border:0}
    :where(#dialog-check) select {width:100%}
    :where(#dialog-check) ._compose_components_schedule__fields {display:grid}
    :where(#dialog-check) ._compose_components_schedule__body {display:flex;flex-direction:column}
    :where(#dialog-check) ._comp_modal_shell_redesign__titleWrapper {padding:16px}
    :where(#dialog-check) ._compose_components_schedule__header {display:flex;padding:12px 16px}
    :where(#dialog-check) .dialog-modal__header {display:flex;flex-direction:row-reverse}
    :where(#dialog-check) .dialog-modal__header__title {font-size:16px}
    :where(#dialog-check) .account-switcher__manage-modal {padding:var(--account-switcher-manage-vertical-padding) var(--account-switcher-manage-horizontal-padding)}
  `});
  for(const [width,height,font] of [[1440,900,14],[360,640,24]]){
    await p.setViewportSize({width,height});
    // Popup size and title height are derived on the root, as in the format bar.
    await p.evaluate(size=>document.documentElement.style.setProperty('--occ-size',size+'px'),font);
    for(const [key,html] of Object.entries(cards)){
      await mount.evaluate((host,html)=>{host.innerHTML=html},html);
      const card=p.locator('#dialog-check > :first-child');
      if(key==='schedule') assert.equal(await card.evaluate(el=>getComputedStyle(el).fontSize),font+'px');
      const pos=await card.evaluate(el=>{
        const rect=node=>node?.getBoundingClientRect().toJSON();
        return {box:rect(el),title:rect(el.querySelector('.report-modal__target,h1')),
          body:rect(el.querySelector('._compose_components_schedule__body,._compose_components_schedule__list,.dialog-modal__content')),
          buttons:[...el.querySelectorAll('button')].map(rect),overflow:el.scrollWidth-el.clientWidth};
      });
      const {box,title,body,buttons:b}=pos;
      const pad=Math.min(24,width*.04);
      const near=(x,y)=>assert(Math.abs(x-y)<1,key+' '+width+' '+x+' vs '+y);
      assert(pos.overflow<=1 && box.bottom<=height+1 && box.right<=width+1,key+JSON.stringify(pos));
      if(key!=='report') {near(title.left,box.left+pad);near(title.top,box.top+pad)}
      if(!['confirmation','editor'].includes(key)){
        near(b[0].width,36);near(b[0].height,36);near(b[0].top,box.top+pad);
        near(b[0].right,box.right-pad);
      }
      if(key==='report'){
        const gap=await card.evaluate(el=>el.querySelector('h1').getBoundingClientRect().top-
          el.querySelector('.report-modal__target').getBoundingClientRect().bottom);
        near(gap,0);
      }
      if(['schedule','list'].includes(key)){
        near(b[0].right,box.right-pad);
        near(b[0].top,title.top);
        near(b[1].bottom,box.bottom-pad);
        near(b[1].right,box.right-pad);
        near(b[2].left,title.left);
        near(b[2].top,b[1].top);
        near(body.left,title.left);
        near(body.top,Math.max(title.bottom,b[0].bottom)+16);
        assert(body.height>=(key==='list'?20:60) && body.bottom<=b[1].top);
      }
      if(['notification','confirmation','report'].includes(key)) near(b.at(-1).right,box.right-pad);
      if(key==='confirmation') {
        const warning=await card.locator('._comp_button__destructive').evaluate(e=>getComputedStyle(e).color);
        assert(['rgb(179, 38, 30)','rgb(255, 180, 171)'].includes(warning),warning);
        near(b[0].top,title.bottom+16+font*1.5+16);
      }
      if(key==='editor') {near(b[0].right,box.right-pad);near(b[0].top,b[1].top);assert(body.bottom<b[0].top)}
      if(process.env.OCC_PREVIEW) await card.screenshot({path:process.env.OCC_PREVIEW+'-'+key+'-'+width+'.png'});
      if(key==='list'){
        const result=await card.evaluate(el=>{
          const list=el.querySelector('._compose_components_schedule__list');
          list.innerHTML='<div class="_compose_components_schedule__item"><button>예약 게시물</button></div>'.repeat(60);
          const footer=el.querySelector('footer');
          const y=footer.getBoundingClientRect().top;
          list.scrollTop=list.scrollHeight;
          return list.scrollTop>0 && y===footer.getBoundingClientRect().top &&
            footer.getBoundingClientRect().bottom<=innerHeight && list.getBoundingClientRect().bottom<=y;
        });
        assert(result,'Long lists must scroll independently of footer actions');
      }
      if(key==='schedule'){
        const aux=card.locator('footer button');
        assert.notEqual(await aux.evaluate(e=>getComputedStyle(e).borderColor),'rgba(0, 0, 0, 0)');
        await card.evaluate(el=>{
          el.addEventListener('submit',e=>{e.preventDefault();el.dataset.submitted='true'});
        });
        await card.locator('[type=submit]').click();
        assert.equal(await card.getAttribute('data-submitted'),'true');
      }
    }
    await require('./dialog-variants.cjs').checkVariants(p,mount);
  }
  for(const kind of ['dm-new-chat-modal','dm-room-settings-modal']){
    await mount.evaluate((host,kind)=>{
      host.innerHTML='<main class="_comp_columns_area__main dm-empty-conversation" style="width:200px;height:120px;contain:paint;overflow:hidden"><div class="'+kind+'"><div class="'+kind+'__content"><div>DM</div><div class="dm-new-chat-modal__footer"><button class="dm-new-chat-modal__submit-btn">시작</button></div></div></div></main>';
    },kind);
    const centered=await p.locator('#dialog-check .'+kind).evaluate(e=>{
      const r=e.getBoundingClientRect(),c=e.firstElementChild.getBoundingClientRect();
      const gap=e.querySelector('button').getBoundingClientRect().top-e.firstElementChild.firstElementChild.getBoundingClientRect().bottom;
      return gap===16 && !r.x && !r.y && r.width===innerWidth && r.height===innerHeight &&
        Math.abs(c.left+c.right-innerWidth)<1 && Math.abs(c.top+c.bottom-innerHeight)<1;
    });
    assert(centered,kind+' must escape column containment');
  }
  await base.evaluate(el=>el.remove());
  await mount.evaluate(el=>el.remove());
  await p.evaluate(size=>document.documentElement.style.setProperty('--occ-size',size),initialSize);
  await p.setViewportSize(original);
  console.log('Dialog placement across',Object.keys(cards).length+require('./dialog-variants.cjs').count,'structures at desktop and compact widths passed');
}
module.exports={checkDialogs,schedule};
