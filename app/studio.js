'use strict';
let draft = [], draftToken = '', draftLimit = 0, draftSource = 'local', draftSearch = false;
let sceneRevision = 0, transcriptRevision = 0;
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function optionGroup(title,...nodes) {
  const details = element('details');
  details.append(element('summary',title),...nodes);
  return details;
}
function reportError(target, error) {
  target.textContent = error.message.includes('Add a YouTube Data API key in Settings.') ?
    tr('YouTube検索にはAPIキーが必要です。下の「YouTube APIキーを設定」から登録してください。','YouTube search needs an API key. Use Set up YouTube API key below.') :
    error.message.replace(/^Error invoking remote method '[^']+': Error: /,'');
}
async function refreshYoutubeGuide() {
  const hint = $('youtubeSetupHint');
  if (!hint) return;
  hint.hidden = value('playlistSource') !== 'youtube';
  if (hint.hidden) return;
  const status = $('youtubeKeyStatus');
  status.textContent = tr('検索キーを確認中…','Checking search key…');
  try {
    const flags = await api.integrationStatus();
    status.textContent = flags.storageUnavailable ? aiError('storage') : flags.key ?
      tr('YouTube検索のAPIキーは設定済みです。','YouTube search API key is ready.') :
      tr('YouTube選曲にはGoogle CloudのAPIキーが必要です。','YouTube selection needs a Google Cloud API key.');
  } catch (error) { reportError(status,error); }
}
let cachedUpdateInfo, cachedUpdateAt = '';
function renderInlineRelease(parent, text) {
  const parts = String(text).split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) parent.append(element('code',part.slice(1,-1)));
    else if (part.startsWith('**') && part.endsWith('**') && part.length > 4) parent.append(element('strong',part.slice(2,-2)));
    else parent.append(document.createTextNode(part));
  }
}
function renderReleaseNotes(container, markdown) {
  container.replaceChildren();
  const text = String(markdown || '').trim();
  if (!text) {
    container.append(element('p',tr('リリースノートはありません。','No release notes available.')));
    return;
  }
  let list;
  const flushList = () => { if (list) { container.append(list); list = null; } };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) { flushList(); continue; }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      flushList();
      const h = element(heading[1].length <= 2 ? 'h3' : 'h4');
      renderInlineRelease(h,heading[2]);
      container.append(h);
      continue;
    }
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    if (bullet) {
      if (!list) list = document.createElement('ul');
      const li = document.createElement('li');
      renderInlineRelease(li,bullet[1]);
      list.append(li);
      continue;
    }
    flushList();
    const p = document.createElement('p');
    renderInlineRelease(p,line);
    container.append(p);
  }
  flushList();
}
function createUpdatePanel({onClose} = {}) {
  const panel = element('div',null,'update-panel');
  const header = element('div',null,'update-header');
  const badge = element('span',tr('未確認','Not checked'),'update-badge');
  header.append(element('strong',tr('アップデートと更新内容','Updates and release notes')),badge);

  const summaryCard = element('div',null,'update-summary-card');
  const versions = element('div',null,'update-versions');
  const currentBox = element('div',null,'update-ver-box');
  currentBox.append(element('small',tr('現在のバージョン','Current version')),element('strong','v'+configVersion));
  const latestBox = element('div',null,'update-ver-box');
  const latestVerEl = element('strong','—');
  latestBox.append(element('small',tr('最新バージョン','Latest version')),latestVerEl);
  const dateBox = element('div',null,'update-ver-box');
  const dateEl = element('strong','—');
  dateBox.append(element('small',tr('公開日','Published')),dateEl);
  versions.append(currentBox,element('span','→'),latestBox,dateBox);

  const metaRow = element('div',null,'update-meta-row');
  const checkedEl = element('span',cachedUpdateAt ? tr('最終確認: ','Last checked: ')+cachedUpdateAt : tr('未確認','Not checked'));
  const checkBtn = button(tr('↻ アップデートを確認','↻ Check for updates'),() => refresh('latest'));
  const reinstallBtn = button(tr('再インストールを確認','Check reinstall'),() => refresh('current'));
  const checkGroup = element('div',null,'row');
  checkGroup.append(checkBtn,reinstallBtn);
  metaRow.append(checkedEl,checkGroup);
  summaryCard.append(versions,metaRow);

  const actions = element('div',null,'update-actions');
  const applyBtn = button(tr('今すぐ適用','Apply update'),() => runInstall(),'primary');
  const saveBtn = button(tr('⬇ インストーラーを保存','⬇ Save installer'),() => runSave());
  const openBtn = button(tr('↗ GitHub リリースを開く','↗ Open GitHub Release'),() => api.updateOpenRelease(cachedUpdateInfo?.releaseUrl));
  const laterBtn = button(tr('🕒 後で通知','🕒 Remind later'),() => { if (onClose) onClose(); });
  const skipBtn = button(tr('このバージョンをスキップ','Skip this version'),() => toggleSkip());
  applyBtn.hidden = true;
  laterBtn.hidden = !onClose;
  skipBtn.hidden = true;
  actions.append(applyBtn,saveBtn,openBtn,laterBtn,skipBtn);

  const progress = document.createElement('progress');
  progress.className = 'update-progress';
  progress.max = 100;
  progress.value = 0;
  progress.hidden = true;
  const statusText = element('p');
  statusText.style.margin = '0';

  const notesCard = element('div',null,'update-notes-card');
  const notesHead = element('div',null,'update-notes-head');
  const notesTitle = element('strong',tr('リリースノート','Release notes'));
  const notesGithub = button(tr('↗ GitHub','↗ GitHub'),() => api.updateOpenRelease(cachedUpdateInfo?.releaseUrl));
  notesHead.append(notesTitle,notesGithub);
  const notesBody = element('div',null,'update-notes-body');
  notesCard.append(notesHead,notesBody);

  panel.append(header,summaryCard,actions,progress,statusText,notesCard);

  function renderInfo(info) {
    if (!info) {
      renderReleaseNotes(notesBody,'');
      saveBtn.disabled = true;
      return;
    }
    cachedUpdateInfo = info;
    const latest = info.latestVersion || info.currentVersion;
    latestVerEl.textContent = 'v'+latest;
    latestBox.classList.toggle('is-new',Boolean(info.available && !info.reinstall));
    dateEl.textContent = info.publishedAt ? info.publishedAt.slice(0,10) : '—';
    notesTitle.textContent = tr('リリースノート','Release notes')+` (v${latest})`;
    renderReleaseNotes(notesBody,info.notes);
    saveBtn.disabled = !info.filename;
    const hasNew = Boolean(info.available);
    badge.textContent = !hasNew ? tr('最新','Up to date')+' v'+info.currentVersion :
      info.reinstall ? tr('再インストール可能','Reinstall')+' v'+latest : tr('更新あり','Update available')+' v'+latest;
    applyBtn.hidden = !hasNew;
    if (hasNew) {
      applyBtn.textContent = info.reinstall ? tr('🚀 v{version} を再インストール','🚀 Reinstall v{version}',{version:latest}) :
        tr('🚀 v{version} を今すぐ適用','🚀 Install v{version} now',{version:latest});
      applyBtn.disabled = !info.supported || info.needsMove;
    }
    const showSkip = hasNew && !info.reinstall;
    skipBtn.hidden = !showSkip;
    if (showSkip) {
      const skipped = state.skippedVersion === latest;
      skipBtn.textContent = skipped ?
        tr('スキップ中: v{version} (解除)','Skipped: v{version} (Undo)',{version:latest}) :
        tr('このバージョンをスキップ','Skip this version');
      skipBtn.classList.toggle('primary',skipped);
    }
    if (hasNew && !info.supported) {
      statusText.textContent = tr('アプリ内適用は配布版（macOS / Windows）で利用できます。「インストーラーを保存」または GitHub リリースから取得できます。',
        'In-app install requires the packaged macOS or Windows build. Use Save installer or GitHub Release.');
    } else if (hasNew && info.needsMove) {
      statusText.textContent = tr('アプリを「アプリケーション」フォルダなどへ移動して再起動してから適用してください。',
        'Move the app to Applications or another writable folder, restart it, then try again.');
    } else if (!hasNew) {
      statusText.textContent = tr('現在お使いのバージョンは最新です。','You are on the latest version.');
    } else {
      statusText.textContent = info.size ? `v${latest} · ${Math.round(info.size/1024/1024)} MB` : '';
    }
  }

  async function toggleSkip() {
    if (!cachedUpdateInfo?.latestVersion) return;
    const v = cachedUpdateInfo.latestVersion;
    state.skippedVersion = state.skippedVersion === v ? '' : v;
    await save(true);
    renderInfo(cachedUpdateInfo);
  }

  async function refresh(mode = 'latest') {
    checkBtn.disabled = reinstallBtn.disabled = true;
    statusText.textContent = tr('GitHub Releasesを確認中…','Checking GitHub Releases…');
    try {
      const info = await api.updateInfo(mode);
      const now = new Date();
      cachedUpdateAt = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
      checkedEl.textContent = tr('最終確認: ','Last checked: ')+cachedUpdateAt;
      renderInfo(info);
    } catch (error) { reportError(statusText,error); }
    finally { checkBtn.disabled = reinstallBtn.disabled = false; }
  }

  async function runInstall() {
    applyBtn.disabled = saveBtn.disabled = true;
    progress.hidden = false; progress.value = 0;
    const unsubscribe = api.onUpdateProgress(percent => {
      progress.value = percent;
      statusText.textContent = tr('ダウンロード中 {percent}%','Downloading {percent}%',{percent});
    });
    try {
      await save(true);
      await api.updateInstall();
      statusText.textContent = tr('更新を適用しています…','Applying the update…');
    } catch (error) {
      reportError(statusText,error);
      applyBtn.disabled = false;
      saveBtn.disabled = !cachedUpdateInfo?.filename;
      progress.hidden = true;
    } finally { unsubscribe(); }
  }

  async function runSave() {
    if (!cachedUpdateInfo?.filename) return;
    saveBtn.disabled = applyBtn.disabled = true;
    progress.hidden = false; progress.value = 0;
    const unsubscribe = api.onUpdateProgress(percent => {
      progress.value = percent;
      statusText.textContent = tr('ダウンロード中 {percent}%','Downloading {percent}%',{percent});
    });
    try {
      const savedPath = await api.updateSave(cachedUpdateInfo.filename);
      statusText.textContent = savedPath ? tr('インストーラーを保存しました: ','Installer saved: ')+savedPath : '';
    } catch (error) { reportError(statusText,error); }
    finally {
      unsubscribe();
      progress.hidden = true;
      saveBtn.disabled = !cachedUpdateInfo?.filename;
      applyBtn.disabled = !cachedUpdateInfo?.available || !cachedUpdateInfo?.supported || cachedUpdateInfo?.needsMove;
    }
  }

  renderInfo(cachedUpdateInfo);
  refresh('latest');
  return panel;
}
function openUpdates() {
  const panel = createUpdatePanel({onClose:() => $('modal').close()});
  const body = element('div',null,'settings-body');
  body.append(panel);
  const pending = modal(tr('アップデートと更新内容','Updates and release notes'),body);
  $('modal').classList.add('settings-modal');
  const closeIcon = button('×',() => $('modal').close(),'settings-close');
  closeIcon.setAttribute('aria-label',tr('閉じる','Close'));
  $('dialogTitle').append(closeIcon);
  const okBtn = $('dialogForm').querySelector('button[value="ok"]');
  if (okBtn) okBtn.hidden = true;
  return pending.finally(() => { if (okBtn) okBtn.hidden = false; });
}
let playlistAIJob, sceneAIJob;
function aiError(code) {
  const errors = {
    provider:tr('設定で利用するAIを選んでください。','Choose an AI provider in Settings.'),
    key:tr('設定でAPIキーを保存してください。','Save an API key in Settings.'),
    invalidKey:tr('APIキーの形式を確認してください。','Check the format of the API key.'),
    storage:tr('OSの資格情報ストアを利用できません。','The OS credential store is unavailable.'),
    localModel:tr('設定でローカルのOllamaモデルを指定してください。','Set an installed local Ollama model in Settings.'),
    binaryPath:tr('公式CLIの実行ファイルをフルパスで指定してください。','Enter the full path to the official CLI executable.'),
    binaryMissing:tr('公式CLIが見つかりません。インストール先を設定してください。','The official CLI was not found. Set its installation path.'),
    cliVersion:tr('公式CLIを最新版に更新してください。','Update the official CLI to a current version.'),
    auth:tr('ログインまたはAPIキーを確認してください。','Check your sign-in or API key.'),
    quota:tr('利用上限に達しました。プランまたはAPIの利用状況を確認してください。','Usage limit reached. Check your plan or API usage.'),
    model:tr('設定のモデル名と利用権限を確認してください。','Check the model name and access in Settings.'),
    timeout:tr('AIの応答がタイムアウトしました。','The AI request timed out.'),
    connection:tr('AIに接続できませんでした。','Could not connect to the AI provider.'),
    format:tr('AIから有効な結果を取得できませんでした。','The AI did not return a valid result.'),
    incomplete:tr('AIの応答が完了しませんでした。','The AI response did not complete.'),
    busy:tr('AIは処理中です。','An AI request is in progress.'),
    cli:tr('公式CLIを実行できませんでした。設定とログインを確認してください。','Could not run the official CLI. Check its setup and sign-in.'),
    cancelled:tr('AIの処理を中止しました。','AI request stopped.')
  };
  return errors[code] || tr('AIサービスを利用できませんでした。','The AI service is unavailable.');
}
function currentProvider() { return state.integrations?.ai?.provider || 'ollama'; }
function showAIProvider() {
  const name = config.aiProviders[currentProvider()]?.label || 'Ollama';
  for (const [prefix,check] of [['playlist','playlistAI'],['scene','sceneAI']]) {
    const label = $(prefix+'Provider');
    label.hidden = !value(check);
    label.textContent = name;
  }
}
function newAIJob(buttonId) {
  if (buttonId) $(buttonId).hidden = false;
  return {id:crypto.randomUUID(),provider:currentProvider(),cancelled:false};
}
async function requestAI(job,task,input,override) {
  if (job.cancelled || (task !== 'test' && job.provider !== currentProvider())) throw Error(aiError('cancelled'));
  const result = await api.aiGenerate(job.id,task,input,override);
  if (job.cancelled || (task !== 'test' && job.provider !== currentProvider())) throw Error(aiError('cancelled'));
  if (!result.ok) throw Error(aiError(result.code));
  return result.value;
}
function cancelAIJob(job) {
  if (!job) return;
  job.cancelled = true;
  api.aiCancel(job.id).catch(() => {});
}
function cancelSceneSearch() {
  sceneRevision++;
  cancelAIJob(sceneAIJob);
}

