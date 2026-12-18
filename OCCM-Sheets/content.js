(async () => {
  const version = chrome.runtime.getManifest().version;
  const githubLink = label => `<a href="https://github.com/BlueDDragon/OCCM-Sheets" target="_blank" rel="noopener noreferrer" title="GitHub 저장소 열기 (새 탭)">${label}</a>`;
  // Read only the signed-in identity. A visited profile is never a settings key.
  function currentAccount() {
    try {
      const id = JSON.parse(document.getElementById('initial-state')?.textContent || '{}').meta?.me;
      if (/^[1-9]\d{0,24}$/.test(String(id))) return String(id);
    } catch { /* Unrecognized server markup uses the shared profile. */ }
    return null;
  }
  const mediaLabels={images:'이미지',cards:'링크 카드',videos:'동영상·GIF',files:'첨부파일·오디오',
    avatars:'프로필 사진',banners:'배너',emoji:'이모지·스티커',uploads:'작성 중인 미리보기'};
  const mediaKeys=Object.keys(mediaLabels);
  const defaults = {enabled:true, title:'주간 업무 현황', side:false, nav:false,
    bold:false, italic:false, underline:false, size:13.33, align:'left', font:'Arial',
    theme:'occm', height:44, widths:{}, aliases:{}, folds:Object.fromEntries(mediaKeys.map(k=>[k,true])),
    toggleKey:'S', settingsKey:'O'};
  const fields = Object.keys(defaults);
  // An old tab can outlive the extension context after an update. Do not
  // reload it automatically: the user may still have an unsent post.
  let storageOffline=false;
  function storageNotice(message) {
    if (document.getElementById('occ-storage-notice')) return;
    const notice=document.createElement('div');
    notice.id='occ-storage-notice';
    notice.setAttribute('role','status');
    notice.textContent=message;
    const dismiss=document.createElement('button');
    dismiss.type='button';
    dismiss.textContent='[닫기]';
    dismiss.onclick=()=>notice.remove();
    notice.append(dismiss);
    document.body.append(notice);
  }
  async function settingsStorage(method,data) {
    if (storageOffline) return;
    try {
      if (!globalThis.chrome?.runtime?.id || !chrome.storage?.local) {
        throw new Error('Extension context invalidated.');
      }
      // Both access to the API and the returned promise can fail.
      return await chrome.storage.local[method](data);
    } catch (error) {
      if (storageOffline) return;
      if (/extension context invalidated/i.test(error?.message ?? error)) {
        storageOffline=true;
        storageNotice('OCCM Sheets 연결이 끊겨 설정 변경은 이 탭에만 적용됩니다. 초안을 보관한 뒤 탭을 새로고침하세요.');
      } else if (method==='get') {
        storageOffline=true;
        storageNotice('OCCM Sheets 설정을 불러오지 못했습니다. 새로고침 전까지 설정 변경은 이 탭에만 적용됩니다.');
      } else {
        storageNotice('OCCM Sheets 설정 변경을 저장하지 못했습니다. 이 탭에서는 변경이 유지됩니다.');
      }
    }
  }
  // document_start runs before the parser has built the page. Start the
  // account-specific read as soon as the mount and identity are available.
  // Do not insert controls into the body while the parser is still writing it.
  let loadingTimer;
  const start=await new Promise(resolve=>{
    const observer=new MutationObserver(check);
    function finish(value) {
      observer.disconnect();
      document.removeEventListener('readystatechange',check);
      document.removeEventListener('DOMContentLoaded',check);
      resolve(value);
    }
    let pending;
    function check(event) {
      const app=document.getElementById('mastodon');
      const root=document.documentElement;
      if (!loadingTimer && (app || document.getElementById('initial-state'))) {
        root.dataset.occLoading='occm';
        // Never strand the original UI if initialization stalls.
        loadingTimer=setTimeout(()=>delete root.dataset.occLoading,5000);
      }
      if (!app || !document.body) {
        if (event?.type==='DOMContentLoaded' || document.readyState==='complete') finish(null);
        return;
      }
      const parsing=document.readyState==='loading';
      if (!pending) {
        const account=currentAccount();
        // An incomplete initial-state must not select another account's defaults.
        if (parsing && !account) return;
        const prefix='occ1.'+(account || 'shared')+'.';
        const settings=settingsStorage('get',[...fields,...fields.map(key=>prefix+key)]).then(saved=>{
          const state=Object.fromEntries(fields.map(key=>[key,saved?.[prefix+key] ?? saved?.[key] ?? defaults[key]]));
          // Before parsing finishes, honor original mode and fixed theme overrides.
          if (!state.enabled) delete root.dataset.occLoading;
          else if (root.dataset.occLoading && ['light','dark','os'].includes(state.theme)) {
            root.dataset.occLoading=state.theme;
          }
          return state;
        });
        pending={account,prefix,settings};
      }
      if (!parsing) finish({app,root,...pending});
    }
    observer.observe(document,{childList:true,subtree:true});
    document.addEventListener('readystatechange',check);
    document.addEventListener('DOMContentLoaded',check);
    check();
  });
  if (!start || document.getElementById('occ-bar')) return;
  const {app,root,account,prefix,settings}=start;
  const state = await settings;
  // Measure before revealing the bars with the bundled variable font loaded.
  // A fallback space or Latin glyph shifts all subsequent links.
  if (state.enabled) {
    await document.fonts.load('400 14px "OCCM Google Sans"',' DM').catch(()=>{});
  }
  // v1.0.0 saved "system" even when only unrelated preferences changed.
  // Use a distinct value for an explicit OS choice made after the upgrade.
  if (state.theme==='system') state.theme='occm';
  state.folds={...defaults.folds,...state.folds};
  let original = document.title;
  // The toolbar logo uses a gradient. The small tab icon needs stronger contrast.
  const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
    <defs>
      <linearGradient id="occ-logo-fill" x1="0" y1="0" x2="1" y2="0">
        <stop stop-color="#16b95d"/><stop offset=".32" stop-color="#1abc65"/>
        <stop offset=".65" stop-color="#38c1a8"/><stop offset="1" stop-color="#6dccff"/>
      </linearGradient>
    </defs>
    <rect x="4" y="6" width="28" height="20" rx="3.5" fill="#00975b"/>
    <rect y="4" width="29" height="24" rx="4" fill="url(#occ-logo-fill)"/>
    <path d="M7 6.5V20M3.5 11H19" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
  const favicon = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <rect y="4" width="32" height="24" rx="4" fill="#02af57"/>
    <path d="M8 8V20M4 12H24" stroke="white" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
  const iconUrl='data:image/svg+xml,'+encodeURIComponent(favicon);
  const icon=document.createElement('link');
  icon.rel='icon';
  icon.type='image/svg+xml';
  icon.sizes='any';
  // OCCM can replace every icon href when unread counts change, including ours.
  // Remember each native link's most recent value without persisting site data.
  const nativeIcons=new Map();
  function syncIcons() {
    if (!state.enabled) {
      icon.remove();
      for (const [link,href] of nativeIcons) {
        if (link.getAttribute('href')!==iconUrl) continue;
        if (href===null) link.removeAttribute('href');
        else link.setAttribute('href',href);
      }
      nativeIcons.clear();
      return;
    }
    for (const link of nativeIcons.keys()) {
      if (!document.head.contains(link) || !link.matches('link[rel~="icon" i]')) nativeIcons.delete(link);
    }
    for (const link of document.head.querySelectorAll('link[rel~="icon" i]')) {
      if (link===icon) continue;
      const href=link.getAttribute('href');
      if (href===iconUrl) continue;
      nativeIcons.set(link,href);
      link.setAttribute('href',iconUrl);
    }
    if (icon.getAttribute('href')!==iconUrl) icon.setAttribute('href',iconUrl);
    if (!document.head.contains(icon)) document.head.append(icon);
  }
  const iconObserver=new MutationObserver(syncIcons);
  function setIconMode() {
    iconObserver.disconnect();
    syncIcons();
    if (state.enabled) iconObserver.observe(document.head,{
      childList:true,subtree:true,attributes:true,attributeFilter:['href','rel']
    });
  }
  const bar = document.createElement('div');
  bar.id = 'occ-bar';
  const labels = ['작성자','내용','작성 시간','답글','부스트','관심글','공유','북마크','기타','빈 열','빈 열'];
  bar.innerHTML = `
    <div id="occ-menu">${logo}<div id="occ-file">
      <input aria-label="문서 제목" maxlength="70" spellcheck="false">
      <div id="occ-links"><button data-key="nav">메뉴</button><span></span>
      <button data-key="side">보조 패널</button>${githubLink('GitHub')}</div></div>
      <button id="occ-prefs" aria-haspopup="dialog">시트 설정</button><button id="occ-top">↑ 맨 위로</button></div>
    <div id="occ-tools" role="toolbar" aria-label="본문 서식">
      <button id="occ-clear" title="본문 서식 초기화" aria-label="본문 서식 초기화">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4 10a8 8 0 1 1 1 6M4 4v6h6"/>
        </svg>
      </button><hr>
      <select aria-label="글꼴" data-option="font"><option>Arial</option><option>Apple SD Gothic Neo</option><option>Georgia</option><option>monospace</option></select><hr>
      <button id="occ-minus" aria-label="글자 작게">−</button><output></output><button id="occ-plus" aria-label="글자 크게">＋</button><hr>
      <button data-key="bold" title="굵게"><b>B</b></button><button data-key="italic" title="기울임"><i>I</i></button><button data-key="underline" title="밑줄"><u>U</u></button><hr>
      <select aria-label="정렬" data-option="align"><option value="left">왼쪽 정렬</option><option value="center">가운데 정렬</option><option value="right">오른쪽 정렬</option></select>
    </div>
    <div id="occ-formula"><span id="occ-address">A1</span><i>fx</i>
      <textarea id="occ-preview" rows="1" aria-label="선택한 게시글 본문" readonly hidden></textarea>
      <button type="button" id="occ-preview-close" title="본문 미리보기 닫기 (Esc)" hidden>[닫기]</button>
      <textarea id="occ-draft" rows="1" aria-label="게시글 작성" placeholder="게시글 작성" aria-describedby="occ-count" hidden></textarea><span id="occ-count" hidden></span></div>
    <div id="occ-columns"><span></span>${labels.map((l,i)=>'<span title="'+l+'">'+String.fromCharCode(65+i)+'</span>').join('')}</div>`;
  const mode = document.createElement('button');
  mode.id = 'occ-mode';
  document.body.append(bar);
  const collapse=document.createElement('button');
  collapse.id='occ-collapse';
  collapse.textContent='모두 접기';
  collapse.title='현재 화면의 미디어 모두 접기';
  collapse.onclick=()=>mediaUI.collapse();
  bar.querySelector('#occ-tools').append(collapse);
  const get = id => bar.querySelector('#occ-'+id);
  const input = bar.querySelector('input');
  input.value = state.title;
  function updateTitle() {
    if (!state.enabled || document.title !== state.title) original = document.title;
    if (state.enabled && document.title !== state.title) document.title = state.title;
  }
  new MutationObserver(updateTitle).observe(document.head,{childList:true,subtree:true,characterData:true});
  function render() {
    root.classList.toggle('occ-sheet',state.enabled);
    for (const key of ['nav','side','bold','italic','underline']) {
      root.classList.toggle('occ-'+key,state.enabled && state[key]);
      bar.querySelector('[data-key="'+key+'"]').setAttribute('aria-pressed',String(state[key]));
    }
    for (const select of bar.querySelectorAll('select')) select.value = state[select.dataset.option];
    const sizeOutput=bar.querySelector('output');
    sizeOutput.textContent = state.size;
    sizeOutput.classList.toggle('occ-decimal', !Number.isInteger(state.size));
    for (const key of ['size','align','font']) root.style.setProperty('--occ-'+key,state[key]+(key==='size'?'px':''));
    applyTheme();
    root.style.setProperty('--occ-height',state.height+'px');
    layout();
    syncSideButton();
    mode.textContent = state.enabled ? '원본' : '시트';
    mode.title = mode.textContent+' 보기';
    if (state.enabled) {
      if (!icon.isConnected) setIconMode();
      updateTitle();
    } else {
      setIconMode();
      document.title = original;
    }
  }
  function save(changes) {
    const changedKeys=changes.folds ? mediaKeys.filter(k=>changes.folds[k]!==state.folds[k]) : [];
    Object.assign(state,changes);
    const entries = Object.entries(changes).map(([key,value])=>[prefix+key,value]);
    void settingsStorage('set',Object.fromEntries(entries));
    render();
    if (changes.aliases) tabKey=null;
    if (changedKeys.length || 'enabled' in changes) mediaUI.refresh('enabled' in changes,changedKeys);
    if ('enabled' in changes || changes.aliases) refresh();
  }
  mode.onclick = () => save({enabled:!state.enabled});
  for (const btn of bar.querySelectorAll('[data-key]')) {
    const key = btn.dataset.key;
    btn.onclick = () => save({[key]:!state[key]});
  }
  for (const select of bar.querySelectorAll('select')) select.onchange = () => save({[select.dataset.option]:select.value});
  get('minus').onclick = () => save({size:Math.max(10,Math.ceil(state.size)-1)});
  get('plus').onclick = () => save({size:Math.min(24,Math.floor(state.size)+1)});
  get('clear').onclick = () => save({bold:false,italic:false,underline:false,size:defaults.size,align:'left',font:'Arial'});
  get('top').onclick = () => {
    window.scrollTo(0,0);
    app.querySelector('main .scrollable')?.scrollTo(0,0);
  };
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Escape') input.value = state.title;
    if (['Enter','Escape'].includes(e.key)) input.blur();
  };
  input.onchange = () => {
    input.value = input.value.trim() || defaults.title;
    document.title = input.value;
    save({title:input.value});
  };

  const tabs = document.createElement('nav');
  tabs.id = 'occ-tabs';
  tabs.setAttribute('aria-label','시트 이동');
  const footer=document.createElement('div');
  footer.id='occ-footer';
  footer.append(tabs,mode);
  document.body.append(footer);
  const compose = document.createElement('button');
  compose.id = 'occ-compose';
  compose.textContent = '＋ 새 글';
  const publish=document.createElement('button');
  publish.id='occ-publish';
  publish.type=compose.type='button';
  publish.textContent='[게시]';
  publish.hidden=publish.disabled=true;
  get('formula').append(publish,compose);
  const trigger = 'button._feat_navigation_panel__newPostButton,button._feat_navigation_panel_header__newPostButton,._feat_compose_trigger__buttonWrapper:not([inert]) button';
  const editor = ':is(._feat_compose_trigger__composeForm,.compose-form,._feat_compose_trigger__composer) :is(textarea:not([name=spoiler_text]),[contenteditable=true])';
  // Bind only the sidebar post/reply editor, never a DM conversation.
  const sidebarEditor='._comp_columns_area__birdUiSidebar ._compose_components_bird_ui_composer__sidebar > form > ._feat_compose__textareaWrapper > textarea._feat_compose__textarea';
  const draft=get('draft'), draftCount=get('count');
  const preview=get('preview'), closePreview=get('preview-close');
  // The preview has no connection to the writable OCCM form.
  function setPreview(text='') {
    if (preview.value===text && preview.hidden===!text) return;
    preview.value=text;
    preview.scrollTop=0;
    preview.hidden=closePreview.hidden=!text;
    draft.hidden=draftCount.hidden=publish.hidden=!!text || !bound;
    if (text) publish.disabled=true;
    else syncDraft();
  }
  new ResizeObserver(()=>{
    if (bar.offsetHeight) root.style.setProperty('--occ-head',bar.offsetHeight+'px');
    else root.style.removeProperty('--occ-head');
  }).observe(bar);
  let bound, composing=false;
  const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
  // Only forward a click to the live post form. Never submit a search, edit or DM form.
  function isReply() {
    return !!bound?.form?.querySelector(':scope > ._feat_compose__textareaWrapper > ._feat_compose__reply:not([hidden])');
  }
  function postButton() {
    if (!state.enabled || !bound?.isConnected || !bound.matches(sidebarEditor) ||
        bound.disabled || bound.readOnly || bound.closest('[inert]')) return;
    const button=bound.form?.querySelector('button[type="submit"]');
    if (!button || button.form!==bound.form || button.matches(':disabled,[aria-disabled=true]') ||
        button.closest('[inert],[hidden],[aria-busy=true]')) return;
    const label=button.textContent.trim();
    if (/^(게시|게시하기|Post|Publish)$/i.test(label) ||
        (isReply() && /^(보내기|Send|Reply|답글)$/i.test(label))) return button;
  }
  let posting=false;
  function syncDraft() {
    if (!bound || draft.hidden) return;
    const reply=isReply();
    publish.textContent=reply?'[보내기]':'[게시]';
    publish.title=reply?'현재 공개 범위와 첨부 설정으로 답글 보내기':'현재 공개 범위와 첨부 설정으로 바로 게시';
    // Prefer OCCM's own weighted count for links, mentions and content warnings.
    const native=bound.form.querySelector('._feat_compose__counter')?.textContent;
    const parts=native?.match(/([\d,]+)\s*\/\s*([\d,]+)/);
    const format=n=>Number(n.replaceAll(',','')).toLocaleString('en-US');
    draftCount.textContent=parts ? format(parts[1])+' / '+format(parts[2]) :
      Array.from(bound.value).length.toLocaleString('en-US')+' / 2,000';
    publish.disabled=posting || composing || !postButton();
    if (composing) return;
    if (draft.value!==bound.value) draft.value=bound.value;
    draft.disabled=bound.disabled || bound.readOnly || !!bound.closest('[inert]');
  }
  function labelComposeTools(form) {
    for (const button of form.querySelectorAll('._feat_compose__toolbar > button,._feat_compose__footer > button')) {
      const name=button.getAttribute('aria-label') || button.querySelector('.sr-only')?.textContent || '';
      const label=/예약/.test(name)?'예약':/설정/.test(name)?'설정':/파일 추가|첨부/.test(name)?'첨부':
        /[이에]모지/.test(name)?'이모지':/설문|투표/.test(name)?'설문':/형식/.test(name)?'형식':'';
      if (label) button.dataset.occTool=label;
      else delete button.dataset.occTool;
    }
  }
  const watchDraft=new MutationObserver(records=>{
    if (bound?.form && records.some(r=>r.type==='childList' || r.attributeName==='aria-label')) labelComposeTools(bound.form);
    syncDraft();
  });
  // On DM routes OCCM omits the inline composer and provides a /publish trigger.
  // Forward only that action. Never copy a DM draft or move a React-owned form.
  const dmPost=document.createElement('button');
  dmPost.id='occ-dm-post';
  dmPost.type='button';
  dmPost.textContent='[새 게시물]';
  dmPost.title='게시물 작성 화면 열기';
  const dmTrigger='._comp_columns_area__navigationWrapper button._feat_navigation_panel__newPostButton';
  dmPost.onclick=()=>{
    const button=app.querySelector(dmTrigger);
    if (state.enabled && dmPost.isConnected && button && !button.closest('[inert]')) button.click();
  };
  function syncDmPanel() {
    const side=state.enabled && !bound && app.querySelector('main .dm-page') &&
      app.querySelector(dmTrigger) && app.querySelector('._comp_columns_area__birdUiSidebar');
    if (!side) dmPost.remove();
    else if (dmPost.parentElement!==side) {
      side.insertBefore(dmPost,side.querySelector(':scope > ._comp_columns_area__birdUiSidebarFooter'));
    }
  }
  const publishRoute=()=>/^\/(publish|statuses\/new)\/?$/.test(location.pathname);
  const publishForm='main .scrollable > form._feat_compose__root';
  function publishPanel() {
    return publishRoute() && app.querySelector('._comp_columns_area__birdUiSidebar');
  }
  function syncSideButton() {
    const panel=bound || dmPost.isConnected || publishPanel();
    compose.textContent=panel?'[보조 패널]':'＋ 새 글';
    compose.title=panel ? (state.side?'보조 패널 닫기':'보조 패널 열기') : '새 글 작성';
    if (panel) compose.setAttribute('aria-expanded',String(state.side));
    else compose.removeAttribute('aria-expanded');
  }
  function bindDraft() {
    const field=state.enabled ? app.querySelector(sidebarEditor) : null;
    if (field===bound) return;
    watchDraft.disconnect();
    composing=false;
    bound=field;
    draft.value='';
    publish.hidden=draft.hidden=draftCount.hidden=!field || !preview.hidden;
    publish.disabled=true;
    draftCount.textContent='';
    if (field) {
      labelComposeTools(field.form);
      watchDraft.observe(field.form,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled','readonly','inert','aria-disabled','aria-busy','hidden','aria-label']});
      syncDraft();
    }
  }
  draft.onfocus=syncDraft;
  draft.oncompositionstart=()=>{composing=true;publish.disabled=true};
  draft.oncompositionend=()=>{composing=false;syncDraft()};
  draft.oninput=()=>{
    if (!bound?.isConnected || bound.disabled || bound.readOnly || bound.closest('[inert]')) return;
    setter.call(bound,draft.value);
    bound.dispatchEvent(new Event('input',{bubbles:true}));
    syncDraft();
  };
  draft.onkeydown=e=>{
    e.stopPropagation();
    if(e.key==='Escape' && !e.isComposing) draft.blur();
  };
  app.addEventListener('input',e=>{if(e.target===bound) syncDraft()},true);
  app.addEventListener('reset',()=>requestAnimationFrame(syncDraft),true);
  publish.onclick = () => {
    if (!preview.hidden) return;
    const button=postButton();
    if (!button || posting || composing || draft.value!==bound.value) return syncDraft();
    posting=publish.disabled=true;
    try {
      button.click();
    } finally {
      // Let OCCM take over validation, confirmations, pending state and draft clearing.
      setTimeout(()=>{posting=false;syncDraft()},900);
    }
  };
  compose.onclick = () => {
    if (!preview.hidden) select(null);
    if (bound?.isConnected || dmPost.isConnected || publishPanel()) {
      save({side:!state.side});
      if (state.side && (bound || dmPost.isConnected)) (bound || dmPost).scrollIntoView({block:'nearest'});
      return;
    }
    const field = [...app.querySelectorAll(editor)].find(el=>el.getClientRects().length && !el.closest('[inert]'));
    if (field) {
      field.focus();
      field.scrollIntoView({block:'center'});
    } else {
      const button = app.querySelector(trigger);
      if (button && !button.closest('[inert]')) button.click();
    }
  };
  const timelines = [
    ['/home','홈'],['/public/local','로컬'],['/public','연합'],
    ['/notifications','알림'],['/direct_message','DM'],['/favourites','관심글'],['/bookmarks','북마크']
  ];
  // The signed-in shell is available before OCCM mounts its navigation.
  // Seed the same links so the side button and active tab have their final slots.
  const initialMenu = new Map([
    ['/home','홈'],['/explore','탐색하기'],['/notifications','알림'],
    ['/pending-mentions','답장할 멘션'],['/direct_message','채팅'],
    ['/bookmarks','북마크'],['/lists/new','피드 생성']
  ]);
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const panel = document.createElement('dialog');
  panel.id = 'occ-settings';
  panel.setAttribute('aria-labelledby','occ-settings-title');
  const names = [...timelines,['/search','검색'],['/explore','탐색'],['/about','정보'],['profile','프로필'],['thread','글타래']];
  const limits = [[90,340],[180,1200],[86,210],...[...Array(6)].map(()=>[50,146])];
  const keys = ['S','O','G','K','L','M','Q','W','X','Z'];
  const options = keys.map(k=>'<option>'+k+'</option>').join('')+'<option value="">사용 안 함</option>';
  panel.innerHTML = `<form>
    <header><div><h2 id="occ-settings-title">시트 설정</h2><small>${account?'현재 계정 전용':'공용 설정'} · 이 브라우저에 저장</small></div>
      <button type="button" aria-label="닫기" id="occ-x"><svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 4l12 12M16 4L4 16"/></svg></button></header>
    <div class="occ-content">
    <section><h3>화면</h3><div class="occ-pair">
      <label><span>테마</span><select name="theme"><option value="occm">OCCM 테마 따르기</option><option value="os">시스템 설정</option><option value="light">밝게</option><option value="dark">어둡게</option></select></label>
      <label><span>최소 행 높이 (px)</span><input name="height" type="number" min="40" max="180" required></label></div>
    </section>
    <section><h3>미디어 기본 접기</h3>
      <div class="occ-pair occ-fold-options">${mediaKeys.map(k=>`<label class="occ-check"><input type="checkbox" name="${k}">${mediaLabels[k]}</label>`).join('')}</div>
      <button type="button" id="occ-all">모두 접기</button>
      <small>DM 첨부파일은 기본으로 접습니다. 사이트의 콘텐츠 경고는 유지됩니다.</small>
    </section>
    <section><h3>열 너비 (px)</h3><div class="occ-widths">${limits.map(([min,max],i)=>`<label><span>${String.fromCharCode(65+i)} · ${labels[i]}</span><input name="w${i}" type="number" min="${min}" max="${max}" placeholder="자동"></label>`).join('')}</div>
      <small>비워 두면 자동으로 맞춥니다. 좁은 화면에서는 너비가 조정됩니다.</small></section>
    <section><h3>시트 이름</h3><div class="occ-pair">${names.map(([,name],i)=>`<label><span>${name}</span><input name="n${i}" maxlength="24" placeholder="${name}" autocomplete="off"></label>`).join('')}</div></section>
    <section><h3>단축키 · Alt / Option + Shift + 문자</h3><div class="occ-pair">
      <label><span>원본 전환</span><select name="toggleKey">${options}</select></label><label><span>설정 열기</span><select name="settingsKey">${options}</select></label>
    </div></section></div>
    <footer><button type="button" id="occ-reset">기본값 복원</button><span role="alert"></span><button type="button" id="occ-cancel">취소</button><button type="submit">저장</button>
      <small id="occ-about"><span>OCCM Sheets v${version}</span>${githubLink('[GitHub]')}</small>
    </footer>
  </form>`;
  document.body.append(panel);
  const form = panel.querySelector('form');
  const controlsByName = form.elements;
  function loadPanel(values) {
    for (const k of ['theme','height','toggleKey','settingsKey']) controlsByName[k].value = values[k];
    for (const k of mediaKeys) controlsByName[k].checked = values.folds[k];
    limits.forEach((_,i)=>controlsByName['w'+i].value = values.widths[i] ?? '');
    names.forEach(([key],i)=>controlsByName['n'+i].value = values.aliases[key] || '');
    panel.querySelector('[role=alert]').textContent = '';
  }
  function openPanel() {
    loadPanel(state);
    panel.showModal();
    panel.querySelector('.occ-content').scrollTop = 0;
  }
  get('prefs').onclick = openPanel;
  panel.querySelector('#occ-x').onclick = panel.querySelector('#occ-cancel').onclick = ()=>panel.close();
  panel.querySelector('#occ-reset').onclick = ()=>loadPanel(defaults);
  panel.onkeydown = e=>e.stopPropagation();
  panel.querySelector('#occ-all').onclick = ()=>{
    for (const k of mediaKeys) controlsByName[k].checked=true;
  };
  form.onsubmit = e=>{
    e.preventDefault();
    const values = new FormData(form);
    if (values.get('toggleKey') && values.get('toggleKey')===values.get('settingsKey')) {
      panel.querySelector('[role=alert]').textContent='서로 다른 키를 선택하세요.';
      return;
    }
    const widths = {}, aliases = {};
    limits.forEach((_,i)=>{if (values.get('w'+i)) widths[i]=Number(values.get('w'+i))});
    names.forEach(([key],i)=>{
      const label=values.get('n'+i).trim();
      if (label) aliases[key]=label;
    });
    save({widths,aliases,theme:values.get('theme'),height:Number(values.get('height')),
      folds:Object.fromEntries(mediaKeys.map(k=>[k,values.has(k)])),
      toggleKey:values.get('toggleKey'),settingsKey:values.get('settingsKey')});
    panel.close();
  };
  document.addEventListener('keydown',e=>{
    if (e.repeat || e.isComposing || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey ||
        panel.open || e.target.closest('input,textarea,select,[contenteditable=true],[role=textbox],[role=dialog]') ||
        document.querySelector('.modal-root__modal,dialog[open]')) return;
    const action = state.toggleKey && e.code==='Key'+state.toggleKey ? ()=>mode.click() :
      state.enabled && state.settingsKey && e.code==='Key'+state.settingsKey ? openPanel : null;
    if (action) {e.preventDefault();e.stopPropagation();action()}
  },true);
  // OCCM owns the html attribute. Scope the native palette to body while
  // Sheets is active so portals and the timeline use the same variables.
  let previousScheme;
  function applyTheme() {
    const site = root.getAttribute('data-color-scheme');
    const requested = state.theme==='occm' ? site : state.theme;
    const scheme = ['light','dark'].includes(requested) ? requested : dark.matches ? 'dark' : 'light';
    root.classList.toggle('occ-dark',state.enabled && scheme==='dark');
    const body = document.body;
    if (state.enabled) {
      if (previousScheme===undefined) previousScheme=body.getAttribute('data-color-scheme');
      if (body.dataset.colorScheme!==scheme) body.dataset.colorScheme=scheme;
    } else if (previousScheme!==undefined) {
      if (previousScheme===null) body.removeAttribute('data-color-scheme');
      else body.dataset.colorScheme=previousScheme;
      previousScheme=undefined;
    }
  }
  dark.addEventListener('change',applyTheme);
  new MutationObserver(applyTheme).observe(root,{attributes:true,attributeFilter:['data-color-scheme']});

  // Match OCCM's 800px DM container breakpoint even when both drawers are open.
  // Only change sheet headings. Message text never enters the public composer.
  function dmColumns() {
    const columns=get('columns');
    const shell=root.dataset.occView==='dm' && app.querySelector('main .dm-shell');
    const mode=!shell ? '' : shell.clientWidth>=800 ? 'both' :
      shell.classList.contains('dm-shell--room-open') ? 'thread' : 'list';
    if ((root.dataset.occDm||'')===mode) return;
    if (mode) root.dataset.occDm=mode;
    else delete root.dataset.occDm;
    const list=['프로필','대화방 · 최근 메시지','시각'];
    const thread=['','구분','메시지','시각 · 읽음'];
    const names=mode==='both' ? [...list,...thread] : mode==='list' ? list :
      mode==='thread' ? thread.slice(1) : labels;
    labels.forEach((_,i)=>columns.children[i+1].title=names[i]||'');
  }
  // Keep header and rows aligned. Reserve readable space for the body first.
  function layout(widths=state.widths) {
    if (!state.enabled || innerWidth<=900) return;
    const columns = get('columns');
    const available = columns.clientWidth-columns.firstElementChild.offsetWidth;
    // Both drawers share the viewport with the grid. Budget for B before sizing
    // auxiliary columns, without replacing saved widths when drawers close.
    const paired=state.nav && state.side;
    const compact=paired && available<760;
    const minimums=limits.map(([min],i)=>compact ? (i===0?76:i===2?64:i>2?28:min) : min);
    const base = limits.map(([min,max],i)=>Math.min(max,Math.max(min,widths[i] ??
      (i===0 ? innerWidth*.12 : i===2 ? 105 : Math.min(85,innerWidth*.053)))));
    const fixed = base.reduce((sum,w,i)=>sum+(i===1?0:w),0);
    const minimum = minimums.reduce((sum,w,i)=>sum+(i===1?0:w),0);
    const goal = paired ? Math.min(widths[1] ?? Math.max(380,state.size*24),available*.45) : 180;
    const scale = Math.min(1,Math.max(0,(available-goal-minimum)/Math.max(1,fixed-minimum)));
    const tracks = base.map((v,i)=>Math.floor(minimums[i]+(v-minimums[i])*scale));
    const remaining = available-tracks.reduce((sum,w,i)=>sum+(i===1?0:w),0);
    const spare = widths[1] ? Math.max(0,remaining-widths[1]) :
      Math.max(0,Math.min(200,remaining-500,(innerWidth-1120)/2));
    // Search uses the title's B–K subgrid. Merge whole columns from the right,
    // including zero-width J/K when the side panel consumes the spare space.
    const sizes=[...tracks,spare/2,spare/2];
    let start=sizes.length;
    function takeColumns(minWidth,first) {
      let width=0;
      while (start>first && width<minWidth) width+=sizes[--start];
      return start;
    }
    root.style.setProperty('--occ-find-button',takeColumns(state.size*2.7+10,3));
    root.style.setProperty('--occ-find-input',takeColumns(state.size*10+16,2));
    root.style.setProperty('--occ-find-count',takeColumns(state.size*5+12,1));
    // The home action subgrid starts at D (tracks[3] is grid line 1).
    // Keep the right edge at I and reserve space for both bracketed labels.
    start=tracks.length;
    const settingsStart=takeColumns(state.size*2.7+5,4);
    const announcementStart=takeColumns(state.size*4.7+5,3);
    root.style.setProperty('--occ-settings-start',settingsStart-2);
    root.style.setProperty('--occ-announcement-start',announcementStart-2);
    const definition = ['var(--occ-gutter)',...tracks.map((w,i)=>i===1?'minmax(0,1fr)':w+'px'), 'repeat(2,'+spare/2+'px)'].join(' ');
    if (root.style.getPropertyValue('--occ-cols')!==definition) {
      root.style.setProperty('--occ-cols',definition);
      root.style.setProperty('--occ-col-a',tracks[0]+'px');
      // Continue the C–K grid lines through empty header cells as columns resize.
      let offset=0;
      get('columns').classList.toggle('occ-no-spare',spare===0);
      const lines=[...tracks.slice(2),spare/2].filter(w=>w>0).map(w=>(offset+=w)+'px 0 var(--occ-grid-color)');
      root.style.setProperty('--occ-seams',lines.join(','));
    }
  }
  new ResizeObserver(()=>{ layout(); dmColumns(); }).observe(get('columns'));
  limits.forEach(([min,max],i)=>{
    const col=get('columns').children[i+1];
    const grip=document.createElement('b');
    grip.className='occ-grip';
    grip.title='드래그로 너비 조절 · 더블클릭으로 자동 맞춤';
    grip.ondblclick=()=>{
      const widths={...state.widths};
      delete widths[i];
      save({widths});
    };
    grip.onpointerdown=e=>{
      if (e.button!==0) return;
      e.preventDefault();
      const start=col.offsetWidth, x=e.clientX;
      let next;
      grip.setPointerCapture(e.pointerId);
      grip.onpointermove=event=>{
        next={...state.widths,[i]:Math.min(max,Math.max(min,Math.round(start+event.clientX-x)))};
        layout(next);
      };
      const end=event=>{
        grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
        if (next && event.type==='pointerup') save({widths:next});
        else layout();
      };
      grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=end;
    };
    col.append(grip);
  });
  // Search only loaded, visible posts. Never cache text or change list virtualization.
  const find = document.createElement('form');
  find.id = 'occ-find';
  find.innerHTML = '<input type="search" aria-label="검색" autocomplete="off"><output aria-live="polite"></output><button type="submit">검색</button>';
  // The native heading also handles clicks to scroll back to the top.
  find.onclick = event=>event.stopPropagation();
  const query = find.querySelector('input');
  const count = find.querySelector('output');
  let match;
  function resetFind() {
    match?.removeAttribute('data-occ-found');
    match = null;
    count.textContent = '';
  }
  query.oninput = resetFind;
  find.onkeydown = event=>event.stopPropagation();
  find.onsubmit = event=>{
    event.preventDefault();
    const term = query.value.trim().toLocaleLowerCase();
    if (!term) return resetFind();
    const hits = [...app.querySelectorAll('main article[data-occ-row]')].filter(row=>{
      const body = row.querySelector('._comp_status_content__text');
      return body && !protectedContent(body) && body.getClientRects().length &&
        body.innerText.toLocaleLowerCase().includes(term);
    });
    const index = (hits.indexOf(match)+1) % (hits.length || 1);
    resetFind();
    if (!hits.length) {count.textContent='0건';return}
    match = hits[index];
    match.setAttribute('data-occ-found','');
    match.scrollIntoView({block:'center'});
    count.textContent = (index+1)+' / '+hits.length;
  };
  const profileToggle = document.createElement('button');
  profileToggle.id = 'occ-profile';
  collapse.after(profileToggle);
  function showBio(open) {
    root.classList.toggle('occ-compact',!open);
    profileToggle.textContent = open ? '소개 접기' : '소개 펼치기';
    profileToggle.setAttribute('aria-expanded',String(open));
  }
  profileToggle.onclick = ()=>{
    showBio(root.classList.contains('occ-compact'));
    refresh();
  };
  function updateView(changed) {
    const view = path.split('/')[1];
    const dm = ['direct_message','conversations'].includes(view);
    root.toggleAttribute('data-occ-thread',/^\/@[^/]+\/\d+\/?$/.test(path) || !!app.querySelector('main ._feat_status__mainStatus'));
    const nextView = dm ? 'dm' : publishRoute() ? 'publish' : view.startsWith('@') ? 'profile' : view;
    if (root.dataset.occView!==nextView) root.dataset.occView = nextView;
    if (nextView==='publish') app.querySelectorAll(publishForm).forEach(labelComposeTools);
    for (const button of app.querySelectorAll('._feat_navigation_panel_header__logoLockupWrapper > button')) {
      button.toggleAttribute('data-occ-collapse',isCollapse(button));
    }
    dmColumns();
    const searchTitle=['bookmarks','favourites'].includes(view) && app.querySelector('main '+heading);
    if (!searchTitle) find.remove();
    else {
      if (find.parentElement!==searchTitle) searchTitle.append(find);
      const favourite=view==='favourites';
      const prompt=favourite?'관심글에서 검색':'북마크에서 검색';
      if (query.placeholder!==prompt) {
        query.placeholder=prompt;
        query.setAttribute('aria-label',prompt);
      }
    }
    profileToggle.hidden = !app.querySelector('._comp_account_header__barWrapper');
    if (changed) {
      resetFind();
      query.value = '';
      showBio(true);
    }
    if (match && (!match.isConnected || protectedContent(match.querySelector('._comp_status_content__text')))) resetFind();
    for (const item of app.querySelectorAll('.notification-group')) {
      const types = {follow:'팔로우','follow-request':'팔로우 요청',favourite:'관심글',reblog:'부스트',mention:'멘션','admin-report':'신고'};
      const kind = Object.keys(types).find(key=>item.classList.contains('notification-group--'+key));
      const label = types[kind] || '알림';
      if (item.dataset.occType!==label) item.dataset.occType=label;
      const header=item.querySelector('.notification-group__main__header__wrapper');
      if (header && header.dataset.occType!==label) header.dataset.occType=label;
    }
  }
  // Keep the same anchors, keyboard focus and scroll position across route changes.
  const tabIcon=path=>`<svg aria-hidden="true" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7"><path d="${path}"/></svg>`;
  const menuButton = document.createElement('button');
  menuButton.id='occ-menu-toggle';
  menuButton.innerHTML=tabIcon('M3 5H17 M3 10H17 M3 15H17');
  menuButton.title='사이트 메뉴';
  menuButton.setAttribute('aria-label',menuButton.title);
  menuButton.onclick=()=>save({nav:!state.nav});
  const addButton=document.createElement('button');
  addButton.id='occ-add';
  addButton.type='button';
  addButton.innerHTML=tabIcon('M3 10H17 M10 3V17');
  addButton.title='새 게시물 작성';
  addButton.setAttribute('aria-label',addButton.title);
  const publishEditor=publishForm+' textarea._feat_compose__textarea';
  addButton.onclick=()=>{
    if (!state.enabled) return;
    if (!preview.hidden) select(null);
    const field=publishRoute() && app.querySelector(publishEditor);
    if (field) {
      field.focus();
      return;
    }
    const opener=[...app.querySelectorAll(trigger)].find(b=>!b.disabled && !b.closest('[inert]'));
    if (opener) opener.click();
    else if (bound?.isConnected) {
      if (!state.side) save({side:true});
      bound.focus();
    } else if (!dmPost.isConnected && !publishPanel()) compose.click();
  };
  tabs.append(addButton,menuButton);
  // Use the sheet drawer instead of changing OCCM's persistent compact-nav preference.
  function isCollapse(button) {
    return /메뉴\s*접기|collapse (menu|navigation)/i.test(button.getAttribute('aria-label') || button.title || button.textContent);
  }
  document.addEventListener('click',event=>{
    if (!state.enabled || !state.nav) return;
    const button=event.target.closest('._feat_navigation_panel_header__logoLockupWrapper > button');
    if (!button) return;
    if (!isCollapse(button)) return;
    event.preventDefault();
    event.stopPropagation();
    menuButton.click();
    menuButton.focus({preventScroll:true});
  },true);
  const topLinks = get('links').querySelector('span');
  function syncLinks(container,entries,active) {
    const existing=new Map([...container.querySelectorAll('a')].map(a=>[a.href,a]));
    let cursor=container===tabs ? menuButton.nextSibling : container.firstChild;
    for (const [url,label] of entries) {
      const href=new URL(url,location.origin).href;
      const link=existing.get(href) || document.createElement('a');
      existing.delete(href);
      if (link.href!==href) link.href=href;
      if (link.textContent!==label) link.textContent=label;
      if (container===tabs && link.dataset.tabLabel!==label) link.dataset.tabLabel=label;
      if (url===active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
      if (link!==cursor) container.insertBefore(link,cursor);
      cursor=link.nextSibling;
    }
    for (const link of existing.values()) link.remove();
  }

  const routes=new Set([...timelines.map(([url])=>url),'/search','/explore','/about']);
  function navigate(event) {
    const link=event.target.closest('a[href]');
    if (!link || link.origin!==location.origin || event.defaultPrevented || event.button!==0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link.hasAttribute('aria-current') && event.currentTarget===tabs) {
      event.preventDefault();
      get('top').click();
      return;
    }
    if (link.href===location.href) {
      event.preventDefault();
      get('top').click();
      return;
    }
    const native=[...app.querySelectorAll('nav a[href]')].find(a=>a.href===link.href && !a.target && !a.hasAttribute('download'));
    if (native) {
      event.preventDefault();
      native.click();
      queueMicrotask(()=>refresh(false));
      return;
    }
    // OCCM omits some routes from the sidebar. Notify its history listener
    // without loading another document. Leave unrelated links to Chrome.
    if (!routes.has(link.pathname) && !/^\/@[^/]+$/.test(link.pathname)) return;
    if (!app.querySelector('main')) return;
    const entry={key:crypto.randomUUID().slice(0,8),state:{focusTarget:false}};
    history.pushState(entry,'',link.href);
    event.preventDefault();
    window.dispatchEvent(new PopStateEvent('popstate',{state:entry}));
    get('top').click();
  }
  tabs.addEventListener('click',navigate);
  topLinks.addEventListener('click',navigate);
  window.addEventListener('popstate',()=>queueMicrotask(()=>refresh(false)));
  // Resizing can hide the active tab without changing the route or labels.
  // The tab strip ends before the separate mode button.
  function revealActiveTab() {
    if (!state.enabled || !tabs.clientWidth) return;
    const current=tabs.querySelector('a[aria-current]');
    if (!current) return;
    const strip=tabs.getBoundingClientRect();
    const tab=current.getBoundingClientRect();
    if (tab.left<strip.left || tab.width>strip.width)
      tabs.scrollLeft+=Math.floor(tab.left-strip.left);
    else if (tab.right>strip.right)
      tabs.scrollLeft+=Math.ceil(tab.right-strip.right);
  }
  new ResizeObserver(revealActiveTab).observe(tabs);
  let tabKey;
  function updateTabs(links) {
    const native = new Map(links.map(a=>[a.pathname,a]));
    const signedIn = !!account || native.has('/home') || native.has('/notifications') ||
      !!app.querySelector(trigger+', '+editor);
    bindDraft();
    syncDmPanel();
    syncSideButton();
    addButton.disabled=!bound && !app.querySelector(trigger+', '+editor+', '+publishEditor);
    compose.hidden = !bound && !publishPanel() && (!signedIn || !app.querySelector(trigger+', '+editor));
    const destinations = new Map(signedIn ? timelines : []);
    for (const [url,label] of [['/about','정보'],['/explore','탐색'],['/public/local','로컬'],['/public','연합']]) {
      if (native.has(url) || (account && url==='/explore')) destinations.set(url,label);
    }
    destinations.set('/search','검색');
    const route = location.pathname;
    const active = /^\/(direct_message|conversations)(\/|$)/.test(route) && signedIn ? '/direct_message' : route;
    const profile = route.match(/^\/@[^/]+/)?.[0];
    if (profile) destinations.set(profile,'프로필');
    if (!destinations.has(active)) destinations.set(route,profile && /\/\d+$/.test(route)?'글타래':'현재 시트');
    for (const [url,name] of destinations) {
      const key = url===profile ? 'profile' : name==='글타래' ? 'thread' : url;
      if (state.aliases[key]) destinations.set(url,state.aliases[key]);
    }
    const key = JSON.stringify([route,[...destinations]]);
    if (key===tabKey) return;
    tabKey = key;
    syncLinks(tabs,destinations,active);
    revealActiveTab();
  }
  function protectedContent(node) {
    return node?.closest('[inert], [aria-hidden=true], ._comp_status__contentCollapsed, ._comp_status__contentWarningBlurActive');
  }
  const feed = 'article:is([data-variant=feed],[data-variant=page],[data-variant=thread]):not(._comp_status__isQuote)';
  const mediaUI=createOccMedia(state,protectedContent);
  let selected, selection, path, lastLinks;
  // Virtualized feeds replace rows and reuse row numbers. Never match by index.
  function postKey(row) {
    return row?.dataset.id || row?.querySelector('._comp_status_header__date[href]')?.href;
  }
  const cellSelectors={A:'._comp_status_header__nameLink:not([data-occ-to]),[data-occ-author]',B:'._comp_status__contentWrapper',C:'._comp_status_header__date'};
  function restoreSelection(row) {
    if (!selection || selected || selection.key!==postKey(row)) return;
    const cell=row.querySelector(selection.selector);
    if (!cell || cell.closest(feed)!==row) return;
    if (protectedContent(cell)) return select(null);
    selected=cell;
    cell.setAttribute('data-occ-active','');
  }
  function visiblePostText(cell) {
    if (!cell?.isConnected || !cell.matches('._comp_status__contentWrapper') ||
        cell.closest('.dm-message-item,.dm-page') || cell.querySelector('[aria-expanded=false]:not(.occ-fold)')) return '';
    const body=cell.querySelector('._comp_status_content__text');
    if (!body || protectedContent(body) || !body.getClientRects().length ||
        body.closest(feed)!==cell.closest(feed)) return '';
    return body.innerText.trim();
  }
  closePreview.onclick=()=>select(null);
  document.addEventListener('keydown',e=>{
    if (preview.hidden || e.key!=='Escape' || e.isComposing || panel.open ||
        document.querySelector('.modal-root__modal,dialog[open],[role=menu]:not([hidden])')) return;
    select(null);
  },true);
  function select(cell,letter='A',row=1) {
    if (!cell || cell!==selected) setPreview();
    selected?.removeAttribute('data-occ-active');
    selected = cell;
    const key=postKey(cell?.closest(feed));
    selection=key ? {key,selector:cellSelectors[letter] || '[data-status-action="'+cell.dataset.statusAction+'"]'} : null;
    root.classList.toggle('occ-initial-cell', !cell);
    cell?.setAttribute('data-occ-active','');
    get('address').textContent = letter+row;
    for (const col of get('columns').children) col.classList.toggle('current',col.textContent===letter);
  }
  const letters = {reply:'D',boost:'E',favourite:'F',share:'G',bookmark:'H',menu:'I'};
  // Wait for the click before resizing the formula bar. A multiline draft
  // could otherwise move the next post out from under the pointer.
  app.addEventListener('click',e=>{
    if (!state.enabled) return;
    const row = e.target.closest(feed);
    const cell = e.target.closest(cellSelectors.A+',._comp_status_header__date,._comp_status__contentWrapper,[data-status-action]');
    if (!row?.dataset.occRow || !cell || root.dataset.occView==='dm' || cell.closest('.dm-message-item')) return;
    const letter = letters[cell.dataset.statusAction] || (cell.matches('a') ? (cell.querySelector('time')?'C':'A') : 'B');
    if (letter==='B' && (protectedContent(cell) || e.target.closest('button') || cell.querySelector('[aria-expanded=false]:not(.occ-fold)'))) {
      select(null);
      return;
    }
    select(cell,letter,row.dataset.occRow);
    // Keep links, polls and media on their native handlers.
    if (letter!=='B' ||
        e.target.closest('a,button,input,textarea,[role=button],[role=link],._comp_status__isQuote') || !e.detail) return;
    const text=visiblePostText(cell);
    if (!text) return;
    setPreview(text);
    if (matchMedia('(min-width:901px)').matches) e.stopPropagation();
  },true);
  // Keep the site's controls in place, including their routing and selected state.
  const loadControl='main :is(button.load-more,button.load-gap,.load-gap > button,.load-more > button,button[class*="loadMore"],button[class*="loadGap"])';
  const heading='._comp_column_header__layout';
  const filters='.account__section-headline, .notification__filter-bar, ._comp_tab_list__root, ._feat_account_timeline__filtersWrapper > div';
  const unread='._feat_notifications_v2__unreadBar';
  const announcement='.announcements__root';
  // Keep native reaction handlers and tooltips. Only supply a missing hint while hovered.
  app.addEventListener('pointerover',event=>{
    if (!state.enabled) return;
    const button=event.target.closest('.announcements .reactions-bar__item');
    if (!button || button.hasAttribute('title')) return;
    const emoji=button.querySelector('.reactions-bar__item__emoji');
    const hint=emoji?.querySelector('img')?.alt || emoji?.getAttribute('aria-label') || emoji?.textContent.trim();
    if (!hint) return;
    button.title=hint;
    button.addEventListener('pointerleave',()=>{
      if (button.title===hint) button.removeAttribute('title');
    },{once:true});
  });
  // All results use sections, while individual filters use article wrappers.
  const noticeParts='._feat_status__threadEnd,.follow_requests-unlocked_explanation,.empty-column-indicator,._comp_empty_state_empty_state__wrapper,.notification__filter-bar';
  const noticeRow='main .scrollable > :is('+noticeParts+')';
  const resultRow='main .search-results__section__header, main :is(.search-results__section,.item-list > article:not([data-variant])) > :is(.account,._comp_account_list_item__wrapper,.trends__item,.hashtag)';
  // Keep OCCM's controls and document structure intact. Number only the
  // visible page's own rows, including sections inserted after navigation.
  const extraRows={
    explore:'.explore__suggestions > .explore-suggestions-card',
    lists:'form._comp_form_fields_form_stack__stack > :is(._comp_form_fields_form_field_wrapper__wrapper,.actions)',
    about:'.about__header > :is(.about__header__hero,p),.about__meta__column,.about__section,.about > footer > section',
    policy:'.privacy-policy > .column-title,.privacy-policy__body > :is(h1,h2,h3,h4,h5,h6,p,ol,ul,blockquote,pre,table)'
  };
  function extraView() {
    const view=root.dataset.occView;
    if (view==='privacy-policy' || view==='terms-of-service') return 'policy';
    if (view==='lists' && !/^\/lists\/new\/?$/.test(location.pathname)) return '';
    return Object.hasOwn(extraRows,view) ? view : '';
  }
  const searchRow='.explore__search-header';
  const profileParts={
    banner:'.occ-fold[data-kind=banners]:has(~ ._comp_account_header__barWrapper)',
    identity:'._comp_account_header__barWrapper',
    stats:'._comp_account_header__numberFields',
    familiar:'._comp_account_header__familiarFollowers',
    count:'._feat_followers__subtitle,.occ-reaction-count',
    bio:'._comp_account_header__bioButtonsWrapper',
    field:'._comp_account_header__fieldItem',
    tabs:'._comp_tab_list__tabList',
    tags:'._feat_account_timeline__tagsWrapper'
  };
  const profileSelectors=Object.values(profileParts).join(',');
  const pinnedButton='._feat_account_timeline__pinnedViewAllButton';
  const pinnedRow='main .item-list > article:has(> '+pinnedButton+')';
  const galleryRow='main .account-gallery__container > .occ-fold';
  const titles=heading+', '+searchRow+', '+filters+', '+unread+', '+announcement;
  function labelTitleControls(layout) {
    for (const button of layout.querySelectorAll('button,a[role=button]')) {
      if (button.closest('._comp_menu__card,[role=menu]')) continue;
      if (!button.querySelector('svg') && !button.classList.contains('_comp_button__iconOnly')) continue;
      const name=(button.getAttribute('aria-label') || button.querySelector('.sr-only')?.textContent ||
        button.title || button.querySelector('svg title')?.textContent || '').trim();
      let label=name;
      if (button.closest('._home_timeline_components_announcements__buttonWrapper') || /공지|announcement/i.test(name)) label='공지사항';
      else if (/돌아가기|뒤로|^back$/i.test(name)) label='뒤로';
      else if (/설정/.test(name)) label='설정';
      else if (/옵션|더 보기/.test(name)) label='더보기';
      else if (/저장/.test(name)) label=/취소|해제/.test(name)?'저장 해제':'저장';
      if (label && button.dataset.occLabel!==label) button.dataset.occLabel=label;
    }
  }
  // Keep the original buttons and their accessible labels. Some hashtag links
  // are buttons too, and the same container also holds an expansion action.
  const bodyButton='button:not(.occ-fold,[data-status-action]),.poll__link';
  const bodyScope='._comp_status__mainWrapper,._comp_status_quote__body,._comp_status_quote__spoiler,._comp_status_quote__error,.notification-group__actions,.dm-message-compose__media-preview,'+unread;
  const searchDelete='.search__popout__menu__item button.icon-button';
  function markBodyButton(button) {
    const recent=button.matches(searchDelete);
    if (!recent && (!button.closest(bodyScope) || button.closest('._comp_status__actions,._comp_status_header__root,.video-player,.audio-player,[role=toolbar],.dropdown-menu,._comp_menu__card,[role=menu]'))) return;
    const hidden=button.querySelector('.sr-only');
    const text=button.textContent.trim();
    const tag=button.matches('._comp_status_handled_link__hashtag') ||
      (button.closest('._comp_status__hashtags') && text.startsWith('#'));
    const iconOnly=!text || (hidden && hidden.textContent.trim()===text);
    let label=iconOnly && (button.getAttribute('aria-label') || button.title || text).trim();
    if (iconOnly && (recent ||
        (button.closest('.dm-message-compose__media-preview') && /삭제|제거|remove|delete/i.test(label+' '+button.className)))) label='삭제';
    if (label) button.dataset.occIconText=label;
    else delete button.dataset.occIconText;
    if (tag) button.dataset.occBodyButton='link';
    else if (label || text) button.dataset.occBodyButton='action';
    else delete button.dataset.occBodyButton;
  }
  function scanBodyButtons(node) {
    if (node.matches(bodyButton)) markBodyButton(node);
    node.querySelectorAll(bodyButton).forEach(markBodyButton);
  }
  scanBodyButtons(app);
  const accountMenuLink='a._feat_navigation_panel_account_menu_items__accountLink';
  function markRecipient(row) {
    const name=row.querySelector(':scope > header ._comp_status_header__name');
    const main=row.querySelector(':scope > ._comp_status__mainWrapper');
    if (!main) return;
    // In "You to <recipient>" the name link belongs to the recipient.
    // Use the existing handle anchor so OCCM keeps routing and hover cards.
    const link=name?.querySelector('a._comp_status_header__nameLink');
    const handle=row.querySelector(':scope > header ._comp_status_header__handle a');
    const avatar=row.querySelector(':scope > header ._comp_status_header__avatar');
    const text=name ? [...name.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE)
      .map(n=>n.textContent).join('').trim() : '';
    const direct=handle?.href && link?.href && link.href!==handle.href &&
      (handle.hasAttribute('data-main-account-link') || avatar?.href===handle.href) &&
      !link.hasAttribute('data-main-account-link');
    let label='';
    if (direct) {
      const own=[...app.querySelectorAll(accountMenuLink)]
        .find(a=>a.href===handle.href);
      handle.dataset.occAuthor=own?.textContent.trim() || handle.textContent.trim() || handle.title;
      const count=text.match(/(?:\+|외)\s*([\d,]+)\s*(?:others?|명)/i);
      link.dataset.occTo=count?' 외 '+count[1]+'명':'';
      label='→ '+(link.textContent.trim() || link.title)+link.dataset.occTo;
    } else {
      if (handle) delete handle.dataset.occAuthor;
      if (link) delete link.dataset.occTo;
      const match=text.match(/^→\s*(팔로워|나)(?:\s*외\s*([\d,]+)\s*명)?$/);
      if (match) label='→ '+match[1]+(match[2]?' 외 '+match[2]+'명':'');
    }
    row.toggleAttribute('data-occ-recipient',!!label);
    if (label) main.dataset.occRecipientLabel=label;
    else delete main.dataset.occRecipientLabel;
  }
  // Reaction pages have account rows but no follower-style count heading.
  // Count only the accounts OCCM exposes, not the status' reaction total.
  const reactionCount=document.createElement('h2');
  reactionCount.className='occ-reaction-count';
  function syncReactionCount(rows) {
    const list=/^\/@[^/]+\/\d+\/(?:favourites|reblogs)\/?$/.test(path) &&
      app.querySelector('main .scrollable > :is(.item-list,.empty-column-indicator)');
    if (!list || list.parentElement.querySelector('._feat_followers__subtitle')) {
      reactionCount.remove();
      return;
    }
    let count=0;
    for (const row of rows) {
      if (list.contains(row) && row.matches('.account,._comp_account_list_item__wrapper')) count++;
    }
    const label='표시된 계정 '+count.toLocaleString('ko-KR')+'개';
    if (reactionCount.textContent!==label) reactionCount.textContent=label;
    if (list.previousElementSibling!==reactionCount) list.before(reactionCount);
  }
  function numberHeaders() {
    let index=0;
    const profile=root.dataset.occView==='profile';
    const selectors=profile ? titles+','+profileSelectors : titles;
    for (const el of app.querySelectorAll('main :is('+selectors+')')) {
      if (el.closest('article,aside,dialog,[role=dialog]')) continue;
      if (profile && el.matches(profileSelectors)) {
        const kind=Object.keys(profileParts).find(key=>el.matches(profileParts[key]));
        el.dataset.occProfile=kind;
        const skip=(kind==='bio' && !el.querySelector('._comp_account_bio__bio:not(:empty)')) ||
          (kind==='tags' && !el.querySelector('button,a')) ||
          (root.classList.contains('occ-compact') && (kind==='bio'||kind==='field'));
        if (skip) delete el.dataset.occIndex;
        else el.dataset.occIndex=String(++index);
        continue;
      }
      const title=el.matches(heading);
      if (title) labelTitleControls(el);
      const search=el.matches(searchRow);
      if (!title && !search && !el.matches(announcement) && !el.matches(unread) && (!el.querySelector(':scope > :is(a,button,[role=tab])') || el.parentElement.closest(filters))) {
        delete el.dataset.occHeading;
        delete el.dataset.occIndex;
        continue;
      }
      el.dataset.occHeading=title?'title':search?'search':el.matches(announcement)?'announcement':el.matches(unread)?'unread':'filters';
      el.dataset.occIndex=String(++index);
    }
    return index;
  }
  // OCCM positions the selected post again when its ancestors arrive.
  // Correct only entry scrolls, never a user's subsequent scrolling.
  let threadPost, threadEntry;
  function alignThreadEntry() {
    const post=root.hasAttribute('data-occ-thread') && app.querySelector('main article[data-variant=page]');
    if (threadPost===post) return;
    threadPost=post;
    threadEntry?.abort();
    if (!post || !state.enabled) return;
    const controller=threadEntry=new AbortController();
    const signal=controller.signal;
    const stop=()=>controller.abort();
    for (const type of ['wheel','touchstart','pointerdown','keydown'])
      window.addEventListener(type,stop,{signal,capture:true,passive:true});
    const align=()=>{
      if (!post.isConnected || !state.enabled || !scrollY) return;
      const title=app.querySelector('main [data-occ-heading=title]');
      const top=post.getBoundingClientRect().top;
      const edge=bar.getBoundingClientRect().bottom+(title?.offsetHeight || 0);
      if (top>=0 && top<edge-0.5) window.scrollBy({top:top-edge,behavior:'instant'});
    };
    window.addEventListener('scroll',align,{signal,passive:true});
    requestAnimationFrame(()=>{ if (!signal.aborted) align(); });
    setTimeout(stop,2500);
  }
  function refresh(scanAll=true) {
    const changed = path!==location.pathname;
    if (changed || !state.enabled) {
      path = location.pathname;
      select(null);
    } else if (selected && (!selected.isConnected || (selection && postKey(selected.closest(feed))!==selection.key))) {
      selected.removeAttribute('data-occ-active');
      selected=null;
      if (!selection) select(null);
      rowsDirty=true;
    } else if (selected && protectedContent(selected)) {
      select(null);
    }
    const candidates = [...app.querySelectorAll('._feat_navigation_panel__list a[href],._feat_navigation_panel_mini_nav__list a[href],._feat_navigation_panel_mobile_nav__list a[href]')].filter(a=>a.origin===location.origin);
    const links = [...new Map(candidates.map(a=>[a.href,a])).values()];
    updateTabs(links);
    updateView(changed);
    alignThreadEntry();
    // A status page and its replies live in separate lists. Use one sheet index.
    if (scanAll || changed || rowsDirty) {
      let activeRow=selected?.closest(feed);
      const searching=['search','explore'].includes(root.dataset.occView);
      const profile=root.dataset.occView==='profile';
      const extra=extraView();
      const extraSelector=extra && 'main :is('+extraRows[extra]+')';
      const rows=app.querySelectorAll(feed+', .notification-group, '+loadControl+', '+noticeRow+
        (searching || profile ? ', '+resultRow : '')+(extra ? ', '+extraSelector : '')+(profile ? ', '+galleryRow+', '+pinnedRow : ''));
      syncReactionCount(rows);
      let index=numberHeaders();
      for (const row of rows) {
        // Notices can precede the list or follow the final reply. Count them
        // in document order, excluding interactive filter bars and placeholders.
        if (row.matches(noticeRow)) {
          if (row.dataset.occHeading || row.closest('article,aside,dialog,[role=dialog]')) {
            delete row.dataset.occNotice;
            continue;
          }
          if (row.hidden || row.getAttribute('aria-hidden')==='true' || !row.textContent.trim()) {
            delete row.dataset.occNotice;
            delete row.dataset.occIndex;
            continue;
          }
          row.dataset.occNotice='';
          row.dataset.occIndex=String(++index);
          continue;
        }
        if (extra && row.matches(extraSelector)) {
          row.dataset.occExtra=extra;
          row.dataset.occIndex=String(++index);
          continue;
        }
        if (profile && row.matches(galleryRow+', '+pinnedRow)) {
          row.dataset.occProfile=row.matches(galleryRow)?'media':'pinned';
          row.dataset.occIndex=String(++index);
          continue;
        }
        if ((searching || profile) && row.matches(resultRow)) {
          row.dataset.occResult='';
          row.dataset.occIndex=String(++index);
          continue;
        }
        if (row.matches(loadControl)) {
          if (row.closest('article[data-variant],.notification-group,aside')) continue;
          const more=row.matches('.load-more,[class*="loadMore"]') && !row.matches('.load-more--top') &&
            /더\s*보기|더\s*불러|load more/i.test(row.textContent);
          row.dataset.occLoad=more?'더보기':'새로고침';
          row.dataset.occIndex=String(++index);
          continue;
        }
        if (row.matches('.notification-group')) {
          const number=String(++index);
          if (row.dataset.occIndex!==number) row.dataset.occIndex=number;
          continue;
        }
        if (row.closest('.notification-group')) {
          row.removeAttribute('data-occ-row');
          continue;
        }
        // Leave an unfamiliar status layout to the host when the site changes.
        if (!row.querySelector(':scope > ._comp_status__mainWrapper')) {
          row.removeAttribute('data-occ-row');
          continue;
        }
        markRecipient(row);
        const number = String(++index);
        if (row.dataset.occRow!==number) row.dataset.occRow = number;
        if (!activeRow && selection) {
          restoreSelection(row);
          if (selected) activeRow=row;
        }
        if (activeRow===row && get('address').textContent.slice(1)!==number) {
          get('address').textContent = get('address').textContent[0]+number;
        }
      }
    }
    if (!preview.hidden && selected) {
      const body=selected.querySelector('._comp_status_content__text');
      if (protectedContent(body) || selected.querySelector('[aria-expanded=false]:not(.occ-fold)')) select(null);
      else if (body?.getClientRects().length) setPreview(visiblePostText(selected));
    }
    const key = links.map(a=>a.href+a.textContent+a.title+a.getAttribute('aria-label')+a.className).join('|');
    if (key!==lastLinks) {
      lastLinks=key;
      const entries=links.map(a=>[a.href,a.querySelector('._feat_navigation_panel_navigation_link__label')?.textContent ||
        a.title || a.getAttribute('aria-label') || initialMenu.get(a.pathname) || a.pathname]);
      // A partial render of the standard menu must not collapse its remaining
      // slots. Once populated, use the site's own order, labels and URLs.
      const pending=account && links.length<initialMenu.size && links.every(a=>initialMenu.has(a.pathname));
      syncLinks(topLinks,pending?initialMenu:entries,
        pending?location.pathname:links.find(a=>a.classList.contains('active'))?.href);
    }
    if (changed) mediaUI.refresh(true);
    rowsDirty=false;
  }
  let scheduled=false, rowsDirty=false;

  // Ignore reactions, typing, timers and our own toggle buttons. Batch structural updates.
  const rowParts=noticeParts+','+Object.values(extraRows).join(',')+','+pinnedButton+','+profileSelectors+',.search-results__section__header,.account,._comp_account_list_item__wrapper,.trends__item,.hashtag,'+feed+', .load-more, .load-gap, [class*="loadMore"], [class*="loadGap"], .notification-group, ._comp_status__mainWrapper, ._feat_account_timeline__filtersWrapper, '+titles;
  const navigation='.dm-page, ._comp_columns_area__birdUiSidebar, ._compose_components_bird_ui_composer__sidebar, textarea._feat_compose__textarea, ._feat_navigation_panel_header__logoLockupWrapper, nav, ._comp_account_header__barWrapper, .notification-group, '+trigger+', '+editor+', '+publishForm;
  new MutationObserver(records=>{
    let dirty=path!==location.pathname;
    for (const change of records) {
      const target=change.target.nodeType===Node.TEXT_NODE ? change.target.parentElement : change.target;
      if (!target) continue;
      if (publishRoute() && target.closest('._feat_compose__toolbar,._feat_compose__footer')) {
        const form=target.closest(publishForm);
        if (form) labelComposeTools(form);
      }
      const control=target.closest(bodyButton);
      if (control) markBodyButton(control);
      const title=target.closest(heading);
      if (title) labelTitleControls(title);
      if (target.matches(feed) || target.closest('header._comp_status_header__root,._comp_status_header__name,._comp_status_header__accountWrapper')) {
        const row=target.closest(feed);
        if (row) markRecipient(row);
      }
      if (target.matches(noticeParts) && target.matches(noticeRow)) rowsDirty=dirty=true;
      // Native labels can arrive as text or title/aria-label after the links.
      if (target.closest('nav')) dirty=true;
      if (target.closest(accountMenuLink)) rowsDirty=dirty=true;
      if (change.type==='characterData') continue;
      if (change.type==='attributes') {
        if (change.attributeName==='data-id' && selection) rowsDirty=dirty=true;
        if (change.attributeName==='aria-label' || change.attributeName==='title') continue;
        if (selected || match) dirty=true;
        continue;
      }
      // Removed children no longer match selectors that depend on their parent.
      if (target.matches('.explore__suggestions,.privacy-policy__body,.about,._comp_form_fields_form_stack__stack')) rowsDirty=dirty=true;
      if (target.dataset.occProfile==='pinned' && !target.matches(pinnedRow)) {
        delete target.dataset.occProfile;
        delete target.dataset.occIndex;
      }
      if (change.target.matches(filters) || (root.dataset.occView==='profile' &&
          target.matches('.account-gallery__container,._comp_account_bio__bio,._feat_account_timeline__tagsList,:has(> ._comp_account_header__barWrapper)'))) rowsDirty=dirty=true;
      for (const node of change.addedNodes) {
        if (node.nodeType===1 && !node.matches('.occ-fold,.occ-source')) scanBodyButtons(node);
      }
      for (const node of [...change.addedNodes,...change.removedNodes]) {
        if (node.nodeType!==1 || node.classList.contains('occ-fold')) continue;
        if (node.matches(rowParts) || node.querySelector(rowParts) ||
            node.matches(accountMenuLink) || node.querySelector(accountMenuLink)) rowsDirty=dirty=true;
        if (!dirty && (node.matches(navigation) || node.querySelector(navigation))) dirty=true;
      }
    }
    if (!dirty || scheduled) return;
    scheduled=true;
    // Apply the grid before paint, including rows inserted during animation frames.
    if (rowsDirty || path!==location.pathname) queueMicrotask(()=>{scheduled=false;refresh(false)});
    else requestAnimationFrame(()=>{scheduled=false;refresh(false)});

   }).observe(app,{childList:true,subtree:true,attributes:true,characterData:true,attributeFilter:['inert','aria-hidden','aria-label','title','hidden','data-id','href','data-main-account-link']});
  render();
  refresh();
  root.classList.add('occ-ready');
  clearTimeout(loadingTimer);
})().finally(()=>{delete document.documentElement?.dataset.occLoading});
