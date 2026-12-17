// Runs in the extension's isolated world. Keep media addresses out of storage.
function createOccMedia(state, protectedContent) {
  const gallery='._comp_status_attachments__galleryWrapper,.media-gallery';
  const card='._comp_card__root:not(.notification-group ._comp_card__root:has(> ._comp_status_quote__body)),.preview-card,.status-card,.status-card-video';
  const avatar=[
    '._comp_status_header__avatar','._comp_account_header__avatarWrapper','.account__avatar-wrapper',
    '.account__avatar','.account-card__title__avatar','.account-switcher__manage-avatar',
    '.dm-chat-room-item__avatar','.dm-message-item__avatar','.dm-chat-room-header__avatar',
    '.dm-new-chat-modal__result-avatar','.dm-room-avatar','.dm-room-settings-modal__member-avatar',
    '.conversation__avatar','.avatar-group','.notification__report__avatar'
  ].join(',');
  const banner='._comp_account_header__header,.parallax,.account-card__header';
  const upload='.compose-form__uploads,.dm-message-compose__media-preview,[class*="compose_upload"],[class*="upload_preview"],.upload-preview';
  const emojiWrapper='span.emojione,span.custom-emoji,span[role="img"][data-emoji]';
  const emoji=emojiWrapper+',.occ-unicode-emoji,img.emojione,img.emoji,img.custom-emoji,img.custom_emoji,img[data-emoji],picture:has(img.emojione,img.emoji,img[src*="/custom_emojis/"]),img[src*="/custom_emojis/"],img[src*="/emoji/"]';
  const dm='.dm-message-bubble__attachments';
  const tile=".account-gallery__container > article";
  const blocks=[tile,gallery,card,avatar,banner,dm,emojiWrapper,'.attachment-list,.video-player,.audio-player,.story__thumbnail,.account-gallery__item,.sticker,picture'].join(',');
  const background='[style*="background" i],.status-card__image,[class*="thumbnail" i],[class*="previewImage"]';
  const targets=[blocks,'img,video,audio',background,emoji].join(',');
  const ignore=[
    '#occ-bar','#occ-tabs','#occ-settings','.media-modal','.zoomable-image','.video-modal',
    '.audio-modal__container','.emoji-picker-dropdown__menu','.emoji-mart','.dm-message-compose__emoji-picker',
    '[contenteditable=true]','.occ-fold','.occ-source','[role=toolbar] .icon','img.icon','img.logo','svg',
    // A reaction is a single action, including its custom emoji and live count.
    '.announcements .reactions-bar__item'
  ].join(',');
  // Notification rows handle clicks themselves but contain real controls.
  // Keep each toggle in its own cell while still stepping outside links.
  const interactive='a,button,[role=button]:not(.notification-group,.notification-ungrouped),[role=link],label';
  // A name may share its link with the avatar. Keep emoji beside the
  // corresponding text, leaving the avatar as the only column A toggle.
  const accountText='.account__info-wrapper .account__display-name,._comp_account_list_item__main ._comp_lockup__title,._comp_account_list_item__displayName';
  const rowText=accountText+',.search__popout__menu__item > mark,.search__popout__menu__item > span,.dm-chat-room-item__name,.dm-chat-room-item__preview,.dm-chat-room-header__info';
  const records=new Map();
  let serial=0;
  const marked=new Set();
  const scope='#mastodon,.modal-root,[role=dialog],[role=menu],.dropdown-menu,._comp_menu__card,.account-hover-card,.popover,[class*="hover_card"]';

  function classify(node) {
    if (node.closest(upload)) return ['uploads','첨부 미리보기'];
    if (node.matches(avatar)) return ['avatars','프로필'];
    if (node.matches(banner)) return ['banners','배너'];
    if (node.matches(card)) return ['cards','링크 카드'];
    if (node.matches(emoji)) return ['emoji','이모지'];
    if (node.matches('.sticker,img[src*="/stickers/"]')) return ['emoji','스티커'];
    if (node.matches(dm+',.attachment-list')) {
      const n=node.matches(dm) ? node.querySelectorAll('img,video,audio').length : node.querySelectorAll('li').length;
      return ['files',n>1?'첨부파일 '+n+'개':'첨부파일'];
    }
    if (node.matches('audio,.audio-player') || node.querySelector('audio')) return ['files','오디오'];
    const items=node.querySelectorAll('.media-gallery__item');
    const gif=node.matches('img[src$=".gif" i],video[loop][muted]') || node.querySelector('.media-gallery__item-gifv-thumbnail,img[src$=".gif" i]');
    const video=node.matches('video,.video-player') || node.querySelector('video,.video-player');
    const count=items.length || (node.matches(gallery) ? node.querySelectorAll('img:not(.emojione),video').length : 0);
    if (count>1 && (video||gif)) return ['files','첨부파일 '+count+'개'];
    if (gif || video) return ['videos',gif?'GIF':'동영상'];
    return ['images',count>1?'이미지 '+count+'장':'이미지'];
  }

  function container(el) {
    if (!el.closest(scope) || el.closest(ignore)) return;
    if (el.closest(upload) && !el.matches('img,video,audio,picture') && !/url\(/i.test(getComputedStyle(el).backgroundImage)) return;
    if (el.matches('img') && el.closest('.emoji-picker-dropdown__trigger,.icon-button,.emoji-button') && !el.matches(emoji)) return;
    // Only fold preview graphics in a composer. Its edit and remove buttons stay live.
    if (el.matches('.occ-unicode-emoji')) return el;
    if (el.matches(emojiWrapper) && !el.closest(textScope) && !el.querySelector('img')) return;
    if (!el.matches('img,video,audio,'+blocks) && !/url\(/i.test(getComputedStyle(el).backgroundImage)) return;
    const outer=el.parentElement?.closest(blocks);
    if (outer && !el.closest(upload)) return container(outer);
    if (el.matches(banner+', '+avatar) && !el.matches('img') &&
        !el.querySelector('img,picture,video,canvas,[style*="background"]') && !/url\(/i.test(getComputedStyle(el).backgroundImage)) return;
    return el;
  }

  function pause(node) {
    if (node.matches('audio,video')) node.pause();
    node.querySelectorAll('video,audio').forEach(el=>el.pause());
  }
  function release(rec) {
    rec.button.remove();
    if (rec.group && !rec.group.childElementCount) rec.group.remove();
    rec.source?.remove();
    for (const item of rec.items) {
      records.delete(item);
      item.classList.remove('occ-folded','occ-bg-off');
      item.removeAttribute('data-occ-kind');
      delete item.dataset.occClosed;
      if (item.id===rec.assigned) item.removeAttribute('id');
    }
  }
  function display(rec,open) {
    const {button,items,label,kind}=rec;
    rec.open=open;
    button.textContent='['+label+(open?' 접기':'')+']';
    button.setAttribute('aria-expanded',String(open));
    if (rec.source) rec.source.hidden=open;
    for (const item of items) {
      item.dataset.occKind=kind;
      // The host overwrites className when a lazy-loaded avatar resolves.
      item.toggleAttribute('data-occ-closed',!open && !rec.bgOnly);
      item.classList.toggle('occ-bg-off',!open && rec.bgOnly);
      item.classList.toggle('occ-folded',!open && !rec.bgOnly);
      if (!open && state.enabled) pause(item);
    }
  }
  function defaultOpen(rec) {
    return !state.folds[rec.kind] && !rec.node.closest('.dm-message-bubble,.dm-message-item,.dm-message-compose') &&
      !protectedContent(rec.node);
  }
  function mount(node) {
    if (!node.isConnected) return;
    const [kind,label]=classify(node);
    const existing=records.get(node);
    if (existing) {
      if (existing.node!==node || existing.items.length>1) return;
      if (existing.kind===kind && existing.label===label) return;
      existing.kind=kind;
      existing.label=label;
      existing.button.dataset.kind=kind;
      display(existing,existing.open && !protectedContent(node));
      return;
    }
    const items=[node];
    if (node.matches(tile)) {
      const href=node.querySelector('.media-gallery__item-thumbnail')?.pathname;
      for(let next=node.nextElementSibling;href && next?.matches(tile) && !records.has(next);next=next.nextElementSibling) {
        if (next.querySelector('.media-gallery__item-thumbnail')?.pathname!==href) break;
        items.push(next);
      }
    }
    // Place controls outside interactive ancestors without reparenting React nodes.
    let anchor=node;
    // Sortable rows move independently. Keep the preview control in its row
    // like the native drag handle, without starting a drag on toggle presses.
    const sortable=node.parentElement?.matches('li._compose_modals_modals__attachmentItem');
    const inline=kind==='emoji' && node.closest(rowText) && node.parentElement?.closest(interactive);
    if (!sortable && !inline) {
      while (anchor.parentElement?.closest(interactive)) anchor=anchor.parentElement.closest(interactive);
    }
    if (!anchor.parentElement || anchor.closest(ignore)) return;
    const button=document.createElement(inline?'span':'button');
    if (inline) {
      button.setAttribute('role','button');
      button.tabIndex=0;
      // Keep the search input focused and prevent the host from selecting the row.
      button.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
      button.onpointerdown=e=>e.stopPropagation();
      button.onkeyup=e=>e.stopPropagation();
    } else button.type='button';
    button.className='occ-fold';
    button.dataset.kind=kind;
    const rec={node,items,button,anchor,kind,label};
    if (items.length>1) rec.label=
      items.some(item=>item.querySelector('video,.media-gallery__item-gifv-thumbnail'))?'첨부파일 '+items.length+'개':'이미지 '+items.length+'장';
    rec.bgOnly=kind!=='emoji' && !node.matches('img,video,audio,picture') && !node.matches(blocks) &&
      (!!node.querySelector('button,a,input,textarea') || !!node.textContent.trim());
    if (!node.id || node.id.startsWith('occ-media-')) node.id=rec.assigned='occ-media-'+(++serial);
    button.setAttribute('aria-controls',node.id);
    if (kind==='emoji') button.title=node.alt || node.getAttribute('aria-label') || node.textContent;
    if (kind==='cards') {
      const url=node.matches('a[href]')?node:node.querySelector('a[href]');
      const hasLink=url && [...(node.closest('article')?.querySelectorAll('._comp_status_content__text a[href]') || [])].some(a=>!node.contains(a) && a.href===url.href);
      if (url && /^https?:$/.test(url.protocol) && !hasLink) {
        const source=document.createElement('a');
        source.className='occ-source';
        source.href=url.href;
        source.textContent=url.hostname;
        source.target='_blank';
        source.rel='noopener noreferrer';
        source.onclick=e=>e.stopPropagation();
        rec.source=source;
        anchor.before(source);
      }
    }
    button.onclick=e=>{
      e.preventDefault();
      e.stopPropagation();
      if (protectedContent(node)) return;
      const y=button.getBoundingClientRect().top;
      display(rec,!rec.open);
      if (!rec.open && y>=0 && button.getBoundingClientRect().top<0) button.scrollIntoView({block:'center'});
    };
    button.onkeydown=e=>{
      e.stopPropagation();
      if (inline && (e.key==='Enter' || e.key===' ')) {
        e.preventDefault();
        if (!e.repeat) button.click();
      }
    };
    if (sortable) button.onpointerdown=e=>e.stopPropagation();
    for (const item of items) records.set(item,rec);
    if (kind==='emoji' && anchor.matches('._comp_status_header__nameLink')) {
      let group=anchor.parentElement.querySelector(':scope > .occ-name-tools');
      if (!group) {
        group=document.createElement('span');
        group.className='occ-name-tools';
        anchor.before(group);
      }
      rec.group=group;
      group.append(button);
    } else anchor.before(button);
    display(rec,defaultOpen(rec));
  }

  // A grapheme can include skin tone, joiners, a pair of regional indicators or a keycap.
  const segments=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  const emojiText=/\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\u20E3/u;
  const textScope=[
    '._comp_status_content__text','._comp_status_header__nameLink','._comp_status_quote__body',
    '._comp_status_quote__accountName','._comp_account_header__displayName','.display-name__html',
    '._comp_column_header__title',rowText,'.dm-message-bubble','.announcements__content',
    '._comp_account_header__name','._comp_account_bio__bio',
    '._comp_account_header__fieldList','._comp_account_header__familiarFollowers'
  ].join(',');
  // Live search suggestions are native buttons. Only their rowText labels
  // participate in folding, while unrelated controls and delete buttons stay intact.
  const skipText=ignore+','+emojiWrapper+',.occ-unicode-run,.sr-only,.invisible,script,style,textarea,code,pre,button:not(.search__popout__menu__item)';
  const runs=new Map();
  function foldText(text) {
    if (!state.enabled || !emojiText.test(text.data) || !text.parentElement?.closest(textScope) ||
        text.parentElement.closest(skipText)) return;
    const original=text.data;
    const run=document.createElement('span');
    run.className='occ-unicode-run';
    let start=0;
    for (const {index,segment} of segments.segment(original)) {
      if (!emojiText.test(segment) || segment.includes('\uFE0E')) continue;
      if (index>start) run.append(original.slice(start,index));
      const item=document.createElement('span');
      item.className='occ-unicode-emoji';
      item.textContent=segment;
      run.append(item);
      start=index+segment.length;
    }
    if (!start) return;
    if (start<original.length) run.append(original.slice(start));
    // Keep the host's Text node in place so React can update or remove it.
    runs.set(text,{original,run});
    text.data='';
    text.after(run);
  }
  function scanText(root) {
    if (!state.enabled || root.closest(skipText)) return;
    const scopes=root.closest(textScope)?[root]:root.querySelectorAll(textScope);
    for (const scope of scopes) {
      const walker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT);
      const texts=[];
      while (walker.nextNode()) if (emojiText.test(walker.currentNode.data)) texts.push(walker.currentNode);
      texts.forEach(foldText);
    }
  }
  function syncRuns() {
    for (const [text,{run,original}] of runs) {
      if (state.enabled && text.isConnected && text.nextSibling===run && !text.data) continue;
      runs.delete(text);
      run.remove();
      if (!text.data) text.data=original;
      if (text.isConnected && state.enabled) marked.add(text.parentElement);
    }
  }

  function scan(root) {
    if (root.nodeType!==1 || !root.isConnected || root.closest(ignore)) return;
    scanText(root);
    // A cloned row may carry inactive copies of injected controls.
    for (const btn of root.querySelectorAll('.occ-fold,.occ-source')) if (!btn.onclick) btn.remove();
    const nodes=new Set();
    function collect(el) {
      const owner=container(el);
      if (owner) nodes.add(owner);
    }
    if (root.matches(targets)) collect(root);
    root.querySelectorAll(targets).forEach(collect);
    for (const node of nodes) mount(node);
  }
  function refresh(reset=false,changedKeys=[]) {
    syncRuns();
    if (reset && state.enabled) document.querySelectorAll(textScope).forEach(el=>marked.add(el));
    for(const rec of new Set(records.values())) {
      if (!rec.node.isConnected || !rec.button.isConnected || rec.items.some(el=>!el.isConnected) ||
          rec.anchor.parentElement!==(rec.group || rec.button).parentElement) {
        const parent=rec.anchor.parentElement;
        release(rec);
        if (parent?.isConnected) marked.add(parent);
        for (const item of rec.items) if (item.isConnected) marked.add(item);
      } else if (reset || changedKeys.includes(rec.kind)) display(rec,defaultOpen(rec));
      else if (rec.open && protectedContent(rec.node)) display(rec,false);
    }
    for(const el of marked) scan(el);
    marked.clear();
  }
  const observer=new MutationObserver(changes=>{
    let dirty=false;
    for(const change of changes) {
      if (change.type==='characterData') {
        const text=change.target;
        if (text.parentElement?.closest(textScope) && !text.parentElement.closest(skipText) &&
            (text.data && (runs.has(text) || emojiText.test(text.data)))) {
          marked.add(text.parentElement);
          dirty=true;
        }
        continue;
      }
      const el=change.target;
      if (el.closest(ignore)) continue;
      if (change.type==='attributes') {
        if (change.attributeName==='style' && !el.matches(background) && !records.has(el)) continue;
        if (change.oldValue && ['src','srcset','poster','data-id'].includes(change.attributeName) && change.oldValue!==el.getAttribute(change.attributeName)) {
          const rec=records.get(el.closest(blocks) || el);
          if (rec?.open) display(rec,false);
          if (change.attributeName==='data-id') for (const item of el.querySelectorAll('[data-occ-kind]')) {
            const r=records.get(item);
            if (r?.open) display(r,false);
          }
        }
        marked.add(el);
        dirty=true;
        continue;
      }
      for(const node of [...change.removedNodes,...change.addedNodes]) {
        if (node.nodeType===Node.TEXT_NODE) {
          if (runs.has(node) || (emojiText.test(node.data) && el.closest(textScope) && !el.closest(skipText))) {
            marked.add(el);
            dirty=true;
          }
          continue;
        }
        if (node.nodeType!==1 || node.matches('.occ-fold,.occ-source,.occ-unicode-run')) continue;
        if (node.isConnected && (node.closest(textScope) || node.querySelector(textScope))) {
          marked.add(node);
          dirty=true;
        }
        if (!node.matches(targets) && !node.querySelector(targets) && !node.querySelector('[data-occ-kind]')) continue;
        dirty=true;
        if (node.isConnected) marked.add(node);
        const group=el.closest(blocks);
        if (group) marked.add(group);
      }
    }
    if (dirty) refresh();
  });
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,
    attributeFilter:['src','srcset','poster','data-id','inert','aria-hidden','style']});
  scan(document.body);
  return {refresh,collapse:()=>{for(const rec of new Set(records.values())) display(rec,false)}};
}