function aiSettings(saved,onConnected) {
  const available = config.aiProviders;
  const provider = element('select'), model = textInput(), modelSelect = element('select'), executable = textInput(), secret = textInput('password');
  const profiles = Object.fromEntries(Object.keys(available).map(id => {
    const profile = saved.ai?.profiles?.[id] || {};
    return [id,{model:profile.model ?? (id === 'ollama' ? saved.ollama || '' : ''),executable:profile.executable || ''}];
  }));
  provider.replaceChildren(...Object.entries(available).map(([id,item]) => option(item.label,id)));
  provider.value = Object.hasOwn(available,saved.ai?.provider || '') ? saved.ai.provider : 'ollama';
  let shown = provider.value, flags = {}, discovery = {}, catalogs = {}, modelRequest = 0, storageUnavailable = false, testJob;
  model.maxLength = 180;
  executable.maxLength = 4096;
  secret.maxLength = 2048;
  secret.autocomplete = 'new-password';
  const scope = element('p',null,'ai-scope');
  const keyStatus = element('p'), feedback = element('p');
  const connection = element('p',null,'ai-connection');
  connection.setAttribute('role','status');
  keyStatus.setAttribute('aria-live','polite');
  feedback.setAttribute('role','status');
  const keyRow = labelled(tr('APIキー','API key'),secret);
  const pathRow = labelled(tr('CLIのパス','CLI path'),executable);
  const modelRow = labelled(tr('モデル','Model'),modelSelect);
  const customRow = labelled(tr('カスタムモデル','Custom model'),model);
  const modelHelp = element('p',null,'ai-model-help');
  const advanced = optionGroup(tr('詳細設定','Advanced settings'),pathRow);
  const actions = element('div',null,'row');
  const stash = () => { profiles[shown] = {model:(modelSelect.value === '__custom__' ? model.value : modelSelect.value).trim(),executable:executable.value.trim()}; };
  const showKeyStatus = () => {
    keyStatus.textContent = storageUnavailable ? aiError('storage') : flags[shown] ? tr('APIキー保存済み','API key saved') : tr('APIキー未設定','API key missing');
  };
  const updateKey = async value => {
    const target = shown;
    secret.value = '';
    feedback.textContent = '';
    saveKey.disabled = forgetKey.disabled = true;
    try {
      const result = await api.aiKey(target,value);
      if (!result.ok) {
        if (result.code === 'storage') { storageUnavailable = true; showKeyStatus(); }
        throw Error(aiError(result.code));
      }
      storageUnavailable = false;
      flags[target] = Boolean(value.trim());
      showKeyStatus();
      await refreshDiscovery();
      await refreshModelOptions();
    } catch (error) { if (shown === target) reportError(feedback,error); }
    finally { saveKey.disabled = forgetKey.disabled = false; }
  };
  const saveKey = button(tr('キーを保存','Save key'),() => { if (secret.value.trim()) updateKey(secret.value); });
  const forgetKey = button(tr('キーを削除','Remove key'),() => updateKey(''));
  const docs = button(tr('公式セットアップ','Official setup'),() => api.aiDocs(shown));
  const refresh = button(tr('再検出','Detect again'),async () => { await refreshDiscovery(); await refreshModelOptions(); });
  const refreshModels = button(tr('モデルを更新','Refresh models'),() => refreshModelOptions());
  const copyLogin = button(tr('ログイン手順をコピー','Copy sign-in command'),async () => {
    const command = {codex:'codex login',claude:'claude',antigravity:'agy'}[shown];
    if (!command) return;
    await api.copyNotes(command);
    feedback.textContent = tr('コマンドをコピーしました。ターミナルで実行してください。','Command copied. Run it in a terminal.');
  });
  const stop = button(tr('中止','Stop'),() => cancelAIJob(testJob));
  stop.hidden = true;
  const test = button(tr('接続して使用','Connect and use'),async () => {
    stash();
    const target = shown, job = newAIJob();
    testJob = job;
    test.disabled = true;
    provider.disabled = true;
    stop.hidden = false;
    feedback.textContent = tr('テスト用の短いリクエストを送信中…','Sending a short test request…');
    try {
      await requestAI(job,'test',{}, {provider:target,...profiles[target]});
      await onConnected({provider:target,profiles});
      feedback.textContent = tr('接続しました。このAIを使用します。','Connected. This AI is now active.');
      await refreshDiscovery();
    } catch (error) { reportError(feedback,error); }
    finally { testJob = undefined; provider.disabled = false; stop.hidden = true; renderStatus(); }
  });
  actions.append(saveKey,forgetKey,test,stop);
  const guidance = element('p',null,'ai-guidance');
  const setup = element('div',null,'row');
  setup.append(refresh,docs,copyLogin);
  const modelPicker = element('div',null,'ai-model-picker');
  modelPicker.append(modelRow,refreshModels);
  const renderModelChoices = () => {
    const current = profiles[shown].model;
    const listed = catalogs[shown]?.models || [];
    const fallback = available[shown].defaultModel;
    modelSelect.replaceChildren(option(fallback ? tr('既定のモデル（{model}）','Default model ({model})',{model:fallback}) :
      tr('CLIの既定モデル','CLI default model'),''),
      ...listed.map(name => option(name,name)),option(tr('カスタムモデルを入力','Enter a custom model'),'__custom__'));
    modelSelect.value = current && !listed.includes(current) ? '__custom__' : current;
    model.value = modelSelect.value === '__custom__' ? current : '';
    customRow.hidden = modelSelect.value !== '__custom__';
    const catalog = catalogs[shown];
    modelHelp.textContent = !catalog ? tr('モデル一覧を取得中…','Loading models…') :
      catalog.source === 'live' ? tr('接続先から{count}件のモデルを取得しました。','Loaded {count} models from this connection.',{count:listed.length}) :
        catalog.source === 'cache' ? tr('CLIのローカルキャッシュから取得した候補です。','Model choices from the CLI local cache.') :
          catalog.source === 'suggested' ? tr('CLIのモデル別名です。利用可否は接続テストで確認します。','CLI model aliases. The connection test confirms access.') :
            catalog.code === 'key' ? tr('APIキーを保存するとモデル一覧を取得できます。','Save an API key to load models.') :
              tr('モデル一覧を取得できませんでした。既定またはカスタムモデルを使えます。','Could not load models. Use the default or a custom model.');
  };
  const refreshModelOptions = async () => {
    stash();
    const target = shown, request = ++modelRequest;
    refreshModels.disabled = true;
    modelHelp.textContent = tr('モデル一覧を取得中…','Loading models…');
    try {
      const result = await api.aiModels(target,executable.value.trim());
      catalogs[target] = result;
      if (request !== modelRequest || target !== shown) return;
      const customSelected = modelSelect.value === '__custom__';
      const customValue = model.value;
      stash();
      if (target === 'ollama' && !customSelected && result.models.length && !result.models.includes(profiles[target].model))
        profiles[target].model = result.models[0];
      renderModelChoices();
      if (customSelected) {
        modelSelect.value = '__custom__';
        model.value = customValue;
        customRow.hidden = false;
      }
    } catch (error) {
      if (request === modelRequest && target === shown) { catalogs[target] = {models:[],source:'unavailable'}; renderModelChoices(); }
    } finally { if (request === modelRequest) refreshModels.disabled = false; }
  };
  const refreshDiscovery = async () => {
    refresh.disabled = true;
    connection.textContent = tr('接続先を確認中…','Checking available connections…');
    try {
      discovery = await api.aiDiscover();
      renderStatus();
    } catch (error) { reportError(connection,error); }
    finally { refresh.disabled = false; }
  };
  const renderStatus = () => {
    const state = discovery[shown]?.state;
    const labels = {
      ready:tr('利用できます','Ready to use'),
      installed:tr('CLIを検出しました。接続して確認してください','CLI found. Connect to verify'),
      key:tr('APIキーを保存してください','Save an API key'),
      storage:aiError('storage'),
      service:tr('Ollamaを起動してください','Start Ollama'),
      models:tr('Ollamaでモデルをダウンロードしてください','Download a model in Ollama'),
      binary:tr('公式CLIをインストールしてください','Install the official CLI'),
      auth:tr('公式CLIでログインしてください','Sign in with the official CLI')
    };
    connection.textContent = state ? labels[state] : tr('「再検出」で接続先を確認できます','Detect available connections');
    connection.dataset.state = state || 'unknown';
    const item = available[shown];
    test.disabled = Boolean(testJob) || (!['ready','installed'].includes(state) &&
      !(item.kind === 'cli' && /^(?:\/|[A-Za-z]:[\\/])/.test(executable.value.trim())));
    copyLogin.hidden = item.kind !== 'cli' || !['auth','installed'].includes(state);
    guidance.textContent = item.kind === 'local' ?
      (state === 'models' ? tr('Ollamaでモデルを取得した後、再検出してください。','Get a model in Ollama, then detect again.') :
        tr('ローカルモデルは自動で選択します。ドロップダウンで変更できます。','A local model is selected automatically. Change it in the dropdown.')) :
      item.kind === 'cli' ? tr('公式CLIでのログインを使います。APIキーの入力は不要です。','Use the official CLI sign-in. No API key is needed.') :
        tr('キーを保存してから「接続して使用」を押してください。APIの利用枠・料金が適用されます。','Save a key, then select Connect and use. API quotas and billing apply.');
  };
  const render = () => {
    const {kind,defaultModel,binary} = available[shown];
    model.placeholder = defaultModel || (kind === 'local' ? 'qwen3:4b' : tr('CLIの既定モデル','CLI default model'));
    renderModelChoices();
    executable.value = profiles[shown].executable;
    executable.placeholder = binary || '';
    secret.value = '';
    keyRow.hidden = keyStatus.hidden = saveKey.hidden = forgetKey.hidden = kind !== 'api';
    pathRow.hidden = kind !== 'cli';
    if (kind === 'local') scope.textContent = tr('選曲の曲情報と場面検索の字幕テキストをこのPCのOllamaに渡します。','Track metadata and subtitle text go to Ollama on this computer.');
    else if (kind === 'cli') scope.textContent = tr('公式CLIで先に自分のアカウントにログインしてください。AI実行時に検索語、曲情報または字幕テキストが提供元に送信されます。','Sign in to your own account in the official CLI first. AI requests send your query and track metadata or subtitle text to the provider.');
    else scope.textContent = tr('検索語、曲情報または字幕テキストを選択したAPIに送信します。APIの利用枠・料金が適用されます。','Your query and track metadata or subtitle text go to this API. API quotas and billing apply.');
    feedback.textContent = '';
    showKeyStatus();
    renderStatus();
  };
  provider.onchange = () => { stash(); shown = provider.value; render(); if (box.open) refreshModelOptions(); };
  modelSelect.onchange = () => { customRow.hidden = modelSelect.value !== '__custom__'; stash(); if (!customRow.hidden) model.focus(); };
  model.oninput = stash;
  executable.oninput = renderStatus;
  render();
  const box = optionGroup(tr('AIプロバイダー','AI provider'),labelled(tr('接続方式','Connection'),provider),
    connection,guidance,modelPicker,modelHelp,customRow,keyRow,keyStatus,actions,advanced,setup,scope,feedback);
  box.addEventListener('toggle',async () => {
    if (!box.open) return;
    try {
      const status = await api.integrationStatus();
      flags = status.aiKeys || {};
      storageUnavailable = Boolean(status.storageUnavailable);
      showKeyStatus();
      await refreshDiscovery();
      await refreshModelOptions();
    }
    catch (error) { reportError(feedback,error); }
  });
  return {
    box,
    close:() => { secret.value = ''; cancelAIJob(testJob); },
    value() { stash(); return {provider:shown,profiles}; }
  };
}

