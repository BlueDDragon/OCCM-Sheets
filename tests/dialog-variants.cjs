// Stand-ins for conditional OCCM dialogs. No account, upload or network required.
const assert=require('node:assert/strict');
const base='_comp_modal_shell_redesign__';
const share='_collections_components_share_modal__';
const boost='_ui_components_boost_modal__';
const sort='_compose_modals_modals__';
const button=(label,cls='')=>`<button class="_comp_button__base ${cls}">${label}</button>`;
const ok=button('확인','_comp_button__solid');
const cancel=button('취소');
const shell=(heading,body,actions=ok,cls='',title='',footer='')=>
  `<div class="${base}modal ${cls}"><header class="${base}titleWrapper"><h1 class="${base}title ${title}">${heading}</h1></header><div class="${base}body">${body}</div><div class="${base}actions ${footer}">${actions}</div></div>`;
const safety=(content,actions,cls='')=>
  `<div class="modal-root__modal safety-action-modal"><div class="safety-action-modal__top"><div class="safety-action-modal__confirmation">${content}</div></div><div class="safety-action-modal__bottom"><div class="safety-action-modal__actions ${cls}">${actions}</div></div></div>`;
const lead='<div class="interaction-modal__lead"><h1>가입 안내</h1><p>설명</p></div>';
const cases={
  requests:shell('알림 요청','<div class="column-settings"><section><div class="column-settings__row"><label class="setting-toggle"><input type="checkbox"><span class="setting-toggle__label">알림 배너 최소화</span></label></div></section><section><h3>요청</h3></section></div>'),
  ignore:safety('<h1>알림 무시</h1>',button('필터 사용')+'<div class="spacer"></div><div class="safety-action-modal__button-group">'+cancel+button('무시','_comp_button__solid _comp_button__destructive')+'</div>'),
  share:safety(`<h1 class="${share}heading">컬렉션 공유</h1>${button('×',share+'closeButtonDesktop _comp_button__iconOnly')}<div class="${share}preview">미리보기</div><input type="text">`,
    `<div class="${share}shareButtonWrapper">${button('게시물로 공유')}${button('복사')}</div>${button('닫기',share+'closeButtonMobile')}`,share+'actions'),
  sort:shell('첨부 순서 변경',`<div class="${sort}attachmentItem">이미지</div>`,cancel+ok,sort+'attachmentRoot',sort+'title',sort+'footer'),
  boost:shell(`<svg class="${boost}headerIcon"></svg><span>부스트</span><span class="${boost}subheader">단축키 안내</span>`,'게시물',cancel+ok,'',boost+'header'),
  tags:shell('해시태그','<div class="column-settings column-settings__hashtags"><div class="column-settings__row"><div class="column-select__control"><input type="text"></div></div></div>'),
  quote:shell('초안','설명',ok+button('기존 초안을 삭제하고 새 글 작성','_comp_button__solid _comp_button__destructive')+cancel,'','',base+'actionsVertical'),
  check:safety('<h1>인용</h1><p>안내</p><label class="_comp_confirmation_modals__checkbox_wrapper"><input type="checkbox">다시 보지 않기</label>',cancel+ok),
  multiple:safety('<h1>대체 텍스트</h1><p>안내</p>',cancel+'<div class="spacer"></div>'+button('그대로 예약')+ok),
  field:safety('<h1>추가 정보</h1><p>'+'z'.repeat(90)+'</p>',ok),
  login:`<div class="modal-root__modal interaction-modal">${lead}<div class="interaction-modal__login"><div class="interaction-modal__login__input"><input type="text"><button class="button">로그인</button></div></div><p>가입</p></div>`,
  closed:`<div class="modal-root__modal interaction-modal">${lead}<div class="interaction-modal__choices"><div class="interaction-modal__choices__choice"><p>안내</p><a class="button">다른 서버</a></div></div></div>`,
  preview:`<div class="modal-root__modal dialog-modal"><div class="dialog-modal__header">${ok}<h1 class="dialog-modal__header__title">첨부</h1>${cancel}</div><div class="dialog-modal__content"><div class="dialog-modal__content__preview">미리보기</div><form class="dialog-modal__content__form"><textarea></textarea></form></div></div>`,
  collection:'<div class="modal-root__modal dialog-modal"><div class="dialog-modal__header"><h1 class="dialog-modal__header__title">컬렉션</h1></div><div class="dialog-modal__content"><div class="lists-scrollable"><div class="_feat_collection_adder__newCollection">'+ok+'</div></div></div></div>',
  menu:'<div class="modal-root__modal actions-modal"><ul><li class="dropdown-menu__item"><button>항목</button></li></ul></div>',
  ...Object.fromEntries(['video','audio'].map(k=>[k,`<div class="modal-root__modal ${k}-modal"><div class="${k}-modal__container"><div class="${k}-player" style="width:650px;height:80px"></div></div></div>`]))
};
async function checkVariants(p,mount){
  const css=await p.addStyleTag({content:`
    :where(#dialog-check) p {margin:0}
    ._compose_modals_modals__attachmentRoot {min-width:400px;padding:16px 0}
    ._compose_modals_modals__attachmentRoot ._compose_modals_modals__title{padding:0 16px}
    ._comp_modal_shell_redesign__actionsVertical{display:flex;flex-direction:column}
    ._comp_confirmation_modals__checkbox_wrapper {display:flex;margin:16px 0}
    ._collections_components_share_modal__shareButtonWrapper {display:flex;flex-wrap:wrap}
    ._collections_components_share_modal__shareButtonWrapper>button {min-width:220px}
    ._collections_components_share_modal__closeButtonDesktop {position:absolute;top:16px;right:16px}
    .safety-action-modal {position:relative}
    @media(min-width:630.02px){._collections_components_share_modal__closeButtonMobile{display:none}}
    .column-settings__hashtags {margin-top:15px}
    .column-settings {display:flex;flex-direction:column}
    .column-settings section {padding:16px 0}
    .safety-action-modal__button-group {display:flex;flex-grow:1;justify-content:space-between}
    .interaction-modal__lead h1 {display:flex;justify-content:center}
    .interaction-modal__login__input {border:1px solid}
    .dialog-modal__content__form {padding:24px}
    ._feat_collection_adder__newCollection {padding:16px}
    .actions-modal ul {padding-bottom:8px}
  `});
  for(const [key,html] of Object.entries(cases)){
    const errors=await mount.evaluate((host,{key,html})=>{
      host.innerHTML=html;
      const el=host.firstElementChild,box=el.getBoundingClientRect(),pad=Math.min(24,innerWidth*.04);
      const get=s=>el.querySelector(s), rect=s=>get(s).getBoundingClientRect();
      const style=s=>getComputedStyle(get(s)), errors=[];
      const near=(x,y)=>{if(Math.abs(x-y)>1)errors.push([x,y])};
      if(el.scrollWidth>el.clientWidth+1 || box.width>host.clientWidth || box.bottom>innerHeight+1) errors.push('overflow');
      if(get('h1')){
        near(rect('h1').top,box.top+pad);near(rect('h1').left,box.left+pad);
      }
      if(key==='share'){
        const r=rect('._collections_components_share_modal__closeButtonDesktop');
        near(r.width,innerWidth>630?36:0);
        if(r.width){near(r.right,box.right-pad);near(r.top,box.top+pad)}
        else near(rect('._collections_components_share_modal__closeButtonMobile').bottom,box.bottom-pad);
      }
      if(key==='tags'){near(rect('.column-settings').top,rect('h1').bottom+16);near(parseFloat(style('input').borderWidth),0)}
      if(key==='sort')near(rect('button').bottom,box.bottom-pad);
      if(key==='requests')near(rect('h3').top,rect('.column-settings__row').bottom+16);
      if(key==='ignore'){
        const last=rect('._comp_button__destructive');
        near(last.right,box.right-pad);near(last.bottom,box.bottom-pad);
      }
      if(key==='quote')near(rect('button:last-child').top,rect('button:nth-child(2)').bottom+8);
      if(key==='check')near(rect('button').top,rect('label').bottom+16);
      if(key==='multiple' && style('.spacer').display!=='none')errors.push('spacer');
      if(key==='boost')near(rect('svg').width,20);
      if(key==='login')near(parseFloat(style('.interaction-modal__login__input').borderWidth),0);
      if(key==='closed'||key==='login')near(rect('p').top,rect('h1').bottom+16);
      if(key==='preview')near(rect('form').top,rect('.dialog-modal__content__preview').bottom+16);
      if(key==='collection')near(rect('button').left,box.left+pad);
      if(key==='menu')near(parseFloat(style('ul').paddingBottom),0);
      if(['video','audio'].includes(key)){
        near(rect('.'+key+'-player').width,Math.min(650,box.width));
        if(getComputedStyle(el).backgroundColor!=='rgb(23, 25, 29)')errors.push('canvas');
      }
      return errors;
    },{key,html});
    assert.deepEqual(errors,[],key+' '+p.viewportSize().width+' '+JSON.stringify(errors));
  }
  await css.evaluate(e=>e.remove());
}
module.exports={checkVariants, count:Object.keys(cases).length};