async function openSettings(section = '') {
  const languagePicker = element('select'), theme = element('select');
  OnigiriLocale.languageOptions(languagePicker);
  theme.replaceChildren(...themeOrder.map(id => option(themeName(id),id)));
  languagePicker.value = state.language; theme.value = state.theme;
  const config = state.integrations || {};
  const paths = Object.fromEntries(['ffmpeg','ffprobe','whisper','whisperModel','region'].map(key => [key,textInput('text',config[key] || '')]));
  paths.ffmpeg.placeholder = '/path/to/ffmpeg';
  paths.ffprobe.placeholder = '/path/to/ffprobe';
  paths.whisper.placeholder = '/path/to/whisper-cli';
  paths.whisperModel.placeholder = '/path/to/ggml-base.bin';
  paths.region.placeholder = 'JP / NZ / US';
  paths.region.maxLength = 2;
  const toolStatus = element('p',tr('未検出のツールは公式サイトから導入し、「インストール済みを検出」で入力できます。','Install missing tools from the official sites, then use Detect installed tools to fill their paths.'));
  toolStatus.setAttribute('role','status');
  const toolHelp = element('div',null,'media-tool-help');
  const toolSteps = document.createElement('ol');
  toolSteps.append(
    element('li',tr('FFmpegをダウンロードして展開し、同じbinフォルダにある ffmpeg.exe と ffprobe.exe を指定します。','Download and extract FFmpeg, then choose ffmpeg.exe and ffprobe.exe from its bin folder.')),
    element('li',tr('whisper.cppのWindows版をダウンロードして展開し、whisper-cli.exe を指定します。','Download the Windows build of whisper.cpp, extract it, then choose whisper-cli.exe.')),
    element('li',tr('Whisperモデル（.bin）をダウンロードし、そのファイルを指定します。','Download a Whisper model (.bin), then choose that file.'))
  );
  toolHelp.append(
    element('p',tr('Windowsで文字起こしを使う手順','How to set up transcription on Windows')),
    toolSteps,
    element('p',tr('入力欄へ直接入力する代わりに、各欄の「ファイルを選択」を使えます。','Use Choose file beside each field instead of typing a path.'))
  );
  const toolActions = element('div',null,'row');
  const detectTools = button(tr('インストール済みを検出','Detect installed tools'),async () => {
    const found = await api.mediaToolDetect();
    for (const [key,value] of Object.entries(found || {})) if (paths[key]) paths[key].value = value;
    const labels = Object.keys(found || {}).map(key => ({ffmpeg:'FFmpeg',ffprobe:'ffprobe',whisper:'whisper-cli'})[key]).filter(Boolean);
    toolStatus.textContent = labels.length ?
      tr('検出しました: {items}','Detected: {items}',{items:labels.join(', ')}) :
      tr('PATHから実行ファイルを検出できませんでした。公式サイトから導入し、実行ファイルを指定してください。','No executables were found on PATH. Install them from the official sites and choose their files.',{});
  });
  const openToolGuide = page => api.mediaToolSetup(page).catch(error => reportError(toolStatus,error));
  const chooseFile = (key,kind) => button(tr('ファイルを選択','Choose file'),async () => {
    const selected = await api.mediaToolPick(kind);
    if (selected) paths[key].value = selected;
  });
  const toolField = (label,key,kind) => {
    const controls = element('div',null,'row');
    controls.append(paths[key],chooseFile(key,kind));
    return labelled(label,controls);
  };
  toolActions.append(
    button(tr('FFmpegの入手先','Get FFmpeg'),() => openToolGuide('ffmpeg')),
    button(tr('whisper.cppの入手先','Get whisper.cpp'),() => openToolGuide('whisper')),
    button(tr('モデルの入手先','Get a model'),() => openToolGuide('model')),
    detectTools
  );
  const convert = textInput('checkbox');
  convert.checked = Boolean(config.convert);
  const losslessConvert = textInput('checkbox');
  losslessConvert.checked = Boolean(config.losslessConvert);
  const key = textInput('password');
  key.autocomplete = 'new-password';
  key.maxLength = 200;
  const accounts = element('p');
  const keyFeedback = element('p',null,'key-feedback');
  keyFeedback.setAttribute('role','status');
  const accountButtons = element('div',null,'row');
  const refresh = async () => {
    const flags = await api.integrationStatus();
    if (flags.storageUnavailable) { accounts.textContent = aiError('storage'); return; }
    accounts.textContent = [
      flags.key ? tr('検索キー設定済み','Search key stored') : tr('検索キー未設定','Search key missing'),
      flags.client ? tr('OAuth設定済み','OAuth client imported') : tr('OAuth未設定','OAuth client missing'),
      flags.connected ? tr('Google連携済み','Google connected') : tr('Google未連携','Google disconnected')
    ].join(' · ');
  };
  const accountAction = (label,callback) => {
    const control = button(label,async () => {
      for (const item of accountButtons.querySelectorAll('button')) item.disabled = true;
      try { await callback(); await refresh(); } catch (error) { reportError(keyFeedback,error); }
      finally { for (const item of accountButtons.querySelectorAll('button')) item.disabled = false; }
    });
    accountButtons.append(control);
  };
  const updateSearchKey = async value => {
    keyFeedback.textContent = tr('OSの資格情報ストアに保存中です。確認画面が開いた場合は許可してください。','Saving to the OS credential store. Approve the prompt if one appears.');
    await new Promise(resolve => setTimeout(resolve,30));
    const result = await api.youtubeKey(value);
    if (!result.ok) throw Error(aiError(result.code));
    key.value = '';
    keyFeedback.textContent = value ? tr('検索キーを保存しました。','Search key saved.') : tr('検索キーを削除しました。','Search key removed.');
  };
  accountAction(tr('検索キーを保存','Save search key'),() => { if (key.value.trim()) return updateSearchKey(key.value); });
  accountAction(tr('検索キーを削除','Remove search key'),() => updateSearchKey(''));
  accountAction(tr('OAuth設定を読み込む','Import OAuth client'),() => api.googleClient());
  accountAction(tr('Googleに接続','Connect Google'),async () => {
    accounts.textContent = tr('システムブラウザでGoogle認証を完了してください。','Finish Google authorization in your system browser.');
    await api.googleConnect();
  });
  accountAction(tr('連携を解除','Disconnect'),() => api.googleDisconnect());
  refresh().catch(error => reportError(accounts,error));
  const utilities = optionGroup(tr('メディアツール','Media tools'),
    labelled(tr('ホストでの変換を許可','Allow host conversion'),convert),
    labelled(tr('ロスレス変換（FLAC）を優先','Prefer lossless conversion (FLAC)'),losslessConvert),
    toolHelp,
    toolField('FFmpeg','ffmpeg','executable'),toolField('ffprobe','ffprobe','executable'),
    toolField('whisper-cli','whisper','executable'),toolField(tr('Whisperモデル','Whisper model'),'whisperModel','model'),toolStatus,toolActions);
  const ai = aiSettings(config,async selected => {
    state.integrations = {...state.integrations,ai:structuredClone(selected)};
    await save(true);
    showAIProvider();
  });
  const setupSteps = element('ol',null,'youtube-setup-steps');
  for (const step of [
    tr('Google Cloudでプロジェクトを選択・作成します。','Select or create a Google Cloud project.'),
    tr('YouTube Data API v3を有効にします。','Enable YouTube Data API v3.'),
    tr('認証情報でAPIキーを作成し、ここに貼り付けます。','Create an API key under Credentials, then paste it here.')
  ]) setupSteps.append(element('li',step));
  const setupLinks = element('div',null,'row youtube-setup-links');
  for (const [label,page] of [
    [tr('公式手順','Official guide'),'guide'],
    [tr('APIを有効化','Enable API'),'api'],
    [tr('APIキーを作成','Create API key'),'credentials']
  ]) setupLinks.append(button(label,() => api.youtubeSetup(page).catch(error => reportError(keyFeedback,error))));
  const google = optionGroup('YouTube',labelled('Data API key',key),labelled(tr('視聴地域','Viewing region'),paths.region),
    accounts,accountButtons,keyFeedback,setupSteps,setupLinks,element('p',tr('検索語はYouTubeに送信されます。非公開リストを作成するときだけ曲の動画IDを送信します。','Search terms go to YouTube. Video IDs are sent when creating a private playlist.')));
  const update = createUpdatePanel({onClose:() => $('modal').close()});
  const resetResult = element('p');
  const clearHistoryBtn = button(tr('再生履歴を削除','Clear playback history'),async () => {
    state.history = [];
    state.positions = {};
    await syncLibraryFiles();
    renderLists();
    await save(true);
    resetResult.textContent = tr('再生履歴を削除しました。','Playback history cleared.');
  });
  const clearLibraryBtn = button(tr('ライブラリを消去','Clear library'),async () => {
    await api.clearLibrary();
    items.clear();
    state.queue = [];
    state.index = -1;
    state.history = [];
    state.positions = {};
    state.favorites = [];
    state.playCounts = {};
    state.external = {};
    clearCurrent();
    renderLists();
    await save(true);
    resetResult.textContent = tr('ライブラリを消去しました。','Library cleared.');
  });
  const resetSoundBtn = button(tr('音質・EQ設定を初期化','Reset sound settings'),async () => {
    state.sound = OnigiriSound.settings();
    soundPanel.replace(state.sound);
    updateAudio();
    await save(true);
    resetResult.textContent = tr('音質・EQ設定を初期化しました。','Sound settings reset.');
  });
  const resetAppBtn = button(tr('再生・表示設定を初期化','Reset app settings'),async () => {
    state.purpose = defaults.purpose;
    state.complexity = defaults.complexity;
    state.drawerOpen = defaults.drawerOpen;
    state.theme = defaults.theme;
    state.language = defaults.language;
    state.sound = OnigiriSound.settings();
    for (const id of fields) {
      const el = $(id);
      if (!el) continue;
      if (el.type === 'checkbox') el.checked = el.defaultChecked;
      else if (el.tagName === 'SELECT') {
        const def = Array.from(el.options).findIndex(opt => opt.defaultSelected);
        el.selectedIndex = def >= 0 ? def : 0;
      } else el.value = el.defaultValue;
    }
    languagePicker.value = state.language;
    theme.value = state.theme;
    syncMixer();
    soundPanel.replace(state.sound);
    renderTheme();
    renderMode();
    updateAudio();
    updateAmbience();
    updateTone();
    language();
    await save(true);
    resetResult.textContent = tr('再生・表示設定を初期化しました。','App settings reset.');
  });
  const exportBackupBtn = button(tr('バックアップ書き出し','Export backup (JSON)'),() => {
    const payload = {
      app:'Onigiri Player',version:configVersion,exportedAt:new Date().toISOString(),
      data:{
        purpose:state.purpose,complexity:state.complexity,theme:state.theme,language:state.language,
        lists:state.lists,presets:state.presets,notes:state.notes,favorites:state.favorites,
        trackSettings:state.trackSettings,meditationStats:state.meditationStats,metadata:state.metadata,
        sound:state.sound,controls:state.controls
      }
    };
    downloadText('onigiri-player-backup.json',JSON.stringify(payload,null,2),'application/json');
    resetResult.textContent = tr('バックアップを書き出しました。','Backup exported.');
  });
  const backupInput = document.createElement('input');
  backupInput.type = 'file'; backupInput.accept = '.json,application/json'; backupInput.hidden = true;
  backupInput.onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5*1024*1024) {
      resetResult.textContent = tr('バックアップファイルが大きすぎます。','Backup file is too large.');
      return;
    }
    const safeKey = key => typeof key === 'string' && key.length > 0 && key.length <= 150 && !['__proto__','constructor','prototype'].includes(key);
    const cleanText = (val,max = 300) => typeof val === 'string' ? val.slice(0,max) : '';
    try {
      const parsed = JSON.parse(await file.text());
      const data = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Invalid backup');
      if (Array.isArray(data.lists)) {
        state.lists = data.lists.slice(0,200).filter(item => item && typeof item === 'object').map(item => ({
          name:cleanText(item.name,200) || tr('プレイリスト','Playlist'),
          ids:Array.isArray(item.ids) ? item.ids.filter(id => typeof id === 'string' && id.length <= 120).slice(0,1000) : []
        }));
      }
      if (data.presets && typeof data.presets === 'object' && !Array.isArray(data.presets)) {
        const nextPresets = {};
        for (const [k,v] of Object.entries(data.presets).slice(0,100)) {
          if (!safeKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
          const entry = {};
          for (const field of fields) if (Object.hasOwn(v,field) && ['string','number','boolean'].includes(typeof v[field])) entry[field] = v[field];
          entry.sound = OnigiriSound.settings(v.sound);
          nextPresets[k] = entry;
        }
        state.presets = nextPresets;
      }
      if (Array.isArray(data.notes)) {
        state.notes = data.notes.slice(0,2000).filter(n => n && typeof n.id === 'string' && typeof n.text === 'string').map(n => ({
          id:cleanText(n.id,120),
          time:Number.isFinite(Number(n.time)) && Number(n.time) >= 0 ? Number(n.time) : 0,
          text:cleanText(n.text,2000)
        })).filter(n => n.id && n.text);
      }
      if (Array.isArray(data.favorites)) {
        state.favorites = data.favorites.filter(id => typeof id === 'string' && id.length <= 120).slice(0,1000);
      }
      if (data.trackSettings && typeof data.trackSettings === 'object' && !Array.isArray(data.trackSettings)) {
        const nextTracks = {};
        for (const [k,v] of Object.entries(data.trackSettings).slice(0,200)) {
          if (!safeKey(k) || !v || typeof v !== 'object') continue;
          const speed = limit(v.speed,.25,3);
          const seg = Array.isArray(v.segment) && v.segment.length === 2 && v.segment.every(n => Number.isFinite(Number(n)) && Number(n) >= 0) && Number(v.segment[1]) > Number(v.segment[0])
            ? [Number(v.segment[0]),Number(v.segment[1])] : undefined;
          nextTracks[k] = {speed,...(seg ? {segment:seg} : {})};
        }
        state.trackSettings = nextTracks;
      }
      if (data.meditationStats && typeof data.meditationStats === 'object') {
        state.meditationStats = {
          sessions:Math.max(0,Math.floor(Number(data.meditationStats.sessions) || 0)),
          minutes:Math.max(0,Number(data.meditationStats.minutes) || 0)
        };
      }
      if (data.metadata && typeof data.metadata === 'object' && !Array.isArray(data.metadata)) {
        const nextMeta = {};
        for (const [k,v] of Object.entries(data.metadata).slice(0,2000)) {
          if (!safeKey(k) || !v || typeof v !== 'object') continue;
          nextMeta[k] = {
            ...(typeof v.title === 'string' ? {title:cleanText(v.title,300)} : {}),
            ...(typeof v.artist === 'string' ? {artist:cleanText(v.artist,200)} : {}),
            ...(typeof v.album === 'string' ? {album:cleanText(v.album,200)} : {}),
            ...(Number.isFinite(Number(v.duration)) && Number(v.duration) >= 0 ? {duration:Number(v.duration)} : {})
          };
        }
        state.metadata = nextMeta;
      }
      if (data.sound) state.sound = OnigiriSound.settings(data.sound);
      if (data.controls && typeof data.controls === 'object' && !Array.isArray(data.controls)) {
        const safeControls = {};
        for (const field of fields) {
          if (Object.hasOwn(data.controls,field) && ['string','number','boolean'].includes(typeof data.controls[field])) {
            safeControls[field] = data.controls[field];
          }
        }
        useControls(safeControls);
        $('caption').dataset.size = value('subtitleSize') || 'medium';
      }
      if (purposes.includes(data.purpose)) state.purpose = data.purpose;
      if (complexityLevels.includes(data.complexity)) state.complexity = data.complexity;
      if (themeOrder.includes(data.theme)) { state.theme = data.theme; theme.value = state.theme; }
      if (OnigiriLocale.supported(data.language)) { state.language = data.language; languagePicker.value = state.language; }
      soundPanel.replace(state.sound);
      syncOutputProfile();
      syncFavoriteButton();
      syncVisualizerVisibility();
      renderTheme(); renderMode(); renderLists(); renderMeditationStats();
      updateAudio(); updateAmbience(); updateTone(); language();
      await save(true);
      resetResult.textContent = tr('バックアップを復元しました。','Backup restored.');
    } catch {
      resetResult.textContent = tr('バックアップの読み込みに失敗しました。','Could not read backup file.');
    }
  };
  const importBackupBtn = button(tr('バックアップ復元','Restore backup (JSON)'),() => backupInput.click());
  const resetActions = element('div',null,'row');
  resetActions.append(exportBackupBtn,importBackupBtn,backupInput,clearHistoryBtn,clearLibraryBtn,resetSoundBtn,resetAppBtn);
  const dataReset = optionGroup(tr('データと初期化','Data and reset'),resetActions,resetResult);
  const generalGrid = element('div',null,'settings-grid-2');
  const langField = labelled(tr('表示言語（メニューバー連動）','Display language'),languagePicker);
  langField.className = 'settings-field';
  const themeField = labelled(tr('カラーテーマ','Color theme'),theme);
  themeField.className = 'settings-field';
  generalGrid.append(langField,themeField);
  const generalPane = element('div',null,'settings-pane');
  generalPane.append(element('div',null,'settings-card'));
  generalPane.firstElementChild.append(generalGrid);
  for (const details of [utilities,ai.box,google,dataReset]) details.open = true;
  const tabs = [
    {id:'general',icon:'⚙',label:tr('全般・表示','General & display'),node:generalPane},
    {id:'media',icon:'♫',label:tr('メディアツール','Media tools'),node:utilities},
    {id:'ai',icon:'✦',label:tr('AI接続','AI connection'),node:ai.box},
    {id:'youtube',icon:'▶',label:'YouTube',node:google},
    {id:'data',icon:'⛁',label:tr('データ・管理','Data & backup'),node:dataReset},
    {id:'updates',icon:'↻',label:tr('バージョン更新','App updates'),node:update}
  ];
  const shell = element('div',null,'settings-shell');
  const nav = element('div',null,'settings-nav');
  nav.setAttribute('role','tablist');
  const body = element('div',null,'settings-body');
  const navButtons = new Map();
  const selectTab = target => {
    for (const tab of tabs) {
      const active = tab.id === target;
      navButtons.get(tab.id)?.setAttribute('aria-selected',String(active));
      tab.node.hidden = !active;
    }
  };
  for (const tab of tabs) {
    const btn = button(`${tab.icon}  ${tab.label}`,() => selectTab(tab.id));
    btn.setAttribute('role','tab');
    navButtons.set(tab.id,btn);
    nav.append(btn);
    body.append(tab.node);
  }
  shell.append(nav,body);
  const initialTab = tabs.some(tab => tab.id === section) ? section : 'general';
  selectTab(initialTab);
  const pending = modal(tr('設定 (Onigiri Player)','Settings (Onigiri Player)'),shell);
  $('modal').classList.add('settings-modal');
  const closeIcon = button('×',() => $('modal').close(),'settings-close');
  closeIcon.setAttribute('aria-label',tr('閉じる','Close'));
  $('dialogTitle').append(closeIcon);
  $('dialogForm').lastElementChild.prepend(element('span',tr('設定は上部の言語・テーマ切替とも同期します。','Syncs with header language and theme controls.'),'settings-hint'));
  if (section === 'youtube') key.focus();
  const accepted = await pending;
  key.value = '';
  ai.close();
  if (accepted) {
    state.language = languagePicker.value;
    state.theme = theme.value;
    state.integrations = {...config,ai:ai.value(),...Object.fromEntries(Object.entries(paths).map(([key,input]) => [key,input.value.trim().slice(0,4096)])),convert:convert.checked,losslessConvert:losslessConvert.checked};
    state.integrations.region = state.integrations.region.toUpperCase();
    await save(true);
    language();
    trackControls();
  }
  refreshYoutubeGuide();
}
function combineDuration(entries) { return entries.reduce((seconds,entry) => seconds+(entry.item.duration || 0),0); }
function setSearchBusy(form,statusOutput,busy,message = '') {
  form.setAttribute('aria-busy',String(busy));
  const submit = form.querySelector('button:not([type]),button[type=submit]');
  if (submit) submit.disabled = busy;
  statusOutput.classList.toggle('busy-status',busy);
  if (message) statusOutput.value = message;
}
function dateLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : new Intl.DateTimeFormat(state.language,{year:'numeric',month:'short',day:'numeric'}).format(date);
}
function countLabel(value) {
  const count = Number(value);
  return Number.isFinite(count) ? new Intl.NumberFormat(state.language,{notation:'compact',maximumFractionDigits:1}).format(count) : '';
}
function metaChip(label,value) { return value ? element('span',label+' '+value,'meta-chip') : null; }
function loadDraft(ids) {
  draft = ids.flatMap(id => {
    const item = items.get(id);
    return item ? [{item:{...item,...state.metadata[id]},reason:tr('保存済みプレイリスト','Saved playlist')}] : [];
  });
  draftToken = crypto.randomUUID();
  draftLimit = 0;
  draftSource = draft.every(entry => entry.item.youtube) ? 'youtube' : 'local';
  $('playlistSource').value = draftSource;
  refreshYoutubeGuide();
  renderDraft();
}
function renderDraft() {
  if (tooltipTarget?.closest('#draftItems')) hideTooltip();
  state.draft = {entries:draft,token:draftToken,limit:draftLimit,source:draftSource};
  $('draftPanel').hidden = !draft.length;
  const duration = combineDuration(draft);
  const unknown = draft.filter(entry => !entry.item.duration).length;
  $('draftTime').value = clock(duration) + (draftLimit ? ' / '+clock(draftLimit) : '') + (unknown ? ' + '+unknown+'?' : '');
  $('draftItems').replaceChildren();
  $('draftExport').hidden = !draft.length || draft.some(entry => !entry.item.youtube);
  draft.forEach((entry,index) => {
    const item = entry.item;
    const controls = [
      controlHint(button(entry.locked ? '●' : '○',() => { entry.locked = !entry.locked; renderDraft(); save(); },'draft-control'),
        entry.locked ? '固定を解除' : 'この結果を固定',entry.locked ? 'Unlock this result' : 'Lock this result'),
      controlHint(button('↑',() => moveDraft(index,-1),'draft-control'),'上へ移動','Move up'),
      controlHint(button('↓',() => moveDraft(index,1),'draft-control'),'下へ移動','Move down'),
      controlHint(button('×',() => { draft.splice(index,1); draftToken = crypto.randomUUID(); renderDraft(); save(); },'draft-control'),'結果から削除','Remove from results')
    ];
    controls[0].setAttribute('aria-pressed',String(entry.locked));
    controls[1].disabled = index === 0;
    controls[2].disabled = index === draft.length-1;
    controls[3].disabled = Boolean(entry.locked);
    if (item.youtube) {
      const replace = controlHint(button('⇄',() => replaceVideo(index).catch(error => reportError($('selectionStatus'),error)),'draft-control'),
        '別の動画を探す','Find an alternate video');
      replace.disabled = Boolean(entry.locked);
      controls.push(replace);
    }
    const controlBar = element('div',null,'item-controls');
    controlBar.append(...controls);
    const li = row($('draftItems'),item.name,() => {
      registerExternal([item]);
      enqueue([item],true);
    },[controlBar]);
    const metadata = element('span',null,'item-meta');
    metadata.append(...[
      metaChip(tr('時間','Duration'),item.duration ? clock(item.duration) : tr('不明','Unknown')),
      metaChip(tr('チャンネル','Channel'),item.channel),
      metaChip(tr('公開日','Published'),dateLabel(item.publishedAt)),
      metaChip(tr('視聴回数','Views'),countLabel(item.views)),
      metaChip(tr('分類','Category'),item.category)
    ].filter(Boolean));
    li.firstElementChild.append(metadata);
    const detail = [
      item.officialHint ? tr('公式表記あり','Official wording') : '',item.available === false ? tr('地域制限','Restricted in region') : '',
      item.embeddable === false ? tr('外部再生のみ','External playback only') : '',entry.reason].filter(Boolean).join(' · ');
    if (detail) li.firstElementChild.append(element('small',detail,'item-detail'));
  });
}
function moveDraft(index,delta) {
  const to = index+delta;
  if (to < 0 || to >= draft.length) return;
  [draft[index],draft[to]] = [draft[to],draft[index]];
  draftToken = crypto.randomUUID();
  renderDraft(); save();
}
function registerExternal(list) {
  for (const item of list) if (item.youtube) {
    items.set(item.id,item);
    state.external = {...state.external,[item.id]:item};
  }
}
function picker(items, label, format) {
  const select = element('select');
  items.forEach((item,index) => select.append(option(format(item),index)));
  return {select,field:labelled(label,select)};
}
async function replaceVideo(index) {
  const old = draft[index];
  if (!old || old.locked) return;
  setSearchBusy($('selectTracks'),$('selectionStatus'),true,tr('代替候補を検索中…','Searching for alternate videos…'));
  const query = old.item.name.replace(/\s*[|｜]\s*.*$/,'').slice(0,95);
  let candidates;
  try {
    candidates = (await api.youtubeSearch(query,state.integrations?.region || '',old.item.youtube))
      .filter(item => !draft.some(entry => entry.item.id === item.id));
  } finally { setSearchBusy($('selectTracks'),$('selectionStatus'),false); }
  $('selectionStatus').value = '';
  if (!candidates.length) {
    $('selectionStatus').value = tr('差し替え候補が見つかりませんでした。','No alternate videos found.');
    return;
  }
  const {select,field} = picker(candidates,tr('候補','Candidate'),item => [item.name,item.channel,clock(item.duration)].join(' · '));
  if (await modal(tr('動画を差し替える','Replace video'),field)) {
    const candidate = candidates[Number(select.value)];
    if (draftLimit && combineDuration(draft)-old.item.duration+candidate.duration > draftLimit) {
      $('selectionStatus').value = tr('差し替えると指定時間を超えます。','The replacement would exceed the duration limit.');
      return;
    }
    draft[index] = {item:candidate,reason:tr('手動で差し替え','Replaced manually')};
    draftToken = crypto.randomUUID();
    renderDraft(); save();
  }
}
async function buildDraft(event) {
  event.preventDefault();
  if (draftSearch) return;
  const prompt = value('request').trim();
  if (!prompt) return;
  draftSearch = true;
  const source = value('playlistSource'), ai = value('playlistAI'), original = draft;
  const job = ai ? newAIJob('cancelPlaylistAI') : null;
  playlistAIJob = job;
  const explicitLimit = Number(prompt.match(/(\d+)\s*(?:分(?:以内)?|minutes?\b|min\b)/i)?.[1] || 0)*60;
  const category = /\bED\b|エンディング/i.test(prompt) && !/\bOP\b|オープニング/i.test(prompt) ? 'ED' :
    /\bOP\b|オープニング/i.test(prompt) && !/\bED\b|エンディング/i.test(prompt) ? 'OP' : '';
  try {
    setSearchBusy($('selectTracks'),$('selectionStatus'),true,tr('候補を準備中…','Preparing candidates…'));
    let candidates, interpreted;
    if (source === 'youtube') {
      const credentials = await api.integrationStatus();
      if (credentials.storageUnavailable) throw Error(aiError('storage'));
      if (!credentials.key) {
        refreshYoutubeGuide();
        throw Error(tr('YouTube検索にはAPIキーが必要です。下の「YouTube APIキーを設定」から登録してください。','YouTube search needs an API key. Use Set up YouTube API key below.'));
      }
      let query = prompt.replace(/\d+\s*(?:分(?:以内)?|minutes?\b|min\b)/gi,'').trim();
      if (ai) {
        interpreted = await requestAI(job,'playlist',{request:prompt,source,candidates:[],previous:original.map(entry => entry.item.name)});
        query = interpreted.query?.trim() || query;
      }
      candidates = await api.youtubeSearch(query,state.integrations?.region || '');
      if (category) candidates = candidates.filter(item => item.category === category);
      if (/フル|full/i.test(prompt)) candidates.sort((a,b) => b.duration-a.duration);
    } else {
      const original = [...items.values()].filter(item => !item.youtube && !item.url);
      if (explicitLimit || ai) await inspectCatalog(original.slice(0,150));
      candidates = original.map(item => ({...item,...state.metadata[item.id]}));
      if (!ai) {
        const search = prompt.toLowerCase().replace(/\d+\s*(?:分(?:以内)?|minutes?\b|min\b)/ig,'');
        const words = search.split(/[\s、,]+/).filter(word => word && !['within','under','and','of','から','以内'].includes(word));
        candidates = candidates.filter(item => words.every(word => [item.name,item.title,item.artist,item.album].join(' ').toLowerCase().includes(word)));
      }
    }
    if (job?.cancelled) throw Error(aiError('cancelled'));
    const locked = draftSource === source ? original.filter(entry => entry.locked) : [];
    const pool = new Map(candidates.map(item => [item.id,item]));
    if (ai && candidates.length) interpreted = await requestAI(job,'playlist',{request:prompt,source,candidates:candidates.slice(0,150).map(item => ({
      id:item.id,name:item.title || item.name,artist:item.artist,channel:item.channel,album:item.album,duration:item.duration,category:item.category
    })),previous:original.map(entry => ({id:entry.item.id,name:entry.item.name,locked:entry.locked}))});
    draftLimit = explicitLimit || (Number(interpreted?.maxMinutes) > 0 ? Number(interpreted.maxMinutes)*60 : /前回|previous|replace|入れ替/i.test(prompt) ? draftLimit : 0);
    const result = [...locked], added = new Set(locked.map(entry => entry.item.id));
    const choice = ai ? interpreted?.tracks || [] : candidates.map(item => ({id:item.id}));
    let elapsed = combineDuration(result);
    for (const suggestion of choice) {
      const item = pool.get(suggestion.id);
      if (!item || item.available === false || added.has(item.id)) continue;
      if (draftLimit && (!item.duration || elapsed+item.duration > draftLimit)) continue;
      elapsed += item.duration || 0;
      added.add(item.id);
      result.push({item,reason:suggestion.reason || tr('検索条件に一致','Matches search filters')});
    }
    if (!result.length) {
      $('selectionStatus').value = interpreted?.message || tr('条件に合う曲がありません。','No tracks matched the request.');
      return;
    }
    draft = result;
    draftSource = source;
    draftToken = crypto.randomUUID();
    renderDraft(); save();
    const shortage = draftLimit && elapsed > draftLimit ? tr('固定曲だけで指定時間を超えています。','Locked tracks alone exceed the time limit.') : '';
    $('selectionStatus').value = [shortage,interpreted?.message, tr('{count}曲','{count} tracks',{count:result.length})].filter(Boolean).join(' · ');
  } catch (error) { reportError($('selectionStatus'),error); }
  finally { setSearchBusy($('selectTracks'),$('selectionStatus'),false); draftSearch = false; playlistAIJob = undefined; $('cancelPlaylistAI').hidden = true; }
}
function downloadText(filename, content, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
  const link = element('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),2000);
}
function storeSubtitle(id, name, cueList, replace = false) {
  const tracks = subtitleSets.get(id) || [];
  const index = replace ? tracks.findIndex(track => track.name === name) : -1;
  if (index >= 0) tracks[index] = {name,cues:cueList};
  else tracks.push({name,cues:cueList});
  subtitleSets.set(id,tracks);
  state.subtitles = Object.fromEntries(subtitleSets);
  save(true);
  if (current?.id === id) {
    trackControls();
    $('subtitleTrack').value = 'e'+(index >= 0 ? index : tracks.length-1);
    updateTextTrack();
  }
}
async function transcribeTrack() {
  if (!current || current.youtube || current.url) return;
  const pick = picker(['auto','ja','en'],tr('音声の言語','Audio language'),lang => ({auto:tr('自動判定','Auto'),ja:'日本語',en:'English'})[lang]);
  const selected = current;
  if (!await modal(tr('音声をローカルで文字起こし','Transcribe audio locally'),pick.field)) return;
  const ticket = ++transcriptRevision;
  $('cancelTranscript').hidden = false;
  $('transcribe').disabled = true;
  $('transcriptStatus').value = tr('文字起こし中…','Transcribing…');
  try {
    const srt = await api.transcribe(selected.id,['auto','ja','en'][Number(pick.select.value)]);
    if (ticket !== transcriptRevision) return;
    const generated = parseSubtitles(srt,'transcript.srt');
    storeSubtitle(selected.id,'Whisper · '+tr('自動文字起こし','Automatic transcription'),generated,true);
    $('transcriptStatus').value = tr('{count}行を生成しました。','{count} lines transcribed.',{count:generated.length});
  } catch (error) { if (ticket === transcriptRevision) reportError($('transcriptStatus'),error); }
  finally { $('cancelTranscript').hidden = true; $('transcribe').disabled = false; }
}
async function editCue() {
  const active = cues();
  if (!active.length || !current) return;
  const id = current.id;
  const timestamp = playbackTime()-Number(value('subtitleOffset'));
  const index = active.findLastIndex(cue => cue.startTime <= timestamp);
  if (index < 0) return;
  const original = active[index], text = element('textarea');
  text.rows = 4;
  text.value = original.text;
  const start = textInput('number',original.startTime), end = textInput('number',original.endTime);
  start.step = end.step = '.01'; start.min = end.min = '0';
  if (!await modal(tr('字幕の文章とタイミング','Subtitle text and timing'),labelled(tr('本文','Text'),text),
    labelled(tr('開始 (秒)','Start (s)'),start),labelled(tr('終了 (秒)','End (s)'),end))) return;
  if (Number(end.value) <= Number(start.value)) throw Error(tr('終了時刻は開始時刻より後にしてください。','End must be after start.'));
  const edited = active.map(cue => ({startTime:cue.startTime,endTime:cue.endTime,text:cue.text}));
  edited[index] = {startTime:Number(start.value),endTime:Number(end.value),text:text.value};
  edited.sort((a,b) => a.startTime-b.startTime);
  const selected = subtitleSets.get(id)?.[Number(value('subtitleTrack').slice(1))];
  const marker = tr('編集','Edited');
  const name = selected?.name?.startsWith(marker+' · ') ? selected.name : marker+' · '+(selected?.name || tr('字幕','Subtitles'));
  storeSubtitle(id,name,edited,true);
}
async function searchScenes(event) {
  event.preventDefault();
  const query = value('scene').trim();
  if (!query || !current) return;
  cancelAIJob(sceneAIJob);
  const id = current.id, ticket = ++sceneRevision;
  const all = cues();
  $('results').replaceChildren();
  $('sceneStatus').value = '';
  const offset = Number(value('subtitleOffset'));
  const insert = (cue,reason) => {
    if (ticket !== sceneRevision || id !== current?.id) return;
    const li = row($('results'),clock(cue.startTime)+' · '+cue.text,() => seek(cue.startTime+offset));
    if (reason) li.firstElementChild.append(element('small',reason,'item-detail'));
  };
  if (!all.length) { $('sceneStatus').value = tr('字幕を選ぶか、音声を文字起こししてください。','Choose subtitles or transcribe the audio first.'); return; }
  if (!value('sceneAI')) all.filter(cue => cue.text.toLowerCase().includes(query.toLowerCase())).forEach(cue => insert(cue));
  else {
    setSearchBusy($('sceneForm'),$('sceneStatus'),true,tr('字幕と文字起こしから場面を検索中…','Searching subtitles or transcript…'));
    const job = newAIJob('cancelSceneAI');
    sceneAIJob = job;
    try {
      const matches = [];
      for (let index = 0; index < all.length; index += 200) {
        if (ticket !== sceneRevision || id !== current?.id) return;
        const block = all.slice(index,index+200);
        const result = await requestAI(job,'scenes',{query,cues:block.map((cue,i) => ({index:i,text:cue.text.slice(0,300)}))});
        result.matches.forEach(match => matches.push({cue:block[match.index],reason:match.reason}));
      }
      matches.slice(0,20).forEach(match => insert(match.cue,match.reason));
    } catch (error) {
      if (ticket === sceneRevision) $('sceneStatus').value = error.message;
      return;
    } finally {
      setSearchBusy($('sceneForm'),$('sceneStatus'),false);
      if (sceneAIJob === job) { sceneAIJob = undefined; $('cancelSceneAI').hidden = true; }
    }
  }
  if (ticket === sceneRevision && id === current?.id) $('sceneStatus').value = $('results').children.length ?
    tr('{count}件の場面が見つかりました。','{count} scenes found.',{count:$('results').children.length}) : tr('一致する場面がありません。','No matching scenes.');
}
async function summarizeTranscript() {
  if (!current) return;
  const all = cues();
  if (!all.length) { $('transcriptStatus').value = tr('字幕を選ぶか、音声を文字起こししてください。','Choose subtitles or transcribe the audio first.'); return; }
  cancelAIJob(sceneAIJob);
  const id = current.id, step = Math.max(1,Math.ceil(all.length/200));
  const sampled = all.filter((_,index) => index % step === 0).slice(0,200);
  const job = newAIJob('cancelSceneAI');
  sceneAIJob = job;
  $('transcriptStatus').value = tr('AIで要約と目次を生成中…','Generating AI summary and chapters…');
  try {
    const result = await requestAI(job,'summarize',{
      language:state.language,
      cues:sampled.map((cue,index) => ({index,text:cue.text.slice(0,300)}))
    });
    if (id !== current?.id) return;
    if (result.summary) state.notes.push({id,time:sampled[0]?.startTime || 0,text:tr('【要約】','[Summary] ')+result.summary});
    for (const ch of result.chapters) {
      const cue = sampled[ch.index];
      if (cue) state.notes.push({id,time:cue.startTime,text:ch.title});
    }
    renderLists(); save();
    $('transcriptStatus').value = result.summary || tr('目次を時刻付きメモに追加しました。','Chapters added to timestamped notes.');
  } finally {
    if (sceneAIJob === job) { sceneAIJob = undefined; $('cancelSceneAI').hidden = true; }
  }
}
async function translateSubtitles() {
  if (!current) return;
  const all = cues();
  if (!all.length) { $('transcriptStatus').value = tr('字幕を選ぶか、音声を文字起こししてください。','Choose subtitles or transcribe the audio first.'); return; }
  const targetLanguage = await named(tr('字幕を翻訳','Translate subtitles'),tr('翻訳先の言語','Target language'));
  if (!targetLanguage) return;
  cancelAIJob(sceneAIJob);
  const id = current.id;
  const job = newAIJob('cancelSceneAI');
  sceneAIJob = job;
  $('transcriptStatus').value = tr('AIで字幕を翻訳中…','Translating subtitles with AI…');
  try {
    const translated = all.map(cue => ({startTime:cue.startTime,endTime:cue.endTime,text:cue.text}));
    for (let offset = 0; offset < all.length; offset += 100) {
      if (id !== current?.id) return;
      const block = all.slice(offset,offset+100);
      const result = await requestAI(job,'translate',{
        targetLanguage,
        cues:block.map((cue,index) => ({index,text:cue.text.slice(0,300)}))
      });
      for (const item of result.translations) {
        if (translated[offset+item.index]) translated[offset+item.index].text = item.text;
      }
    }
    if (id !== current?.id) return;
    storeSubtitle(id,`AI (${targetLanguage})`,translated,true);
    $('transcriptStatus').value = tr('翻訳字幕を追加しました。','Translated subtitle track added.');
  } finally {
    if (sceneAIJob === job) { sceneAIJob = undefined; $('cancelSceneAI').hidden = true; }
  }
}
function notesMarkdown() {
  if (!state.notes.length) return '';
  const text = state.notes.map(note => '- '+clock(note.time)+' · '+itemName(note.id)+' · '+note.text.replace(/\r?\n/g,' ')).join('\n');
  return '# Onigiri Player\n\n'+text+'\n';
}
function wireStudio() {
  $('selectTracks').onsubmit = buildDraft;
  $('playlistSource').onchange = refreshYoutubeGuide;
  $('youtubeKeySettings').onclick = () => openSettings('youtube');
  $('youtubeOfficialGuide').onclick = () => api.youtubeSetup('guide').catch(error => reportError($('youtubeKeyStatus'),error));
  refreshYoutubeGuide();
  $('sceneForm').onsubmit = searchScenes;
  $('cancelPlaylistAI').onclick = () => cancelAIJob(playlistAIJob);
  $('cancelSceneAI').onclick = () => cancelAIJob(sceneAIJob);
  $('sceneAI').onchange = $('playlistAI').onchange = showAIProvider;
  const tasks = {
    draftClear:() => { draft = []; draftLimit = 0; renderDraft(); save(); },
    draftLoad:() => {
      registerExternal(draft.map(entry => entry.item));
      loadList(draft.map(entry => entry.item.id));
    },
    draftSave:async () => {
      const name = await named(tr('下書きからプレイリストを保存','Save draft as playlist'),tr('名前','Name'));
      if (!name) return;
      registerExternal(draft.map(entry => entry.item));
      state.lists.push({name,ids:draft.map(entry => entry.item.id)});
      save(); renderLists();
    },
    draftExport:async () => {
      const name = await named(tr('YouTubeに非公開プレイリストを作成','Create a private YouTube playlist'),tr('名前','Name'));
      if (!name) return;
      $('selectionStatus').value = tr('YouTubeに書き込み中…','Creating the YouTube playlist…');
      const id = await api.youtubeExport({id:draftToken,title:name,ids:draft.map(entry => entry.item.youtube)});
      const link = element('a',tr('非公開プレイリストを開く','Open the private playlist'));
      link.href = 'https://www.youtube.com/playlist?list='+encodeURIComponent(id);
      link.onclick = event => { event.preventDefault(); api.youtubePlaylist(id); };
      $('selectionStatus').replaceChildren(link);
    },
    transcribe:transcribeTrack,
    cancelTranscript:() => {
      transcriptRevision++;
      $('transcriptStatus').value = tr('文字起こしを中止しました。','Transcription canceled.');
      return api.cancelTranscript();
    },
    editCue,
    summarizeTranscript,
    translateSubtitles,
    exportNotes:() => { const notes = notesMarkdown(); if (notes) downloadText('onigiri-player-notes.md',notes,'text/markdown'); },
    copyNotes:async () => {
      const notes = notesMarkdown();
      if (!notes) return;
      await api.copyNotes(notes);
      $('transcriptStatus').value = tr('Onigiri Notesに貼り付けられます。','Ready to paste into Onigiri Notes.');
    }
  };
  for (const [id,task] of Object.entries(tasks)) $(id).onclick = () => Promise.resolve().then(task).catch(error =>
    reportError(id.startsWith('draft') ? $('selectionStatus') : $('transcriptStatus'),error));
}
