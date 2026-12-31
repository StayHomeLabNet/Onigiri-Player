'use strict';
let draft = [], draftToken = '', draftLimit = 0, draftSource = 'local', draftSearch = false;
let sceneRevision = 0, transcriptRevision = 0;
let aiResultMarkdown = '';
const transcriptionLanguages = [
  ['ja','日本語','Japanese'],['en','英語','English'],['zh','中国語','Chinese'],['ko','韓国語','Korean'],
  ['es','スペイン語','Spanish'],['fr','フランス語','French'],['de','ドイツ語','German'],['it','イタリア語','Italian'],
  ['pt','ポルトガル語','Portuguese'],['ru','ロシア語','Russian'],['ar','アラビア語','Arabic'],['hi','ヒンディー語','Hindi'],
  ['nl','オランダ語','Dutch'],['tr','トルコ語','Turkish'],['pl','ポーランド語','Polish'],['id','インドネシア語','Indonesian'],
  ['vi','ベトナム語','Vietnamese'],['uk','ウクライナ語','Ukrainian'],['th','タイ語','Thai']
];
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
function createRequirementGuide(title,items) {
  const box = element('div',null,'media-tool-help');
  const heading = element('p');
  heading.append(element('strong',title));
  const list = element('ul');
  for (const [feature,req] of items) {
    const li = element('li');
    li.append(element('strong',feature),document.createTextNode(': ' + req));
    list.append(li);
  }
  box.append(heading,list);
  return box;
}
function setupStatus(label, status, tone = 'pending', detail = '') {
  const row = element('div',null,'setup-overview-row');
  const text = element('div',null,'setup-status-label');
  text.append(element('strong',label));
  if (detail) text.append(element('span',detail));
  row.append(text,element('span',status,'setup-state '+tone));
  return row;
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
  status.textContent = tr('APIキーを確認中…','Checking API key…');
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
const verifiedAIConnections = new Map();
function aiError(code) {
  const errors = {
    provider:tr('設定で利用するAIを選んでください。','Choose an AI provider in Settings.'),
    key:tr('設定でAPIキーを保存してください。','Save an API key in Settings.'),
    invalidKey:tr('APIキーの形式を確認してください。','Check the format of the API key.'),
    storage:tr('OSの資格情報ストアを利用できません。','The OS credential store is unavailable.'),
    localModel:tr('設定でローカルのOllamaモデルを指定してください。','Set an installed local Ollama model in Settings.'),
    localEndpoint:tr('このPC内のHTTP(S) URLを指定してください（例: http://127.0.0.1:1234/v1）。','Use an HTTP(S) URL on this computer, for example http://127.0.0.1:1234/v1.'),
    binaryPath:tr('公式CLIの実行ファイルをフルパスで指定してください。','Enter the full path to the official CLI executable.'),
    binaryMissing:tr('公式CLIが見つかりません。インストール先を設定してください。','The official CLI was not found. Set its installation path.'),
    cliVersion:tr('公式CLIを最新版に更新してください。','Update the official CLI to a current version.'),
    auth:tr('認証できませんでした。APIキー、公式CLIのログイン、対象プロジェクトの権限を確認してください。','Authentication failed. Check the API key, CLI sign-in, and project permissions.'),
    quota:tr('提供元の利用上限または残高不足です。提供元の請求・利用枠を確認し、時間をおいて再試行してください。','Provider quota or credit limit reached. Check provider billing and usage, then retry later.'),
    cloudProject:tr('Google CloudのプロジェクトIDを入力してください。','Enter a valid Google Cloud project ID.'),
    cloudLocation:tr('Google Cloudのリージョンを確認してください。','Check the Google Cloud location.'),
    gcloudMissing:tr('Google Cloud CLIが見つかりません。インストール後、アプリを再起動してください。','Google Cloud CLI was not found. Install it and restart the app.'),
    adcAuth:tr('Google Cloudの認証情報を取得できません。ターミナルで gcloud auth application-default login を実行してください。','Could not obtain Google Cloud credentials. Run gcloud auth application-default login in a terminal.'),
    model:tr('選択したモデルまたはリクエストを提供元が受け付けませんでした。モデル一覧を更新して選び直してください。','The provider rejected the model or request. Refresh the model list and choose a model again.'),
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
  if (!result.ok) throw Error(aiError(result.code)+(result.httpStatus ? ` (HTTP ${result.httpStatus})` : ''));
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
    return [id,{model:profile.model ?? (id === 'ollama' ? saved.ollama || '' : ''),executable:profile.executable || '',...(available[id].kind === 'cloud' ? {project:profile.project || '',location:profile.location || 'global'} : {}),...(available[id].localEndpoint ? {endpoint:profile.endpoint || available[id].localEndpoint} : {})}];
  }));
  provider.replaceChildren(...Object.entries(available).map(([id,item]) => option(item.label,id)));
  provider.value = Object.hasOwn(available,saved.ai?.provider || '') ? saved.ai.provider : 'ollama';
  let activeProvider = provider.value;
  const method = element('select');
  method.replaceChildren(option(tr('このPCで動かす（ローカルAI）','Run on this PC (local AI)'),'local'),
    option(tr('公式CLIでログイン','Sign in with an official CLI'),'cli'),
    option(tr('APIキーで接続','Connect with an API key'),'api'),
    option(tr('Google Cloud（ADC認証）','Google Cloud (ADC)'),'cloud'));
  const cloudProject = textInput(), cloudLocation = textInput();
  const localEndpoint = textInput();
  localEndpoint.placeholder = 'http://127.0.0.1:1234/v1';
  localEndpoint.maxLength = 2048;
  cloudProject.placeholder = 'my-google-cloud-project';
  cloudLocation.placeholder = 'global / us-central1';
  cloudProject.maxLength = 63; cloudLocation.maxLength = 40;
  const projectRow = labelled(tr('Google Cloud プロジェクトID','Google Cloud project ID'),cloudProject);
  const locationRow = labelled(tr('リージョン','Location'),cloudLocation);
  const endpointRow = labelled(tr('ローカルAIサーバーURL','Local AI server URL'),localEndpoint);
  const methodGuide = element('div',null,'setup-guide');
  const methodText = element('p');
  const methodSteps = element('ol');
  methodGuide.append(methodText,methodSteps);
  const showMethod = () => {
    const kind = available[shown].kind;
    method.value = kind;
    provider.replaceChildren(...Object.entries(available).filter(([,item]) => item.kind === kind).map(([id,item]) => option(item.label,id)));
    provider.value = shown;
    methodText.textContent = kind === 'cloud' ? tr('Google Cloud CLIとADCを使います。GeminiまたはClaudeを選べます。利用にはGoogle Cloudの課金・モデル権限が必要です。','Uses Google Cloud CLI and ADC for Gemini or Claude. Google Cloud billing and model access are required.') : shown === 'vertex' ? tr('Express mode専用APIキーを使います。通常のGoogle Cloud構成は「Google Cloud（ADC認証）」を選んでください。','Use an express mode API key. For a standard project select Google Cloud (ADC).') : available[shown].localEndpoint ? tr('LM Studioやllama.cppなどのOpenAI互換ローカルサーバーに接続します。外部APIキーやサブスクリプションは不要です。','Connect to an OpenAI-compatible local server such as LM Studio or llama.cpp. No external API key or subscription is required.') : kind === 'local' ? tr('外部APIキーは不要です。Ollamaをインストールして起動し、モデルを取得します。','No API key is needed. Install and start Ollama, then download a model.') :
      kind === 'cli' ? tr('ChatGPT・Claude・Antigravityなど、公式サービスのサブスクリプション枠を使う場合は「公式CLIでログイン」を選択してください。APIキー方式とは別の接続方法です。','To use a subscription plan from services such as ChatGPT, Claude, or Antigravity, choose “Sign in with an official CLI”. This is separate from API-key access.') :
        tr('提供元で発行したAPIキーを保存します。APIの利用枠や料金はサブスクリプションとは別の場合があります。','Save an API key issued by the provider. API quotas and charges may differ from subscriptions.');
    const steps = kind === 'cloud' ? [tr('Google Cloud CLIを導入し、ターミナルで gcloud auth application-default login を実行します。','Install Google Cloud CLI and run gcloud auth application-default login in a terminal.'),
      tr('Google Cloudで対象プロジェクトのVertex AI APIと課金を有効化し、使用するモデルのアクセス権を確認します。','Enable the Vertex AI API and billing in your project, and check model access.'),
      tr('プロジェクトIDとモデルが利用可能なリージョンを入力し、「接続して使用」を押します。','Enter the project ID and a supported location, then select Connect and use.')] : kind === 'local' && available[shown].localEndpoint ? [tr('LM Studio、llama.cpp Serverなどを起動し、OpenAI互換APIを有効にします。','Start LM Studio, llama.cpp Server, or another OpenAI-compatible server.'),
      tr('サーバーURLを確認し、「モデルを更新」でモデルを選びます。','Check the server URL, then select Refresh models to choose a model.'),
      tr('「接続して使用」で接続を確認します。','Select Connect and use to verify the connection.')] : kind === 'local' ? [tr('「公式セットアップ」からOllamaを導入して起動します。','Install and start Ollama from Official setup.'),
      tr('ターミナルで ollama pull qwen3:4b を実行し、「再検出」を押します。','Run ollama pull qwen3:4b in a terminal, then select Detect again.')] :
      kind === 'cli' ? [tr('「公式セットアップ」で導入方法を確認します。','Follow the install guide in Official setup.'),
        tr('ターミナルで公式CLIにログインします。「ログイン手順をコピー」が利用できる場合は使えます。','Sign in with the official CLI in a terminal. Use Copy sign-in command when available.'),
        tr('「再検出」を押してから「接続して使用」で確認します。','Select Detect again, then Connect and use to verify.')] :
        [tr('「公式セットアップ」でAPIキーを発行します。','Create an API key through Official setup.'),
          tr('キーを貼り付けて「キーを保存」を押します。','Paste the key and select Save key.'),
          tr('「接続して使用」で確認します。','Select Connect and use to verify.')];
    methodSteps.replaceChildren(...steps.map(step => element('li',step)));
  };
  method.onchange = () => {
    const first = Object.keys(available).find(id => available[id].kind === method.value);
    if (first) { stash(); shown = first; render(); if (box.open) refreshModelOptions(); }
  };
  let shown = provider.value, flags = {}, discovery = {}, catalogs = {}, modelRequest = 0, storageUnavailable = false, testJob;
  const connectionFailures = new Map();
  model.maxLength = 180;
  executable.maxLength = 4096;
  secret.maxLength = 2048;
  secret.autocomplete = 'new-password';
  const scope = element('p',null,'ai-scope');
  const keyStatus = element('p'), feedback = element('p');
  const connection = element('p',null,'ai-connection');
  const aiOverview = element('div',null,'setup-overview');
  const selectedStatus = element('div',null,'setup-overview');
  const otherConnections = optionGroup(tr('ほかの接続先の状態','Other provider status'),aiOverview);
  otherConnections.className = 'setup-details';
  const activeConnection = element('p',null,'ai-connection');
  activeConnection.setAttribute('role','status');
  connection.setAttribute('role','status');
  keyStatus.setAttribute('aria-live','polite');
  feedback.setAttribute('role','status');
  const keyRow = labelled(tr('APIキー','API key'),secret);
  const pathRow = labelled(tr('CLIのパス','CLI path'),executable);
  const modelRow = labelled(tr('モデル','Model'),modelSelect);
  const customRow = labelled(tr('カスタムモデル','Custom model'),model);
  const modelHelp = element('p',null,'ai-model-help');
  const actions = element('div',null,'row');
  const stash = () => { profiles[shown] = {model:(modelSelect.value === '__custom__' ? model.value : modelSelect.value).trim(),executable:executable.value.trim(),...(available[shown].kind === 'cloud' ? {project:cloudProject.value.trim(),location:cloudLocation.value.trim() || 'global'} : {}),...(available[shown].localEndpoint ? {endpoint:localEndpoint.value.trim()} : {})}; };
  const showKeyStatus = () => {
    keyStatus.textContent = storageUnavailable ? aiError('storage') : flags[shown] ? tr('APIキー保存済み','API key saved') : tr('APIキー未設定','API key missing');
  };
  const updateKey = async value => {
    const target = shown;
    verifiedAIConnections.delete(target);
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
    connectionFailures.delete(target);
    testJob = job;
    test.disabled = true;
    provider.disabled = true;
    method.disabled = true;
    stop.hidden = false;
    feedback.textContent = tr('テスト用の短いリクエストを送信中…','Sending a short test request…');
    try {
      if (available[target].kind === 'api' && secret.value.trim()) {
        const saved = await api.aiKey(target,secret.value.trim());
        if (!saved.ok) throw Error(aiError(saved.code));
        secret.value = '';
        flags[target] = true;
        verifiedAIConnections.delete(target);
        showKeyStatus();
      }
      await requestAI(job,'test',{}, {provider:target,...profiles[target]});
      await onConnected({provider:target,profiles});
      activeProvider = target;
      verifiedAIConnections.set(target,JSON.stringify(profiles[target]));
      feedback.textContent = tr('接続しました。このAIを使用します。','Connected. This AI is now active.');
      await refreshDiscovery();
    } catch (error) { verifiedAIConnections.delete(target); connectionFailures.set(target,error.message); reportError(feedback,error); }
    finally { testJob = undefined; provider.disabled = method.disabled = false; stop.hidden = true; renderStatus(); }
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
            catalog.code === 'localEndpoint' ? aiError('localEndpoint') :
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
      if (available[target].kind === 'local' && !customSelected && result.models.length && !result.models.includes(profiles[target].model))
        profiles[target].model = result.models[0];
      if (target === 'gemini' && !profiles[target].model && result.source === 'live' && result.models.length && !result.models.includes(available[target].defaultModel))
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
    const active = activeProvider;
    const activeVerified = ['ready','installed','cloud'].includes(discovery[active]?.state) && verifiedAIConnections.get(active) === JSON.stringify(profiles[active]);
    activeConnection.textContent = tr('現在の接続先: {name} · {status}','Current provider: {name} · {status}',{
      name:available[active]?.label || 'Ollama',
      status:activeVerified ? tr('接続確認済み','Connection verified') :
        ['ready','installed','cloud'].includes(discovery[active]?.state) ? tr('接続テストが必要','Test connection') :
          discovery[active] ? tr('要設定','Setup needed') : tr('確認中','Checking')
    });
    const statusFor = id => {
      const itemState = discovery[id]?.state;
      if (connectionFailures.has(id)) return {label:tr('接続失敗','Connection failed'),tone:'error',detail:connectionFailures.get(id)};
      if (verifiedAIConnections.get(id) === JSON.stringify(profiles[id]) && ['ready','installed','cloud'].includes(itemState))
        return {label:tr('接続確認済み','Connection verified'),tone:'ready',detail:tr('この起動中にテストが成功しました。','A connection test succeeded during this session.')};
      const messages = {
        ready:tr('接続テストを実行してください。','Run a connection test.'),installed:tr('CLIが見つかりました。接続テストでログインを確認します。','CLI found. Test the connection to check sign-in.'),
        key:tr('APIキーを入力して「接続して使用」を押してください。','Enter an API key, then select Connect and use.'),
        auth:tr('公式CLIでログインし直してください。','Sign in again with the official CLI.'),binary:tr('公式CLIを導入するか、その実行ファイルを指定してください。','Install the official CLI or specify its executable.'),
        cloud:tr('プロジェクトID・リージョンを入力し、接続をテストしてください。','Enter a project ID and location, then test the connection.'),
        service:tr('Ollamaを起動してください。','Start Ollama.'),models:tr('Ollamaのモデルをダウンロードしてください。','Download an Ollama model.'),storage:aiError('storage')
      };
      return {label:!itemState ? tr('確認中','Checking') : ['ready','installed'].includes(itemState) ? tr('未確認','Not tested') : tr('設定が必要','Setup needed'),
        tone:!itemState || ['ready','installed'].includes(itemState) ? 'pending' : 'missing',detail:messages[itemState] || tr('接続先を確認しています。','Checking the provider.')};
    };
    const selected = statusFor(shown);
    selectedStatus.replaceChildren(setupStatus(available[shown].label,selected.label,selected.tone,selected.detail));
    aiOverview.replaceChildren(...Object.entries(available).map(([id,item]) => {
      const itemState = discovery[id]?.state;
      const ready = itemState === 'ready';
      const tested = (ready || itemState === 'installed' || itemState === 'cloud') && verifiedAIConnections.get(id) === JSON.stringify(profiles[id]);
      return setupStatus(item.label,tested ? tr('接続確認済み','Connection verified') : ready || itemState === 'installed' ? tr('接続テストが必要','Test connection') :
        !itemState ? tr('確認中','Checking') : tr('設定が必要','Setup needed'),
      tested ? 'ready' : !itemState || ready || itemState === 'installed' ? 'pending' : 'missing');
    }));
    const labels = {
      ready:tr('設定を確認しました。「接続して使用」でテストしてください。','Settings found. Select Connect and use to test.'),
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
    test.disabled = Boolean(testJob);
    copyLogin.hidden = item.kind !== 'cli' || !['auth','installed'].includes(state);
    guidance.textContent = item.kind === 'cloud' ? tr('接続テストはGoogle Cloudの利用枠と料金の対象です。','Connection tests use Google Cloud quota and may incur charges.') : item.kind === 'local' ?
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
    projectRow.hidden = locationRow.hidden = kind !== 'cloud';
    endpointRow.hidden = !available[shown].localEndpoint;
    cloudProject.value = profiles[shown].project || '';
    cloudLocation.value = profiles[shown].location || 'global';
    localEndpoint.value = profiles[shown].endpoint || available[shown].localEndpoint || '';
    executable.placeholder = binary || '';
    secret.value = '';
    keyRow.hidden = keyStatus.hidden = saveKey.hidden = forgetKey.hidden = kind !== 'api';
    pathRow.hidden = kind !== 'cli';
    if (kind === 'cloud') scope.textContent = tr('検索語、曲情報または字幕テキストがGoogle Cloudの選択したモデルに送信されます。','Queries, track metadata or subtitles are sent to the selected Google Cloud model.');
    else if (available[shown].localEndpoint) scope.textContent = tr('接続先はこのPC内のループバックアドレスに限られます。例: http://127.0.0.1:1234/v1','Use a loopback address on this computer, for example http://127.0.0.1:1234/v1.');
    else if (kind === 'local') scope.textContent = tr('選曲の曲情報と場面検索の字幕テキストをこのPCのOllamaに渡します。','Track metadata and subtitle text go to Ollama on this computer.');
    else if (kind === 'cli') scope.textContent = tr('公式CLIで先に自分のアカウントにログインしてください。AI実行時に検索語、曲情報または字幕テキストが提供元に送信されます。','Sign in to your own account in the official CLI first. AI requests send your query and track metadata or subtitle text to the provider.');
    else scope.textContent = tr('検索語、曲情報または字幕テキストを選択したAPIに送信します。APIの利用枠・料金が適用されます。','Your query and track metadata or subtitle text go to this API. API quotas and billing apply.');
    feedback.textContent = '';
    showMethod();
    showKeyStatus();
    renderStatus();
  };
  provider.onchange = () => { stash(); shown = provider.value; render(); if (box.open) refreshModelOptions(); };
  modelSelect.onchange = () => { customRow.hidden = modelSelect.value !== '__custom__'; stash(); if (!customRow.hidden) model.focus(); };
  model.oninput = stash;
  localEndpoint.oninput = stash;
  executable.oninput = renderStatus;
  render();
  const aiGuide = createRequirementGuide(tr('機能と必要な設定の目安','What each feature needs'),[
    [tr('通常の再生・字幕検索・ローカル文字起こし・音響調律','Normal playback, keyword subtitle search, local transcription & Sound/Tuning'),tr('AI接続は不要です（そのまま利用できます）。','No AI connection needed.')],
    [tr('AI場面検索（意味検索）・AI要約と目次生成・AI字幕翻訳','AI semantic scene search, AI summaries & chapters, AI subtitle translation'),tr('下の1〜3を設定し、接続テストが成功している必要があります（APIキー / Ollama / Google Cloud ADC / CLI のいずれか1つ）。','Complete steps 1–3 below and pass a connection test (API key, Ollama, Google Cloud ADC, or CLI).')]
  ]);
  const box = optionGroup(tr('AIプロバイダー','AI provider'),element('h2',tr('AI接続','AI connection'),'setup-title'),
    element('p',tr('使いたい接続方法と接続先を選び、接続テストを行います。','Choose a connection method and provider, then test the connection.'),'setup-intro'),
    aiGuide,
    activeConnection,labelled(tr('1. 接続方法','1. Connection method'),method),
    methodGuide,labelled(tr('2. 接続先','2. Provider'),provider),selectedStatus,
    element('h3',tr('3. モデル・認証を設定して接続する','3. Set model and authentication, then connect'),'setup-title'),
    projectRow,locationRow,endpointRow,guidance,modelPicker,modelHelp,customRow,keyRow,keyStatus,feedback,actions,pathRow,setup,scope,otherConnections);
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

function ttsSettings(saved = {}) {
  const providers = config.ttsProviders || {};
  const selected = element('select');
  const modelPath = textInput('text',saved.modelPath || '');
  const executable = textInput('text',saved.executable || '');
  const style = element('select');
  style.replaceChildren(
    option(tr('目的に応じて自動','Automatic by workout goal'),'auto'),
    option(tr('明るく元気','Bright and energetic'),'bright'),
    option(tr('力強く励ます','Powerful and encouraging'),'powerful'),
    option(tr('落ち着いて案内','Calm and instructive'),'calm')
  );
  style.value = saved.style || 'auto';
  const voiceGender = element('select');
  voiceGender.replaceChildren(
    option(tr('自動（おすすめ）','Automatic (recommended)'),'auto'),
    option(tr('女性の声','Female voice'),'female'),
    option(tr('男性の声','Male voice'),'male')
  );
  voiceGender.value = saved.voiceGender || 'auto';
  selected.replaceChildren(...Object.entries(providers).map(([id,item]) => option(item.label,id)));
  selected.value = Object.hasOwn(providers,saved.provider || '') ? saved.provider : 'native';
  modelPath.placeholder = tr('/ユーザーデータ/models/tts/ またはモデルファイル','/user-data/models/tts/ or a model file');
  executable.placeholder = tr('実行ファイルまたはPythonの場所（任意）','Executable or Python path (optional)');
  const overview = element('div',null,'setup-overview');
  const machineStatus = element('p',null,'setup-intro');
  const recommendation = element('p',null,'tts-recommendation');
  const feedback = element('p',null,'key-feedback');
  let testAudioContext, testAudioSource;
  const playTestAudio = async result => {
    if (!result?.data) throw Error(tr('音声データがありません。','No audio data was returned.'));
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw Error(tr('この環境では音声を再生できません。','Audio playback is unavailable in this environment.'));
    testAudioContext ||= new AudioContextClass();
    await testAudioContext.resume();
    const binary = Uint8Array.from(atob(result.data),character => character.charCodeAt(0));
    const buffer = await testAudioContext.decodeAudioData(binary.buffer.slice(0));
    try { testAudioSource?.stop(); } catch {}
    testAudioSource = testAudioContext.createBufferSource();
    testAudioSource.buffer = buffer;
    testAudioSource.connect(testAudioContext.destination);
    testAudioSource.start();
  };
  const playNativeTest = () => {
    if (!('speechSynthesis' in window)) throw Error(tr('この環境ではOS標準音声を再生できません。','OS speech is unavailable in this environment.'));
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(tr('これは音声ガイドのテストです。','This is a voice guidance test.'));
    utterance.lang = state?.language === 'ja' ? 'ja-JP' : 'en-US';
    speechSynthesis.speak(utterance);
  };
  const cards = new Map();
  let detected = {machine:null,providers:{}};
  let recommendedId = 'native';
  let installing = false;
  const installButtons = [];
  const currentEngine = element('p',null,'tts-recommendation');
  const syncSelection = () => {
    currentEngine.textContent = tr('使用予定: ','Selected: ')+(providers[selected.value]?.label || '')+tr('（「決定」で保存）',' (select OK to save)');
    manualPaths.hidden = providers[selected.value]?.kind !== 'local';
  };
  const statusText = {
    ready:tr('設定済み・動作確認できます','Configured · ready to test'),runtime:tr('モデルあり・実行環境が必要','Model found · runtime needed'),model:tr('実行環境あり・モデルが必要','Runtime found · model needed'),
    setup:tr('接続設定が必要','Connection setup needed'),'not-installed':tr('未導入','Not installed'),'not-running':tr('未起動（アプリを起動してください）','Not running (launch the app)'),'not-recommended':tr('動作可能・非推奨','Works · not recommended'),pending:tr('確認中','Checking')
  };
  const cardDetail = (id,item,state) => {
    const row = setupStatus(item.label,statusText[state] || state,state === 'ready' ? 'ready' : state === 'pending' ? 'pending' : 'missing',item.description);
    const card = element('div',null,'media-setup-card tts-provider-card');
    card.append(row);
    cards.set(id,card);
    overview.append(card);
    return card;
  };
  const pythonPanel = element('section',null,'tts-python-help');
  pythonPanel.hidden = true;
  const pythonRow = (...nodes) => { const row = element('div',null,'row'); row.append(...nodes); return row; };
  const pythonStatus = element('p',null,'setup-intro');
  const pythonPath = textInput('text');
  pythonPath.placeholder = tr('Python 3.10〜3.12の実行ファイル（任意）','Python 3.10–3.12 executable (optional)');
  const pythonPick = button(tr('Pythonを指定','Choose Python'),async () => {
    const chosen = await api.ttsPick('executable');
    if (chosen) { pythonPath.value = chosen; pythonStatus.textContent = tr('指定したPythonを使って再度「導入」を押してください。','Press Install again to use the selected Python.'); }
  });
  const pythonOfficial = button(tr('公式ダウンロード','Official download'),() => api.ttsPythonSetup('open').catch(error => reportError(pythonStatus,error)));
  const pythonTerminal = button(tr('ターミナル手順をコピー','Copy terminal steps'),async () => {
    const setup = await api.ttsPythonSetup();
    await api.copyNotes(setup.command);
    pythonStatus.textContent = tr('ターミナル手順をコピーしました。導入後に「導入済みを検出」を押してください。','Terminal steps copied. After installation, select Detect installed engines.');
  });
  const pythonDetect = button(tr('導入済みを検出','Detect installed Python'),async () => {
    pythonStatus.textContent = tr('Python 3.10〜3.12を確認中…','Checking for Python 3.10–3.12…');
    const found = await api.ttsPythonDetect().catch(() => null);
    if (found?.path) {
      pythonPath.value = found.path;
      pythonStatus.textContent = tr('Python {version}を検出しました。「導入」をもう一度押してください。','Python {version} found. Press Install again.',{version:found.version});
    } else {
      pythonStatus.textContent = tr('Python 3.10〜3.12はまだ検出できません。導入後にもう一度お試しください。','Python 3.10–3.12 was not found yet. Try again after installation.');
    }
  });
  pythonPanel.append(
    element('strong',tr('Python 3.10〜3.12が必要です','Python 3.10–3.12 is required')),
    pythonStatus,
    labelled(tr('指定する場合','If you already have Python'),pythonRow(pythonPath,pythonPick)),
    pythonRow(pythonOfficial,pythonTerminal,pythonDetect)
  );
  const installLocal = async (id,btn) => {
    if (installing) return;
    const foundPython = await api.ttsPythonDetect().catch(() => null);
    const selectedPython = foundPython?.path || pythonPath.value.trim();
    if (!selectedPython) {
      pythonPanel.hidden = false;
      pythonStatus.textContent = tr('対応するPythonを検出できませんでした。公式ダウンロード、ターミナル、または実行ファイル指定を選んでください。','No compatible Python was found. Choose the official download, terminal steps, or select an executable.');
      pythonPanel.scrollIntoView({block:'nearest'});
      return;
    }
    if (!confirm(tr('専用フォルダにエンジンとモデルをダウンロードします。検出したPython '+(foundPython?.version || '3.10〜3.12')+'を使用します。Qwenは数GB以上の容量を使用します。続けますか？','Download the engine and model into an isolated folder using Python '+(foundPython?.version || '3.10–3.12')+'? Qwen uses several GB of disk space.'))) return;
    installing = true;
    installButtons.forEach(button => { button.disabled = true; });
    progressPanel.hidden = false;
    feedback.textContent = providers[id].label+tr(' の導入を開始します…',' · starting installation…');
    progressPanel.scrollIntoView({block:'nearest'});
    if (btn) btn.disabled = true;
    const unsubscribe = api.onTtsInstallProgress(value => {
      feedback.textContent = value.stage || tr('導入中…','Installing…');
      installLog.textContent = value.detail || '';
    });
    cancelInstall.hidden = false;
    try {
      const result = await api.ttsInstall(id,selectedPython);
      if (result) {
        selected.value = result.provider;
        executable.value = result.executable || '';
        modelPath.value = result.modelPath || '';
        syncSelection();
        feedback.textContent = tr('導入完了。「決定」で保存して使用できます。','Installed. Select OK to save and use it.');
        await refresh();
      } else {
        feedback.textContent = tr('導入をキャンセルしました。','Installation was cancelled.');
      }
    } catch (error) { reportError(feedback,error); }
    finally { unsubscribe(); installing = false; installButtons.forEach(button => { button.disabled = false; }); if (btn) btn.disabled = false; cancelInstall.hidden = true; }
  };
  const render = () => {
    overview.replaceChildren();
    installButtons.length = 0;
    installButtons.push(recommendedInstall);
    for (const [id,item] of Object.entries(providers)) {
      const state = detected.providers?.[id]?.state || 'pending';
      const card = cardDetail(id,item,state);
      const found = detected.providers?.[id] || {};
      const meta = [];
      if (item.languages?.length) meta.push(tr('言語','Languages')+': '+item.languages.join(', '));
      if (item.minMemoryGB) meta.push(tr('推奨メモリ','Recommended memory')+': '+item.minMemoryGB+' GB+');
      if (found.model) meta.push(tr('モデル検出済み','Model found'));
      if (found.executable) meta.push(tr('実行環境検出済み','Runtime found'));
      if (found.endpoint) meta.push(found.endpoint);
      card.append(element('small',meta.join(' · '),'tts-provider-meta'));
      const actions = element('div',null,'row tts-provider-actions');
      if (item.kind === 'local') {
        card.append(element('small',tr('アプリがエンジンと音声モデルをまとめて取得し、保存先を自動設定します。','The app installs the engine and voice model together and fills in their paths.')));
        const installButton = button(tr('この音声をダウンロードして導入','Download and install this voice'),event => installLocal(id,event.currentTarget));
        installButton.disabled = installing;
        installButtons.push(installButton);
        actions.append(installButton);
      } else if (item.kind === 'local-api') {
        card.append(element('small',tr('公式アプリを起動した状態で「導入済みを検出」または「動作確認」を押してください。','Launch the official app, then press Detect installed engines or Test.')));
      }
      actions.append(button(tr('この音声を使用候補に選択（保存は決定）','Select this voice (save with OK)'),() => {
        selected.value = id; executable.value = found.executable || ''; modelPath.value = found.model || '';
        syncSelection();
      }));
      if (item.setup || item.docs) actions.append(button(tr('公式の導入手順','Official setup guide'),() => api.ttsSetup(id).catch(error => reportError(feedback,error))));
      const otherMethods = optionGroup(tr('手動導入・公式ドキュメント','Manual setup and official documentation'));
      otherMethods.classList.add('setup-details');
      if (item.installCommand) otherMethods.append(button(tr('導入コマンドをコピー','Copy install command'),() => {
        api.copyNotes(item.installCommand);
        feedback.textContent = tr('導入コマンドをコピーしました。端末で実行後、もう一度検出してください。','Install command copied. Run it in a terminal, then detect again.');
      }));
      const testStatus = element('span',null,'tts-test-status');
      if (id !== 'native' || item.kind === 'native') {
        const testButton = button(tr('動作確認','Test'),async () => {
          const AudioContextClass = window.AudioContext || window.webkitAudioContext;
          if (AudioContextClass) {
            testAudioContext ||= new AudioContextClass();
            testAudioContext.resume().catch(() => {});
          }
          testButton.disabled = true;
          testStatus.textContent = tr('音声を生成して確認中…','Generating a test voice…');
        feedback.textContent = tr('音声エンジンを確認中…','Testing the speech engine…');
        progressPanel.hidden = false;
        try {
          const result = await api.ttsTest(id,found.executable || (selected.value === id ? executable.value.trim() : ''),found.model || (selected.value === id ? modelPath.value.trim() : ''),voiceGender.value);
          if (result.ok) {
            if (result.data) await playTestAudio(result);
            else if (id === 'native') playNativeTest();
          }
          feedback.textContent = result.message;
            testStatus.textContent = result.ok ? tr('確認成功','Test succeeded') : tr('確認失敗','Test failed')+' · '+result.message;
          } catch (error) { reportError(feedback,error); testStatus.textContent = tr('確認失敗','Test failed')+' · '+error.message; }
          finally { testButton.disabled = false; }
        });
        actions.append(testButton,testStatus);
      }
      card.append(actions);
      if (item.installCommand) card.append(otherMethods);
      if (item.kind === 'cloud') {
        const key = textInput('password');
        key.placeholder = id === 'google' ? 'Google Cloud API key' : 'OpenAI API key';
        key.autocomplete = 'new-password';
        const saveKey = button(tr('APIキーを保存','Save API key'),async () => {
          const result = await api.ttsKey(id,key.value.trim());
          feedback.textContent = result.ok ? tr('TTSのAPIキーを保存しました。','TTS API key saved.') : tr('APIキーを保存できませんでした。','Could not save the API key.');
          key.value = '';
          if (result.ok) refresh().catch(error => reportError(feedback,error));
        });
        card.append(labelled(tr('APIキー','API key'),controlRow(key,saveKey)));
      }
    }
    const chosen = detected.providers?.[recommendedId] ? recommendedId : 'native';
    recommendation.textContent = tr('このPCへのおすすめ: {name}','Recommended for this PC: {name}',{name:providers[chosen]?.label || providers.native.label});
    if (recommendedInstall) {
      const ready = detected.providers?.[chosen]?.state === 'ready';
      recommendedInstall.hidden = chosen === 'native' || ready;
      recommendedInstall.disabled = installing || !detected.machine;
      recommendedInstall.textContent = tr('おすすめを導入: ','Install recommended voice: ')+(providers[chosen]?.label || '');
    }
  };
  const refresh = async () => {
    machineStatus.textContent = tr('PCの性能と導入状況を確認中…','Checking this PC and installed engines…');
    detected = await api.ttsDetect({provider:selected.value,modelPath:modelPath.value.trim(),executable:executable.value.trim()});
    recommendedId = detected.recommended || 'native';
    const m = detected.machine || {};
    machineStatus.textContent = tr('診断: {memory} GB RAM · {cpu}コア · {arch}','Diagnostics: {memory} GB RAM · {cpu} cores · {arch}',{memory:m.memoryGB || '?',cpu:m.cpuCount || '?',arch:m.architecture || '?'}) + '。' + (m.summary || '');
    render();
  };
  const pickModel = button(tr('モデルを選択','Choose model'),async () => {
    const value = await api.ttsPick(selected.value.startsWith('qwen') ? 'folder' : 'model');
    if (value) { modelPath.value = value; feedback.textContent = tr('モデルを指定しました。設定を保存してください。','Model selected. Save settings to apply it.'); }
  });
  const pickExecutable = button(tr('実行環境を選択','Choose runtime'),async () => {
    const value = await api.ttsPick('executable');
    if (value) { executable.value = value; feedback.textContent = tr('実行環境を指定しました。設定を保存してください。','Runtime selected. Save settings to apply it.'); }
  });
  const detectButton = button(tr('導入済みを検出','Detect installed engines'),() => refresh().catch(error => reportError(feedback,error)));
  const installLog = element('pre',null,'setup-command');
  const logDetails = optionGroup(tr('詳しい処理ログ','Detailed installation log'),installLog);
  logDetails.classList.add('setup-details');
  const progressPanel = element('section',null,'tts-quickstart');
  progressPanel.setAttribute('aria-live','polite');
  const cancelInstall = button(tr('導入を中止','Cancel installation'),() => api.ttsInstallCancel());
  cancelInstall.hidden = true;
  progressPanel.append(element('strong',tr('導入・確認の状況','Installation and test status')),feedback,cancelInstall,logDetails);
  const recommendedInstall = button(tr('おすすめを導入','Install recommendation'),() => installLocal(recommendedId,recommendedInstall));
  recommendedInstall.hidden = true;
  const quickStart = element('div',null,'tts-quickstart');
  quickStart.append(
    element('strong',tr('① まず使用する音声エンジンを決める','① Choose a voice engine first')),
    element('p',tr('すぐ試すならOS標準音声、オフラインならPiperまたはQwen、クラウドならGoogle Cloud TTSまたはOpenAI TTSを選びます。','Choose OS speech for an instant test, Piper or Qwen for offline use, or Google Cloud TTS/OpenAI TTS for cloud voices.')),
    element('p',tr('ローカル音声の自動導入にはPython 3.10〜3.12が必要です。導入前に検出し、見つからない場合は公式ダウンロード・ターミナル・実行ファイル指定を選べます。','Local voice installation requires Python 3.10–3.12. The app checks before installation and offers an official download, terminal steps, or executable selection if none is found.')),
    pythonPanel,
    button(tr('OS標準音声を使用候補に選択','Select OS speech as the candidate'),() => { selected.value = 'native'; executable.value = ''; modelPath.value = ''; syncSelection(); }),
    machineStatus,recommendation,recommendedInstall
  );
  const providerGuide = element('p',tr('下の一覧で、必要なら「ダウンロードして導入」→「導入済みを検出」→「動作確認」の順に進めます。「使用候補に選択」は選択だけで、最後に「決定」を押すまで保存されません。','In the list below, use “Download and install”, then “Detect installed engines”, then “Test” when needed. “Select as candidate” only changes the selection; it is not saved until you press OK.'),'setup-intro');
  const controlRow = (...nodes) => { const row = element('div',null,'row'); row.append(...nodes); return row; };
  const manualPaths = optionGroup(tr('導入済みのエンジン・モデルを指定する','Use an existing engine and model'),
    element('p',tr('自動導入では入力不要です。Piperは.onnxファイル、Qwenはモデルフォルダを指定します。実行環境にはPiper本体または導入に使ったPythonを指定します。','Automatic setup fills these fields. For Piper choose an .onnx file; for Qwen choose the model folder. Select the Piper executable or its Python environment.'),'setup-intro'),
    labelled(tr('モデル','Model'),controlRow(modelPath,pickModel)),
    labelled(tr('エンジン／Python','Engine / Python'),controlRow(executable,pickExecutable)),detectButton);
  manualPaths.classList.add('setup-details');
  const cacheStatus = element('p',tr('音声ファイル：待機中','Voice files: idle'),'tts-generation-status');
  cacheStatus.setAttribute('role','status');
  cacheStatus.setAttribute('aria-live','polite');
  const showCacheProgress = progress => {
    if (progress.state === 'started' || progress.state === 'progress') {
      cacheStatus.textContent = tr('音声ファイルを準備中… {done}/{total}','Preparing voice files… {done}/{total}',{done:progress.completed || 0,total:progress.total || 0});
    } else if (progress.state === 'complete') {
      cacheStatus.textContent = tr('音声ファイルの準備が完了しました。','Voice files are ready.');
      refreshCache();
    } else if (progress.state === 'error') {
      cacheStatus.textContent = tr('音声ファイルの生成に失敗しました。','Voice file generation failed.')+' '+(progress.error || '');
    }
  };
  const cacheProgressUnsubscribe = api.onTtsCacheProgress?.(showCacheProgress);
  api.ttsCacheProgress?.().then(showCacheProgress).catch(() => {});
  const cacheList = element('div',null,'tts-cache-list');
  const formatBytes = bytes => bytes > 1024 * 1024 ? (bytes / 1024 / 1024).toFixed(1)+' MB' : Math.max(1,Math.round(bytes / 1024))+' KB';
  const renderCache = entries => {
    cacheList.replaceChildren();
    if (!entries?.length) {
      cacheList.append(element('p',tr('保存済みの音声ファイルはありません。','No cached voice files.')));
      return;
    }
    for (const entry of entries) {
      const row = element('div',null,'tts-cache-entry');
      const info = element('div',null,'tts-cache-info');
      info.append(element('strong',(entry.text || '').slice(0,120)),element('small',`${providers[entry.provider]?.label || entry.provider} · ${entry.language} · ${formatBytes(entry.size)}`));
      const actions = element('div',null,'row');
      const play = button(tr('再生','Play'),async () => {
        play.disabled = true;
        try {
          const result = await api.ttsCacheRead(entry.id);
          if (!result) throw Error(tr('音声ファイルが見つかりません。','The voice file was not found.'));
          await playTestAudio(result);
          cacheStatus.textContent = tr('音声を再生しています。','Playing the cached voice.');
        } catch (error) { cacheStatus.textContent = error.message; }
        finally { play.disabled = false; }
      });
      const regenerate = button(tr('再生成','Regenerate'),async () => {
        regenerate.disabled = true;
        cacheStatus.textContent = tr('音声を再生成中…','Regenerating voice…');
        try {
          const result = await api.ttsCacheRegenerate(entry.id);
          if (!result?.ok) throw Error(tr('現在の音声エンジンでは再生成できません。','The current voice engine cannot regenerate this file.'));
          cacheStatus.textContent = tr('再生成しました。','Voice regenerated.');
          await refreshCache();
        }
        catch (error) { cacheStatus.textContent = error.message; }
        finally { regenerate.disabled = false; }
      });
      const remove = button(tr('削除','Delete'),async () => {
        if (!confirm(tr('この音声ファイルを削除しますか？','Delete this voice file?'))) return;
        await api.ttsCacheDelete(entry.id); await refreshCache();
      });
      actions.append(play,regenerate,remove);
      row.append(info,actions);
      cacheList.append(row);
    }
  };
  const refreshCache = async () => {
    try { renderCache(await api.ttsCacheList()); }
    catch (error) { cacheStatus.textContent = error.message; }
  };
  const cacheRefresh = button(tr('一覧を更新','Refresh list'),() => refreshCache());
  const cacheGenerate = button(tr('筋トレ音声を今すぐ生成','Generate workout voices now'),async () => {
    if (selected.value === 'native') {
      cacheStatus.textContent = tr('OS標準音声はその場で読み上げます。ファイル生成にはPiperまたはQwenなどを選択してください。','OS speech reads aloud directly. Choose Piper, Qwen, or another file-generating engine.');
      return;
    }
    cacheGenerate.disabled = true;
    cacheStatus.textContent = tr('音声ファイルを準備中…','Preparing voice files…');
    try {
      await api.ttsCachePrepare(workoutVoiceTexts(),state.language === 'ja' ? 'ja' : 'en',{
        provider:selected.value,executable:executable.value.trim(),modelPath:modelPath.value.trim(),style:style.value,voiceGender:voiceGender.value
      });
      await refreshCache();
    } catch (error) { cacheStatus.textContent = error.message; }
    finally { cacheGenerate.disabled = false; }
  });
  const cacheClear = button(tr('すべて削除','Delete all'),async () => {
    if (!confirm(tr('保存済みの音声ファイルをすべて削除しますか？','Delete all cached voice files?'))) return;
    await api.ttsCacheClear();
    await refreshCache();
  });
  const cacheSection = optionGroup(tr('筋トレ音声ファイルの管理','Workout voice file management'),
    element('p',tr('筋トレの音声ガイドはバックグラウンドで準備され、次回から保存済みファイルを再利用します。ここで再生テスト・再生成・削除ができます。','Workout guidance is prepared in the background and reused next time. Test, regenerate, or delete files here.'),'setup-intro'),
    cacheStatus,controlRow(cacheGenerate,cacheRefresh,cacheClear),cacheList);
  cacheSection.classList.add('setup-details');
  cacheSection.open = true;
  const cachePoll = setInterval(() => api.ttsCacheProgress?.().then(showCacheProgress).catch(() => {}),1000);
  refreshCache();
  selected.onchange = () => { const found = detected.providers?.[selected.value] || {}; executable.value = found.executable || ''; modelPath.value = found.model || ''; syncSelection(); };
  syncSelection();
  const ttsGuide = createRequirementGuide(tr('機能と必要な準備の目安','What each voice option needs'),[
    [tr('筋トレ・瞑想の音声ガイドをすぐ使う','Quickly start Workout & Meditation voice guidance'),tr('「OS標準音声」を選べば追加導入・APIキー不要ですぐ使えます。','Choose OS native voice to use immediately with no extra installs or API keys.')],
    [tr('ローカル高品質音声（VOICEVOX / AivisSpeech / COEIROINK / Kokoro / Piper / Qwen3-TTS）','Local neural / character voices'),tr('各アプリの起動（VOICEVOX等）または下の一覧からの導入・検出が必要です。','Requires the local app running (VOICEVOX, etc.) or installing/detecting the engine below.')],
    [tr('クラウド音声（Google Cloud TTS / OpenAI TTS）','Cloud voices (Google Cloud / OpenAI TTS)'),tr('各サービスのAPIキーまたは認証設定が必要です。','Requires an API key or credentials for that service.')],
    [tr('通常の動画・音楽再生のみ使う場合','Video & music playback only'),tr('設定は不要です。','No setup needed.')]
  ]);
  const box = optionGroup(tr('音声ガイド・TTS','Voice guidance · TTS'),
    element('h2',tr('音声ガイドのエンジン','Voice guidance engine'),'setup-title'),
    element('p',tr('筋トレや瞑想の案内に使う音声エンジンを選べます。モデルの導入状況と、このPCへのおすすめを一目で確認できます。','Choose the voice engine for workout and meditation guidance. See installation status and the recommendation for this PC at a glance.'),'setup-intro'),
    ttsGuide,
    quickStart,progressPanel,
    element('h3',tr('② 導入・検出・動作確認を行う','② Install, detect, and test')),
    providerGuide,overview,
    element('h3',tr('③ 声・スタイルを選び、「決定」で保存する','③ Choose voice options and press OK to save')),
    currentEngine,labelled(tr('使用するエンジン','Voice engine'),selected),
    labelled(tr('音声スタイル','Voice style'),style),
    labelled(tr('声の性別（Qwen3-TTS）','Voice gender (Qwen3-TTS)'),voiceGender),
    element('p',tr('Qwen3-TTSでは女性Serena・男性Ryan、Google Cloud TTSでは性別指定、OpenAI TTSでは対応する音声を使用します。OS標準音声とPiperは音声エンジン側の設定に従います。','Qwen3-TTS uses Serena for female and Ryan for male; Google Cloud TTS uses its gender setting; OpenAI TTS selects a matching voice. OS voices and Piper follow their own engine settings.'),'setup-intro'),
    manualPaths,cacheSection
  );
  refresh().catch(error => reportError(feedback,error));
  return {box,close() { clearInterval(cachePoll); cacheProgressUnsubscribe?.(); },value() { return {provider:selected.value,style:style.value,voiceGender:voiceGender.value,modelPath:modelPath.value.trim().slice(0,4096),executable:executable.value.trim().slice(0,4096),autoDownload:false}; }};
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
  const configuredToolKeys = () => ['ffmpeg','ffprobe','whisper','whisperModel'].filter(key => paths[key].value.trim());
  const toolOverview = element('div',null,'setup-overview');
  const toolCards = new Map();
  let toolStates = {}, toolCheckRevision = 0, toolCheckTimer;
  const renderToolOverview = () => {
    for (const [key,label] of [['ffmpeg','FFmpeg'],['ffprobe','ffprobe'],['whisper','whisper-cli'],['whisperModel',tr('Whisperモデル','Whisper model')]]) {
      const state = toolStates[key] || 'pending';
      const descriptions = {ready:tr('起動確認済み','Launch verified'),path:tr('起動確認済み · 自動検出','Launch verified · auto detected'),file:tr('ファイル確認済み','File found'),pending:tr('確認中','Checking'),missing:tr('未設定','Not configured'),error:tr('ファイルを確認してください','Check file')};
      const details = {ffmpeg:tr('音声の変換','Audio conversion'),ffprobe:tr('メディア情報の取得','Media information'),whisper:tr('音声認識','Speech recognition'),whisperModel:tr('音声認識に使うデータ','Speech recognition data')};
      if (!toolCards.has(key)) {
        const card = element('div',null,'media-setup-card');
        card.append(setupStatus(label,descriptions[state],state,details[key]));
        toolCards.set(key,card);
        toolOverview.append(card);
      } else {
        const badge = toolCards.get(key).querySelector('.setup-state');
        badge.textContent = descriptions[state];
        badge.className = 'setup-state '+state;
      }
    }
  };
  const checkTools = () => {
    const revision = ++toolCheckRevision;
    clearTimeout(toolCheckTimer);
    toolStates = {};
    renderToolOverview();
    toolCheckTimer = setTimeout(async () => {
      try {
        const found = await api.mediaToolDetect();
        if (revision !== toolCheckRevision) return;
        for (const [key,value] of Object.entries(found || {})) if (paths[key] && !paths[key].value.trim()) paths[key].value = value;
        const values = Object.fromEntries(['ffmpeg','ffprobe','whisper','whisperModel'].map(key => [key,paths[key].value.trim()]));
        const result = await api.mediaToolStatus(values);
        if (revision === toolCheckRevision) { toolStates = result; renderToolOverview(); }
      } catch (error) { if (revision === toolCheckRevision) reportError(toolStatus,error); }
    },250);
  };
  for (const key of ['ffmpeg','ffprobe','whisper','whisperModel']) paths[key].addEventListener('input',checkTools);
  checkTools();
  if (configuredToolKeys().length) {
    toolStatus.textContent = tr('実行ファイルまたはモデルが設定されています。PATH外にある場合も、この設定を使用します。','Executables or a model are configured. These paths are used even when they are outside PATH.');
  }
  const toolHelp = element('div',null,'media-tool-help');
  const toolPlatform = /Windows/i.test(navigator.userAgent) ? 'win32' : /Macintosh|Mac OS X/i.test(navigator.userAgent) ? 'darwin' : 'linux';
  const isWindows = toolPlatform === 'win32', isMac = toolPlatform === 'darwin';
  const toolMethod = element('select');
  toolMethod.replaceChildren(option(tr('画面からダウンロードして選ぶ','Download and choose files'),'manual'),
    option(tr('コマンドで導入する','Install with commands'),'command'),
    option(tr('導入済みのファイルを使う','Use files already installed'),'existing'));
  const toolSteps = document.createElement('ol');
  const commandBox = element('pre',null,'setup-command');
  const copyCommands = button(tr('コマンドをコピー','Copy commands'),() => api.copyNotes(commandBox.textContent));
  const renderToolMethod = () => {
    const selected = toolMethod.value;
    const steps = selected === 'command' ? [
      isWindows ? tr('Windows x64向けです。「コマンドをコピー」を押し、新しいPowerShellにまとめて貼り付けて実行します。完了後はOnigiri Playerを再起動してください。','For Windows x64, select Copy commands and paste the entire command into a new PowerShell window. Restart Onigiri Player when it finishes.') :
        isMac ? tr('ターミナルで下のコマンドを実行します。Homebrewが必要です。','Run these commands in Terminal. Homebrew is required.') :
          tr('Ubuntu系Linuxのターミナルで下のコマンドを実行します。','Run these commands in a terminal on Ubuntu-based Linux.'),
      tr('導入後「インストール済みを検出」を押します。見つからない場合はファイルを選択します。','After installation select Detect installed tools. If a tool is not found, choose its file.'),
      isWindows ? tr('ダウンロードした ggml-base.bin をモデル欄の「ファイルを選択」で指定します。','Choose the downloaded ggml-base.bin in the model field.') :
        tr('検出結果を確認し、画面下の「決定」で保存します。見つからない場合は ~/Onigiri-Tools 内のファイルを選択します。','Review the detected paths and save with OK. If needed, choose the files in ~/Onigiri-Tools.')
    ] : selected === 'existing' ? [
      tr('各欄で実行ファイルまたはモデルを選びます。PATHへの登録は不要です。','Choose each executable or model. Adding them to PATH is optional.'),
      tr('FFmpegとffprobeは別々のファイルです。Whisperモデルはggml-*.binを指定します。','FFmpeg and ffprobe are separate files. Select a ggml-*.bin Whisper model.')
    ] : [
      isWindows ? tr('FFmpegを展開し、binフォルダの ffmpeg.exe と ffprobe.exe を選びます。','Extract FFmpeg; choose ffmpeg.exe and ffprobe.exe in its bin folder.') :
        tr('FFmpegを導入し、ffmpeg と ffprobe の実行ファイルを選びます。','Install FFmpeg, then choose its ffmpeg and ffprobe executables.'),
      isWindows ? tr('whisper.cppのビルド b5907 にある whisper-bin-x64.zip（Windows x64）を展開し、whisper-cli.exe を選びます。','Extract whisper-bin-x64.zip (Windows x64) from whisper.cpp build b5907 and choose whisper-cli.exe.') :
        tr('whisper.cppを導入し、whisper-cli の実行ファイルを選びます。','Install whisper.cpp and choose the whisper-cli executable.'),
      tr('whisper.cpp用の ggml-base.bin をダウンロードし、モデル欄で選びます。OpenAIのPyTorch形式は使えません。','Download ggml-base.bin for whisper.cpp and choose it as the model. OpenAI PyTorch files are not compatible.')
    ];
    toolSteps.replaceChildren(...steps.map(step => element('li',step)));
    commandBox.hidden = selected !== 'command';
    copyCommands.hidden = selected !== 'command';
  };
  commandBox.textContent = isWindows ? '& { ' + [
    '$ErrorActionPreference = "Stop"',
    '$downloads = Join-Path $env:USERPROFILE "Downloads"',
    '$zip = Join-Path $downloads "whisper-b5907-x64.zip"',
    'Invoke-WebRequest -UseBasicParsing "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip" -OutFile $zip',
    'if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne "ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b") { throw "Whisper ZIP SHA-256 verification failed." }',
    'Expand-Archive -LiteralPath $zip -DestinationPath (Join-Path $downloads "whisper-b5907-x64") -Force',
    '$model = Join-Path $downloads "ggml-base.bin"',
    'if (-not (Test-Path -LiteralPath $model -PathType Leaf)) { Invoke-WebRequest -UseBasicParsing "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin" -OutFile $model }',
    'if (-not ((Get-Command ffmpeg.exe -ErrorAction SilentlyContinue) -and (Get-Command ffprobe.exe -ErrorAction SilentlyContinue))) { winget install --id Gyan.FFmpeg --exact; if ($LASTEXITCODE -ne 0) { throw "WinGet failed to install FFmpeg (exit code $LASTEXITCODE). See the output above." } }'
  ].join('; ') + ' }' :
    (isMac ? 'brew install ffmpeg cmake git\n' : 'sudo apt update && sudo apt install ffmpeg cmake git build-essential\n') +
    'mkdir -p "$HOME/Onigiri-Tools"\n' +
    'test -d "$HOME/Onigiri-Tools/whisper.cpp" || git clone https://github.com/ggml-org/whisper.cpp.git "$HOME/Onigiri-Tools/whisper.cpp"\n' +
    'cmake -S "$HOME/Onigiri-Tools/whisper.cpp" -B "$HOME/Onigiri-Tools/whisper.cpp/build" && cmake --build "$HOME/Onigiri-Tools/whisper.cpp/build" --config Release -j 2\n' +
    'curl -fL -o "$HOME/Onigiri-Tools/ggml-base.bin" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin';
  toolMethod.onchange = renderToolMethod;
  renderToolMethod();
  toolHelp.append(
    element('p',tr('文字起こしの導入方法を選ぶ','Choose how to set up transcription')),
    toolMethod,toolSteps,commandBox,copyCommands,
    element('p',tr('入力欄へ直接入力する代わりに、各欄の「ファイルを選択」を使えます。','Use Choose file beside each field instead of typing a path.'))
  );
  const toolActions = element('div',null,'row');
  const detectTools = button(tr('インストール済みを検出','Detect installed tools'),async () => {
    const found = await api.mediaToolDetect();
    for (const [key,value] of Object.entries(found || {})) if (paths[key] && !paths[key].value.trim()) paths[key].value = value;
    checkTools();
    const labels = Object.keys(found || {}).filter(key => paths[key]?.value === found[key]).map(key => ({ffmpeg:'FFmpeg',ffprobe:'ffprobe',whisper:'whisper-cli',whisperModel:tr('Whisperモデル','Whisper model')})[key]).filter(Boolean);
    toolStatus.textContent = labels.length ?
      tr('検出しました: {items}。画面下の「決定」で保存してください。','Detected: {items}. Select OK below to save.',{items:labels.join(', ')}) :
      configuredToolKeys().length ?
        tr('追加できるツールは見つかりませんでした。入力済みのパスは変更していません。','No additional tools were found. Entered paths were left unchanged.') :
        tr('PATHから実行ファイルを検出できませんでした。公式サイトから導入し、実行ファイルを指定してください。','No executables were found on PATH. Install them from the official sites and choose their files.',{});
  });
  const openToolGuide = page => api.mediaToolSetup(page).catch(error => reportError(toolStatus,error));
  const chooseFile = (key,kind) => button(tr('ファイルを選択','Choose file'),async () => {
    const selected = await api.mediaToolPick(kind);
    if (selected) {
      paths[key].value = selected;
      toolStatus.textContent = tr('ファイルを選択しました。画面下の「決定」で保存してください。','File selected. Select OK below to save.');
      checkTools();
    }
  });
  const toolField = (label,key,kind) => {
    const controls = element('div',null,'row');
    controls.append(paths[key],chooseFile(key,kind));
    return labelled(label,controls);
  };
  for (const key of ['ffmpeg','ffprobe','whisper','whisperModel']) toolCards.get(key).append(toolField(
    key === 'whisperModel' ? tr('モデルファイル（.bin）','Model file (.bin)') : tr('実行ファイルの場所','Executable location'),key,key === 'whisperModel' ? 'model' : 'executable'));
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
  const searchAccount = element('div',null,'setup-overview');
  const exportAccount = element('div',null,'setup-overview');
  searchAccount.setAttribute('role','status');
  exportAccount.setAttribute('role','status');
  const keyFeedback = element('p',null,'key-feedback');
  keyFeedback.setAttribute('role','status');
  const searchButtons = element('div',null,'row'), accountButtons = element('div',null,'row');
  const refresh = async () => {
    const flags = await api.integrationStatus();
    if (flags.storageUnavailable) { searchAccount.textContent = aiError('storage'); exportAccount.textContent = aiError('storage'); return; }
    searchAccount.replaceChildren(setupStatus(tr('YouTube APIキー','YouTube API key'),flags.key ? tr('保存済み','Saved') : tr('未設定','Not set'),flags.key ? 'ready' : 'missing',tr('検索用。保存状態のみ確認しています。','For search. Only storage is checked.')));
    exportAccount.replaceChildren(
      setupStatus(tr('1. OAuthクライアント','1. OAuth client'),flags.client ? tr('読み込み済み','Imported') : tr('未設定','Not set'),flags.client ? 'ready' : 'pending',tr('Googleログインに使うアプリの設定ファイルです。','The app configuration file used for Google sign-in.')),
      setupStatus(tr('2. Googleアカウント','2. Google account'),flags.connected ? tr('連携済み','Connected') : tr('未連携','Not connected'),flags.connected ? 'ready' : 'pending',tr('プレイリストの保存先として許可したアカウントです。','The account authorized to receive the playlist.')));
  };
  const accountAction = (container,label,callback) => {
    const control = button(label,async () => {
      for (const item of [...accountButtons.querySelectorAll('button'),...searchButtons.querySelectorAll('button')]) item.disabled = true;
      try { await callback(); await refresh(); } catch (error) { reportError(keyFeedback,error); }
      finally { for (const item of [...accountButtons.querySelectorAll('button'),...searchButtons.querySelectorAll('button')]) item.disabled = false; }
    });
    container.append(control);
  };
  const updateSearchKey = async value => {
    keyFeedback.textContent = tr('OSの資格情報ストアに保存中です。確認画面が開いた場合は許可してください。','Saving to the OS credential store. Approve the prompt if one appears.');
    await new Promise(resolve => setTimeout(resolve,30));
    const result = await api.youtubeKey(value);
    if (!result.ok) throw Error(aiError(result.code));
    key.value = '';
    keyFeedback.textContent = value ? tr('APIキーを保存しました。','API key saved.') : tr('APIキーを削除しました。','API key removed.');
  };
  accountAction(searchButtons,tr('APIキーを保存','Save API key'),() => { if (key.value.trim()) return updateSearchKey(key.value); });
  accountAction(searchButtons,tr('APIキーを削除','Remove API key'),() => updateSearchKey(''));
  accountAction(accountButtons,tr('1. OAuthファイルを読み込む','1. Import OAuth file'),() => api.googleClient());
  accountAction(accountButtons,tr('2. Googleに接続','2. Connect Google'),async () => {
    keyFeedback.textContent = tr('ブラウザでGoogle認証を完了してください。','Finish Google authorization in your browser.');
    await api.googleConnect();
    keyFeedback.textContent = tr('Googleアカウントを連携しました。','Google account connected.');
  });
  accountAction(accountButtons,tr('連携を解除','Disconnect'),() => api.googleDisconnect());
  refresh().catch(error => reportError(keyFeedback,error));
  const toolsGuide = createRequirementGuide(tr('機能と必要なツールの目安','Which tools are needed for each feature'),[
    [tr('通常の動画・音楽再生、音響・調律、ライブラリ管理','Normal video/music playback, Sound & Tuning & Library'),tr('追加ツールは不要です（内蔵パーサーにより曲情報・ジャケットも取得できます）。','No extra tools needed (built-in parser reads tags and cover art).')],
    [tr('ローカル文字起こし（Whisper）','Local transcription (Whisper)'),tr('下の4つすべて（FFmpeg / ffprobe / whisper-cli / Whisperモデル）が必要です。','Requires all four items below (FFmpeg, ffprobe, whisper-cli, and a Whisper model).')],
    [tr('A–B区間の切り出し（MP3 / WAV / FLAC / MP4）','Export A–B clip'),tr('FFmpeg が必要です。','Requires FFmpeg.')],
    [tr('非対応形式の変換再生（デスクトップ / LAN共有 / DLNA）','Compatibility conversion (Desktop / LAN / DLNA)'),tr('FFmpeg（および音声・字幕トラック判別に ffprobe）が必要です。','Requires FFmpeg (and ffprobe for stream/track detection).')]
  ]);
  const utilities = optionGroup(tr('メディアツール','Media tools'),
    element('h2',tr('メディアツール・文字起こしの準備','Media tools & transcription setup'),'setup-title'),
    element('p',tr('外部ツールがどの機能に必要かを確認し、使いたい機能に合わせて導入・指定してください。','Check which external tools each feature requires, then install or locate only what you need.'),'setup-intro'),
    toolsGuide,
    toolOverview,toolStatus,toolActions,toolHelp,
    element('h3',tr('変換の設定','Conversion settings'),'setup-title'),
    labelled(tr('ホストでの変換を許可','Allow host conversion'),convert),
    labelled(tr('ロスレス変換（FLAC）を優先','Prefer lossless conversion (FLAC)'),losslessConvert));
  const ai = aiSettings(config,async selected => {
    state.integrations = {...state.integrations,ai:structuredClone(selected)};
    await save(true);
    showAIProvider();
  });
  const tts = ttsSettings(config.tts || {});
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
  const searchSection = element('section',null,'youtube-purpose-card');
  searchSection.append(element('h3',tr('① アプリ内で動画を検索する','1. Search videos in the app')),
    element('p',tr('必要なのはYouTube Data APIキーだけです。Googleアカウントの連携は不要です。','Only a YouTube Data API key is needed. Connecting a Google account is not required.')),
    searchAccount,labelled(tr('YouTube Data APIキー','YouTube Data API key'),key),searchButtons,labelled(tr('検索する地域','Search region'),paths.region),setupSteps,setupLinks);
  const exportSection = element('section',null,'youtube-purpose-card');
  exportSection.append(element('h3',tr('② 非公開プレイリストをYouTubeに作成する','2. Create a private playlist on YouTube')),
    element('p',tr('両方必要です。OAuthクライアントはアプリを識別する設定ファイル、Google連携は保存先のアカウントへの許可です。','Both are required. The OAuth client is the app configuration; Google connection authorizes the account that receives the playlist.')),
    exportAccount,element('p',tr('Google Cloudで「デスクトップアプリ」用のOAuthクライアントを作成し、JSONファイルを読み込んでからGoogleに接続します。','Create a Desktop app OAuth client in Google Cloud, import its JSON file, then connect Google.')),
    accountButtons,element('p',tr('アプリ内で動画を探してから作成する場合は、上のAPIキーも必要です。','If you search for videos in the app before creating a playlist, the API key above is also needed.')));
  const youtubeGuide = createRequirementGuide(tr('目的別の必要な設定','What you need by goal'),[
    [tr('YouTubeのURLを直接開く・クリップボードから再生する','Play a YouTube URL directly or from clipboard'),tr('設定は不要です。','No setup needed.')],
    [tr('アプリ内でYouTube動画を検索する','Search YouTube videos inside the app'),tr('①「YouTube Data APIキー」のみ必要です（Googleアカウント連携は不要）。','Only ① YouTube Data API key is needed (Google account link not required).')],
    [tr('自分のアカウントに非公開プレイリストを作成する','Create a private playlist in your YouTube account'),tr('②「OAuthクライアントJSON」と「Google連携」の両方が必要です（アプリ内検索も行う場合は①のAPIキーも必要）。','Both ② OAuth client JSON and Google connection are required (plus ① API key if searching in-app).')]
  ]);
  const google = optionGroup('YouTube',element('h2',tr('YouTubeの設定','YouTube setup'),'setup-title'),
    element('p',tr('使いたい機能だけ設定してください。YouTubeのURLを直接開いて再生するだけなら、以下の設定は不要です。','Set up only the features you use. No settings below are needed to play a YouTube URL directly.'),'setup-intro'),
    youtubeGuide,
    searchSection,exportSection,keyFeedback,element('p',tr('検索時は検索語をYouTubeに送信します。プレイリストの作成時は動画IDを送信します。','Search terms are sent to YouTube when searching. Video IDs are sent when creating a playlist.')));
  const update = createUpdatePanel({onClose:() => $('modal').close()});
  const resetResult = element('p');
  resetResult.setAttribute('role','status');
  const promptHistoryList = element('div',null,'ai-prompt-history');
  const renderPromptHistory = () => {
    const entries = Array.isArray(state.aiPromptHistory) ? state.aiPromptHistory : [];
    promptHistoryList.replaceChildren();
    if (!entries.length) {
      promptHistoryList.append(element('p',tr('AIへの指示履歴はありません。','No AI instruction history.'),'empty-list'));
      return;
    }
    entries.forEach((entry,index) => {
      const card = element('article',null,'ai-prompt-history-entry');
      const heading = element('div',null,'ai-prompt-history-heading');
      heading.append(element('time',dateLabel(entry.createdAt)),element('span',entry.source === 'youtube' ? 'YouTube' : tr('ローカル','Local'),'history-source'));
      const remove = button('×',async () => {
        state.aiPromptHistory.splice(index,1);
        renderPromptHistory();
        await save(true);
      },'small-button');
      controlHint(remove,tr('この履歴を削除','Delete this history entry'),'Delete this history entry');
      heading.append(remove);
      const prompt = element('p',entry.prompt,'ai-prompt-history-text');
      const result = element('small',tr('{status} · {count}件の結果','{status} · {count} results',{
        status:entry.status === 'failed' ? tr('失敗','Failed') : entry.status === 'completed' ? tr('完了','Completed') : entry.status === 'no-results' ? tr('結果なし','No results') : tr('実行中','Running'),count:entry.resultCount || 0
      }));
      card.append(heading,prompt,result);
      promptHistoryList.append(card);
    });
  };
  const confirmRemoval = (description,action) => async () => {
    if (!confirm(description)) return;
    try { await action(); }
    catch (error) { reportError(resetResult,error); }
  };
  const clearAIBtn = button(tr('AIの接続情報を削除','Remove AI connection data'),confirmRemoval(
    tr('Onigiriに保存された全AIプロバイダーのAPIキー、モデル・パス・プロジェクト設定を削除します。生成したメモや字幕は残ります。続けますか？','Remove all AI API keys and model, path and project settings stored by Onigiri? Generated notes and subtitles remain.'),async () => {
      cancelAIJob(playlistAIJob); cancelSceneSearch(); ai.close();
      await api.clearPersonalCredentials('ai');
      verifiedAIConnections.clear();
      state.integrations = {...state.integrations}; delete state.integrations.ai; delete state.integrations.ollama;
      await save(true); showAIProvider();
      $('modal').close(); status(tr('AIの接続情報を削除しました。','AI connection data removed.'));
    }));
  const clearYouTubeBtn = button(tr('YouTubeの接続情報を削除','Remove YouTube connection data'),confirmRemoval(
    tr('Onigiriに保存されたYouTube APIキー、OAuthクライアント、Google連携、書き出し管理情報を削除します。Google側のプレイリストや連携許可は削除しません。続けますか？','Remove the YouTube API key, OAuth client, Google connection and export records from Onigiri? Playlists and permissions on Google are not removed.'),async () => {
      await api.clearPersonalCredentials('youtube');
      state.integrations = {...state.integrations}; delete state.integrations.region;
      await save(true); refreshYoutubeGuide();
      $('modal').close(); status(tr('YouTubeの接続情報を削除しました。','YouTube connection data removed.'));
    }));
  const clearHistoryBtn = button(tr('再生履歴を削除','Clear playback history'),confirmRemoval(tr('再生履歴と再生位置を削除します。続けますか？','Delete playback history and saved positions?'),async () => {
    state.history = [];
    state.positions = {};
    await syncLibraryFiles();
    renderLists();
    await save(true);
    resetResult.textContent = tr('再生履歴を削除しました。','Playback history cleared.');
  }));
  const clearLibraryBtn = button(tr('ライブラリを消去','Clear library'),confirmRemoval(tr('ライブラリの登録と再生キューを消去します。元の動画・音声ファイルは削除しません。続けますか？','Clear library registrations and the playback queue? Original media files are not deleted.'),async () => {
    await clearLibrary();
    resetResult.textContent = tr('ライブラリを消去しました。','Library cleared.');
  }));
  const clearNotesBtn = button(tr('メモ・字幕を削除','Remove notes and subtitles'),confirmRemoval(
    tr('保存したメモ、しおり、文字起こし、編集・翻訳字幕を削除します。元の字幕ファイルは削除しません。続けますか？','Delete saved notes, bookmarks, transcripts and edited or translated subtitles? Original subtitle files are not deleted.'),async () => {
      state.notes = []; state.subtitles = {}; subtitleSets.clear();
      renderLists(); trackControls(); await save(true);
      resetResult.textContent = tr('メモとアプリ内の字幕を削除しました。','Notes and in-app subtitles removed.');
    }));
  const clearListsBtn = button(tr('プレイリスト・お気に入りを削除','Remove playlists and favorites'),confirmRemoval(
    tr('アプリ内プレイリスト、お気に入り、再生回数を削除します。YouTube上のプレイリストは残ります。続けますか？','Delete in-app playlists, favorites and play counts? YouTube playlists remain.'),async () => {
      state.lists = []; state.favorites = []; state.playCounts = {}; draft = []; draftLimit = 0; state.draft = undefined;
      renderDraft(); renderLists(); await save(true);
      resetResult.textContent = tr('プレイリストとお気に入りを削除しました。','Playlists and favorites removed.');
    }));
  const clearPromptHistoryBtn = button(tr('AI指示履歴を削除','Clear AI instruction history'),confirmRemoval(
    tr('保存されたAIへの指示履歴をすべて削除します。生成済みのプレイリストやメモは削除されません。続けますか？','Delete all saved AI instruction history? Generated playlists and notes will remain.'),async () => {
      state.aiPromptHistory = [];
      renderPromptHistory();
      await save(true);
      resetResult.textContent = tr('AI指示履歴を削除しました。','AI instruction history cleared.');
    }));
  const resetSoundBtn = button(tr('音質・EQ設定を初期化','Reset sound settings'),confirmRemoval(tr('音質・EQ設定を初期状態に戻します。続けますか？','Reset sound and EQ settings?'),async () => {
    state.sound = OnigiriSound.settings();
    soundPanel.replace(state.sound);
    updateAudio();
    await save(true);
    resetResult.textContent = tr('音質・EQ設定を初期化しました。','Sound settings reset.');
  }));
  const resetAppBtn = button(tr('再生・表示設定を初期化','Reset app settings'),confirmRemoval(tr('再生・表示・音質設定を初期状態に戻します。続けますか？','Reset playback, display and sound settings?'),async () => {
    state.purpose = defaults.purpose;
    state.complexity = defaults.complexity;
    state.drawerOpen = defaults.drawerOpen;
    state.theme = defaults.theme;
    state.language = defaults.language;
    state.modeVisibility = {...defaults.modeVisibility};
    for (const field of modeVisibilityFields) {
      const input = field.querySelector('input');
      if (input) { input.checked = true; modeVisibility[input.dataset.mode] = true; }
    }
    syncAutoModeButton();
    state.autoModeLibrary = {...defaults.autoModeLibrary};
    for (const [k,sel] of Object.entries(autoModeLibSelects)) sel.value = defaults.autoModeLibrary[k];
    state.lanModes = {...defaults.lanModes};
    for (const field of lanModeFields) {
      const input = field.querySelector('input');
      if (input) { input.checked = true; lanModes[input.dataset.lanMode] = true; }
    }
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
  }));
  const exportBackupBtn = button(tr('バックアップ書き出し','Export backup (JSON)'),() => {
    const payload = {
      app:'Onigiri Player',version:configVersion,exportedAt:new Date().toISOString(),
      data:{
        purpose:state.purpose,complexity:state.complexity,theme:state.theme,language:state.language,modeVisibility:state.modeVisibility,lanModes:state.lanModes,
        lists:state.lists,presets:state.presets,notes:state.notes,favorites:state.favorites,aiPromptHistory:state.aiPromptHistory,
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
      if (Array.isArray(data.aiPromptHistory)) {
        state.aiPromptHistory = data.aiPromptHistory.slice(0,100).filter(entry => entry && typeof entry.prompt === 'string').map(entry => ({
          id:cleanText(entry.id,120) || crypto.randomUUID(),prompt:cleanText(entry.prompt,4000),
          source:entry.source === 'youtube' ? 'youtube' : 'local',createdAt:typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
          status:['failed','completed','no-results'].includes(entry.status) ? entry.status : 'running',resultCount:Math.max(0,Math.min(1000,Math.floor(Number(entry.resultCount) || 0)))
        })).filter(entry => entry.prompt);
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
      if (data.modeVisibility && typeof data.modeVisibility === 'object' && !Array.isArray(data.modeVisibility)) {
        state.modeVisibility = Object.fromEntries(['video','music','relax','meditation','workout'].map(id => [id,data.modeVisibility[id] !== false]));
      }
      if (data.autoModeLibrary && typeof data.autoModeLibrary === 'object' && !Array.isArray(data.autoModeLibrary)) {
        state.autoModeLibrary = {...defaults.autoModeLibrary, ...data.autoModeLibrary};
      }
      if (data.lanModes && typeof data.lanModes === 'object' && !Array.isArray(data.lanModes)) {
        state.lanModes = Object.fromEntries(['video','music','relax','meditation','workout'].map(id => [id,data.lanModes[id] !== false]));
      }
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
  const clearAllBtn = button(tr('Onigiriのデータを一括削除','Remove all Onigiri data'),confirmRemoval(
    tr('Onigiri内のライブラリ登録、履歴、メモ、字幕、プレイリスト、すべての設定、AI・YouTubeの認証情報を削除します。再生は停止し、LAN共有も終了します。元ファイル、ダウンロード済みモデル、外部CLIやGoogle側のデータ・認可は削除しません。バックアップに認証情報は含まれません。続けますか？','Remove Onigiri library registrations, history, notes, subtitles, playlists, settings and AI/YouTube credentials? Playback and LAN sharing will stop. Original files, downloaded models, external CLI credentials and Google data/authorizations remain. Backups do not include credentials.'),async () => {
      cancelAIJob(playlistAIJob); cancelSceneSearch(); ai.close();
      transcriptRevision++; await api.cancelTranscript();
      await api.clearPersonalCredentials('all');
      await api.lan(null); activeLan = null;
      await api.clearLibrary();
      clearTimeout(saveTimeout); clearCurrent(); clearTimeout(saveTimeout);
      items.clear(); subtitleSets.clear(); trackInfo.clear();
      for (const url of art.values()) URL.revokeObjectURL(url);
      art.clear(); draft = []; draftToken = ''; draftLimit = 0; draftSource = 'local';
      verifiedAIConnections.clear(); timer = null; session = null; sleepFactor = 1;
      state = structuredClone(defaults);
      state.sound = OnigiriSound.settings();
      for (const id of fields) {
        const el = $(id);
        if (el.type === 'checkbox') el.checked = el.defaultChecked;
        else if (el.tagName === 'SELECT') { const index = Array.from(el.options).findIndex(option => option.defaultSelected); el.selectedIndex = Math.max(0,index); }
        else el.value = el.defaultValue;
      }
      soundPanel.replace(state.sound); syncMixer(); syncOutputProfile();
      renderTheme(); renderMode(); renderLists(); renderDraft(); renderMeditationStats(); renderPromptHistory();
      updateAudio(); updateAmbience(); updateTone(); language();
      await api.awake(false); await save(true);
      $('modal').close(); status(tr('Onigiri内のデータと接続情報を削除しました。','Onigiri data and connection information removed.'));
    }));
  const dataCard = (title,description,...controls) => {
    const card = element('section',null,'data-management-card');
    const actions = element('div',null,'row'); actions.append(...controls);
    card.append(element('h3',title),element('p',description),actions);
    return card;
  };
  const dataReset = optionGroup(tr('データと初期化','Data and reset'),
    element('h2',tr('データ・管理','Data and management'),'setup-title'),
    element('p',tr('削除したい項目を選んでください。削除前に内容を確認します。','Choose what to remove. You will be asked to confirm.'),'setup-intro'),
    resetResult,
    dataCard(tr('バックアップ','Backup'),tr('設定・メモなどをJSONで保存・復元します。APIキー、認証情報、元のファイルは含まれません。','Save or restore settings and notes as JSON. API keys, credentials and original files are excluded.'),exportBackupBtn,importBackupBtn,backupInput),
    dataCard(tr('AI・YouTubeの接続','AI and YouTube connections'),tr('Onigiriに保存したキー・接続設定を個別に削除します。外部サービス側のアカウントや権限は残ります。','Remove keys and connection settings stored by Onigiri. External accounts and permissions remain.'),clearAIBtn,clearYouTubeBtn),
    dataCard(tr('AI指示履歴','AI instruction history'),tr('「プレイリストを作る」で入力した指示の履歴を確認できます。履歴はこの端末内に保存されます。','Review instructions entered in Playlist builder. History is stored on this device.'),promptHistoryList,clearPromptHistoryBtn),
    dataCard(tr('再生・コンテンツ','Playback and content'),tr('履歴、登録、メモやプレイリストを選んで削除できます。元ファイルは削除しません。','Remove selected history, registrations, notes or playlists. Original files are not deleted.'),clearHistoryBtn,clearLibraryBtn,clearNotesBtn,clearListsBtn),
    dataCard(tr('設定','Settings'),tr('音質または再生・表示の設定を初期状態に戻します。','Reset sound or playback and display settings.'),resetSoundBtn,resetAppBtn),
    dataCard(tr('一括削除','Remove all'),tr('Onigiriの設定・登録データと接続情報を削除します。外部CLIの認証、Google側のデータ、ブラウザーのキャッシュ、元のメディア・モデルは対象外です。','Remove Onigiri settings, registrations and connections. External CLI credentials, Google data, browser cache, and original media and models are excluded.'),clearAllBtn));
  renderPromptHistory();
  const generalGrid = element('div',null,'settings-grid-2');
  const langField = labelled(tr('表示言語（メニューバー連動）','Display language'),languagePicker);
  langField.className = 'settings-field';
  const themeField = labelled(tr('カラーテーマ','Color theme'),theme);
  themeField.className = 'settings-field';
  generalGrid.append(langField,themeField);
  const appearanceCard = element('section',null,'settings-card');
  appearanceCard.append(element('h3',tr('外観・言語','Appearance & language')),generalGrid);
  const generalPane = element('div',null,'settings-pane');
  generalPane.append(appearanceCard);

  const lanPane = element('div',null,'settings-pane');
  const lanProtocol = element('select');
  lanProtocol.id = 'lanProtocol';
  lanProtocol.replaceChildren(option(tr('HTTP（初期設定）','HTTP (default)'),'http'),option('HTTPS','https'));
  lanProtocol.value = state.lanProtocol === 'https' ? 'https' : 'http';
  const lanSecurityCard = element('section',null,'settings-card');
  const lanHelp = element('p',null,'setup-intro');
  const renderLanHelp = () => {
    lanHelp.textContent = lanProtocol.value === 'https' ?
      tr('通信を暗号化します。初回接続ではLAN画面で証明書を確認してください。共有中に変更して保存すると接続を再開するため、端末の再接続が必要です。','Encrypts traffic. Verify the certificate in the LAN screen on first connection. Saving a change while sharing restarts the connection; devices must reconnect.') :
      tr('これまで通り証明書なしで接続できます。通信は暗号化されません。共有中に変更して保存すると、端末の再接続が必要です。','Connect without a certificate, as before. Traffic is not encrypted. Saving a change while sharing requires devices to reconnect.');
  };
  lanProtocol.onchange = renderLanHelp;
  renderLanHelp();
  const openLanFromSettings = button(tr('📡 LAN共有画面を開く','📡 Open LAN sharing'),() => {
    $('modal').close('cancel');
    sharing();
  });
  openLanFromSettings.type = 'button';
  lanSecurityCard.append(element('h3',tr('通信方式・セキュリティ','Protocol & security')),labelled(tr('通信方式','Protocol'),lanProtocol),lanHelp,openLanFromSettings);

  const lanSessionMinutes = element('select');
  lanSessionMinutes.id = 'lanSessionMinutes';
  lanSessionMinutes.replaceChildren(...[15,30,120,480,1440].map(minutes => option(tr('{minutes}分','{minutes} minutes',{minutes}),String(minutes))));
  lanSessionMinutes.value = String(state.lanSessionMinutes || 120);
  const lanCodeMinutes = element('select');
  lanCodeMinutes.id = 'lanCodeMinutes';
  lanCodeMinutes.replaceChildren(...[5,10,30,60].map(minutes => option(tr('{minutes}分','{minutes} minutes',{minutes}),String(minutes))));
  lanCodeMinutes.value = String(state.lanCodeMinutes || 10);
  const lanModes = Object.fromEntries(['video','music','relax','meditation','workout'].map(id => [id,state.lanModes?.[id] !== false]));
  const lanModeFields = [
    ['video',tr('動画','Video')],
    ['music',tr('音楽','Music')],
    ['relax',tr('リラクゼーション','Relaxation')],
    ['meditation',tr('瞑想','Meditation')],
    ['workout',tr('筋トレ','Workout')]
  ].map(([id,label]) => {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.checked = lanModes[id];
    input.dataset.lanMode = id;
    input.onchange = () => { lanModes[id] = input.checked; };
    return labelled(label,input);
  });
  const makeSelect = (opts, val) => {
    const sel = element('select');
    sel.replaceChildren(...opts.map(([v, label]) => option(label, v)));
    sel.value = opts.some(([v]) => v === val) ? val : opts[0][0];
    return sel;
  };
  const createAutoModeLibFields = rawCfg => {
    const cfg = {...defaults.autoModeLibrary, ...(rawCfg || {})};
    const selects = {
      group: makeSelect([['name',tr('曲','Tracks')],['artist',tr('アーティスト','Artists')],['album',tr('アルバム','Albums')]], cfg.group),
      sort: makeSelect([['name',tr('名前順','Name')],['added',tr('追加日順','Recently added')],['plays',tr('再生回数順','Most played')],['duration',tr('長さ順','Duration')],['favorite',tr('お気に入り優先','Favorites first')],['ext',tr('形式順','Format')]], cfg.sort),
      sortDir: makeSelect([['asc',tr('↑ 昇順','↑ Ascending')],['desc',tr('↓ 降順','↓ Descending')]], cfg.sortDir),
      filterType: makeSelect([['all',tr('すべて','All')],['video',tr('動画','Video')],['audio',tr('音楽','Audio')],['favorites',tr('お気に入り','Favorites')],['unlisted',tr('プレイリスト未所属','Not in playlist')],['missing',tr('リンク切れ','Missing files')]], cfg.filterType),
      viewMode: makeSelect([['list',tr('リスト','List')],['grid',tr('グリッド','Grid')],['compact',tr('コンパクト','Compact')]], cfg.viewMode),
      thumbSize: makeSelect([['small',tr('小','Small')],['medium',tr('中','Medium')],['large',tr('大','Large')]], cfg.thumbSize),
      infoMode: makeSelect([['detailed',tr('詳細表示','Detailed info')],['simple',tr('簡易表示','Simple info')]], cfg.infoMode)
    };
    const grid = element('div',null,'settings-grid-2');
    grid.append(
      labelled(tr('分類','Group'), selects.group),
      labelled(tr('並び順','Sort'), selects.sort),
      labelled(tr('並び方向','Direction'), selects.sortDir),
      labelled(tr('絞り込み','Filter'), selects.filterType),
      labelled(tr('表示方法','View mode'), selects.viewMode),
      labelled(tr('表示サイズ','Size'), selects.thumbSize),
      labelled(tr('表示情報','Info density'), selects.infoMode)
    );
    return {selects, grid};
  };
  const lanPolicyCard = element('section',null,'settings-card');
  lanPolicyCard.append(
    element('h3',tr('接続期限・利用モード','Connection lifetime & modes')),
    labelled(tr('新規端末の接続期限','New device connection lifetime'),lanSessionMinutes),
    labelled(tr('ペアリングコードの有効期間','Pairing code lifetime'),lanCodeMinutes),
    element('p',tr('接続期限は新しく接続する端末に適用します。接続中の端末の期限延長・共有範囲の設定、コード再発行はLAN画面で行えます。','Connection lifetime applies to newly paired devices. Extend existing connections, set device share scopes, and reissue codes in the LAN screen.'),'setup-intro'),
    element('h4',tr('LAN・ブラウザで使うモード','Modes available in LAN & browser')),
    element('p',tr('ブラウザで開いた画面やLAN共有で、各モードを使えるようにするか個別に切り替えられます。','Choose which modes are enabled in Open in browser and LAN sharing.'),'setup-intro'),
    ...lanModeFields
  );
  lanPane.append(lanSecurityCard,lanPolicyCard);
  const modeVisibility = Object.fromEntries(['video','music','relax','meditation','workout'].map(id => [id,state.modeVisibility?.[id] !== false]));
  const autoModeButton = button(tr('自動モード','Auto mode'),() => {
    for (const field of modeVisibilityFields) {
      const input = field.querySelector('input');
      if (input) { input.checked = false; modeVisibility[input.dataset.mode] = false; }
    }
    syncAutoModeButton();
  },'auto-mode-btn');
  autoModeButton.type = 'button';
  const syncAutoModeButton = () => {
    const allOff = Object.values(modeVisibility).every(v => !v);
    autoModeButton.setAttribute('aria-pressed',String(allOff));
  };
  const modeVisibilityFields = [
    ['video',tr('動画','Video')],
    ['music',tr('音楽','Music')],
    ['relax',tr('リラクゼーション','Relaxation')],
    ['meditation',tr('瞑想','Meditation')],
    ['workout',tr('筋トレ','Workout')]
  ].map(([id,label]) => {
    const input = document.createElement('input');
    input.type = 'checkbox'; input.checked = modeVisibility[id];
    input.dataset.mode = id;
    input.onchange = () => { modeVisibility[id] = input.checked; syncAutoModeButton(); };
    return labelled(label,input);
  });
  syncAutoModeButton();
  const modeVisibilityRow = element('div',null,'mode-visibility-row');
  modeVisibilityRow.append(autoModeButton, ...modeVisibilityFields);
  const {selects: autoModeLibSelects, grid: autoModeLibGrid} = createAutoModeLibFields(state.autoModeLibrary);
  const modeVisibilityCard = element('section',null,'settings-card mode-visibility-card');
  modeVisibilityCard.append(
    element('h3',tr('モードの表示','Mode visibility')),
    element('p',tr('使わないモードを非表示にできます。初期状態ではすべて表示されます。すべて非表示にすると自動モードになり、メディアタブが全画面表示され、再生時は動画・音楽画面へ自動で切り替わります。','Hide modes you do not use. All modes are shown by default. Hiding all modes enables Auto mode: Media fills the screen and switches automatically between Video and Music during playback.'),'setup-intro'),
    modeVisibilityRow,
    element('h4',tr('自動モード時のライブラリ表示','Library display in Auto mode')),
    element('p',tr('自動モードに入ったときのライブラリ初期表示を登録できます。','Configure the default library view when Auto mode is active.'),'setup-intro'),
    autoModeLibGrid
  );
  generalPane.append(modeVisibilityCard);
  const shortcutsPane = element('div',null,'settings-pane');
  const shortcutsContainer = element('div',null,'settings-card');
  shortcutsPane.append(shortcutsContainer);
  const createKeyChipsControl = ({initial = [],validate,onChange,addLabel} = {}) => {
    let itemsList = initial.map(item => ({...item}));
    let listening = false;
    let suppressClickUntil = 0;
    const listEl = element('div',null,'panic-key-list');
    const noteEl = element('p','','shortcut-note');
    noteEl.hidden = true;
    const addBtn = button(addLabel || tr('+ キーを追加','+ Add key'),() => {
      if (Date.now() < suppressClickUntil) return;
      listening = !listening;
      render();
      if (listening) addBtn.focus();
    },'shortcut-add-btn');
    const clearBtn = button(tr('解除','Clear'),() => {
      itemsList = [];
      listening = false;
      render();
      onChange?.(itemsList);
    },'shortcut-add-btn');
    const setNote = text => {
      noteEl.textContent = text || '';
      noteEl.hidden = !text;
    };
    const render = () => {
      addBtn.dataset.listening = String(listening);
      addBtn.textContent = listening
        ? tr('キーを押してください…','Press a key…')
        : (addLabel || tr('+ キーを追加','+ Add key'));
      clearBtn.hidden = !itemsList.length;
      listEl.hidden = !itemsList.length;
      listEl.replaceChildren(...itemsList.map((binding,index) => {
        const chip = element('span',null,'panic-key-chip');
        const kbd = document.createElement('kbd');
        kbd.textContent = binding.label || binding.code;
        const removeBtn = button('×',() => {
          itemsList.splice(index,1);
          render();
          onChange?.(itemsList);
        },'panic-key-remove');
        removeBtn.setAttribute('aria-label',tr('{key}を削除','Remove {key}',{key:binding.label || binding.code}));
        chip.append(kbd,removeBtn);
        return chip;
      }));
    };
    addBtn.addEventListener('blur',() => {
      if (!listening) return;
      listening = false;
      render();
    });
    addBtn.addEventListener('keydown',event => {
      if (!listening) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape' && !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey) {
        // Allow Escape to be bound when no note blocks it, or cancel only if needed; here Escape can be bound for panic/custom keys.
      }
      const captured = captureShortcutBinding(event);
      if (!captured) return;
      const err = validate?.(captured);
      if (err) { setNote(err); return; }
      setNote('');
      const sig = shortcutSignature(captured);
      if (!itemsList.some(item => shortcutSignature(item) === sig)) itemsList.push(captured);
      suppressClickUntil = Date.now() + 250;
      listening = false;
      render();
      onChange?.(itemsList);
      addBtn.blur();
    });
    addBtn.addEventListener('keyup',event => {
      if (Date.now() < suppressClickUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    });
    render();
    const controlsEl = element('div',null,'shortcut-assign-controls');
    controlsEl.append(listEl,addBtn,clearBtn);
    return {
      controlsEl,
      noteEl,
      get:() => itemsList.map(item => ({...item})),
      set:next => { itemsList = next.map(item => ({...item})); listening = false; setNote(''); render(); },
      setNote
    };
  };
  let panicKeysValue = panicKeyList();
  const panicControl = createKeyChipsControl({
    initial:panicKeysValue,
    onChange:next => { panicKeysValue = next; }
  });
  const panicKeyWrap = element('div',null,'panic-key-wrap');
  panicKeyWrap.append(panicControl.controlsEl);
  let globalPanicKeysValue = globalPanicKeyList();
  const globalPanicControl = createKeyChipsControl({
    initial:globalPanicKeysValue,
    validate:captured => isGlobalPanicBindingAllowed(captured) ? '' :
      tr('他アプリの入力を妨げないよう、修飾キー（Cmd/Ctrl/Alt/Shift）と組み合わせるか F1〜F24 を指定してください。','Combine with a modifier key (Cmd/Ctrl/Alt/Shift) or use F1–F24 so normal typing is not blocked.'),
    onChange:next => { globalPanicKeysValue = next; }
  });
  const globalPanicWrap = element('div',null,'panic-key-wrap');
  globalPanicWrap.append(globalPanicControl.controlsEl,globalPanicControl.noteEl);
  const panicDisplaySelect = element('select');
  panicDisplaySelect.replaceChildren(
    option(tr('黒画面（初期設定）','Black screen (default)'),'black'),
    option(tr('白画面','White screen'),'white'),
    option(tr('時計表示','Clock'),'clock'),
    option(tr('システム情報（ダッシュボード）','System monitor'),'system'),
    option(tr('テキスト・メモ','Custom text'),'text'),
    option(tr('画像','Custom image'),'image')
  );
  panicDisplaySelect.value = ['black','white','clock','system','text','image'].includes(state.panicDisplay) ? state.panicDisplay : 'black';
  const panicTextInput = document.createElement('textarea');
  panicTextInput.rows = 3;
  panicTextInput.placeholder = tr('退避中に表示するテキストを入力','Enter text to show during panic hide');
  panicTextInput.value = state.panicText || '';
  const panicTextField = labelled(tr('表示テキスト','Display text'),panicTextInput);
  let panicImageValue = state.panicImage || '';
  const panicImageInput = document.createElement('input');
  panicImageInput.type = 'file';
  panicImageInput.accept = 'image/*';
  const panicImageStatus = element('span','','setup-intro');
  const clearPanicImageBtn = button(tr('画像を削除','Remove image'),() => {
    panicImageValue = '';
    panicImageInput.value = '';
    renderPanicDisplay();
  });
  panicImageInput.onchange = () => {
    const file = panicImageInput.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      status(tr('画像ファイルは10MB以下を選択してください。','Please choose an image file up to 10 MB.'));
      panicImageInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        panicImageValue = reader.result;
        renderPanicDisplay();
      }
    };
    reader.readAsDataURL(file);
  };
  const panicImageRow = element('div',null,'row');
  panicImageRow.append(panicImageInput,clearPanicImageBtn);
  const panicImageField = labelled(tr('表示画像','Display image'),panicImageRow);
  panicImageField.append(panicImageStatus);
  const renderPanicDisplay = () => {
    const mode = panicDisplaySelect.value;
    panicTextField.hidden = mode !== 'text';
    panicImageField.hidden = mode !== 'image';
    panicImageStatus.textContent = panicImageValue ? tr('画像設定済み','Image set') : tr('未設定（黒画面になります）','Not set (falls back to black)');
    clearPanicImageBtn.hidden = !panicImageValue;
  };
  panicDisplaySelect.onchange = renderPanicDisplay;
  renderPanicDisplay();
  const panicKeyCard = element('section',null,'settings-card');
  panicKeyCard.append(
    element('h3',tr('強制退避','Panic hide')),
    element('p',tr('指定したキーを押すと再生を停止して退避画面に切り替えます。もう一度同じキーを押すと元に戻り再生を開始します。初期状態では未割り当てです。','Press the assigned key to pause playback and switch to the hide screen. Press it again to restore the screen and resume playback. Unassigned by default.'),'setup-intro'),
    labelled(tr('退避キー（複数登録可）','Panic keys (multiple allowed)'),panicKeyWrap),
    labelled(tr('グローバル退避キー（非アクティブ時も有効）','Global panic keys (works when inactive)'),globalPanicWrap),
    labelled(tr('退避時の表示内容','Display content'),panicDisplaySelect),
    panicTextField,
    panicImageField
  );
  shortcutsContainer.append(panicKeyCard);
  const customShortcutState = {};
  const customConflictNote = element('p','','shortcut-note');
  customConflictNote.hidden = true;
  const checkCustomConflicts = () => {
    const owner = new Map();
    const dupes = [];
    for (const action of customShortcutActions) {
      for (const b of customShortcutState[action.id]?.() || []) {
        const sig = shortcutSignature(b);
        if (!sig) continue;
        if (owner.has(sig)) dupes.push(`${b.label || b.code} (${tr(owner.get(sig).ja,owner.get(sig).en)} / ${tr(action.ja,action.en)})`);
        else owner.set(sig,action);
      }
    }
    customConflictNote.textContent = dupes.length
      ? tr('同じキーが複数に割り当てられています: ','Duplicate key bindings: ') + dupes.join(', ')
      : '';
    customConflictNote.hidden = !dupes.length;
  };
  const customShortcutControls = [];
  const buildShortcutGroupClean = groupId => {
    const listEl = element('div',null,'shortcut-assign-list');
    for (const action of customShortcutActions.filter(a => a.group === groupId)) {
      const ctl = createKeyChipsControl({
        initial:customShortcutList(action.id),
        onChange:() => checkCustomConflicts()
      });
      customShortcutState[action.id] = ctl.get;
      customShortcutControls.push(ctl);
      const rowEl = element('div',null,'shortcut-assign-row');
      rowEl.append(element('span',tr(action.ja,action.en),'shortcut-assign-name'),ctl.controlsEl);
      listEl.append(rowEl);
    }
    return listEl;
  };
  const clearAllCustomBtn = button(tr('すべて解除','Clear all'),() => {
    for (const ctl of customShortcutControls) ctl.set([]);
    checkCustomConflicts();
  },'shortcut-add-btn');
  const customHead = element('div',null,'shortcut-card-head');
  customHead.append(element('h3',tr('カスタムショートカット（ワンキー割り当て）','Custom shortcuts (one-key bindings)')),clearAllCustomBtn);
  const builtinDetails = document.createElement('details');
  builtinDetails.className = 'builtin-shortcut-details';
  const builtinSummary = document.createElement('summary');
  builtinSummary.textContent = tr('組み込みショートカット一覧（固定）','Built-in shortcuts (reference)');
  const builtinGrid = element('div',null,'shortcut-grid');
  for (const [key,label] of [
    ['Space',tr('再生 / 一時停止','Play / Pause')],
    ['Cmd/Ctrl + K',tr('コマンドパレットを開く','Open command palette')],
    ['← / →',tr('5秒戻す / 送る','Seek -5s / +5s')],
    ['↑ / ↓',tr('音量を上げる / 下げる','Volume up / down')],
    ['M',tr('ミュート切替','Toggle mute')],
    ['F',tr('全画面切替','Toggle fullscreen')],
    ['[ / ]',tr('再生速度 -0.1× / +0.1×','Speed -0.1× / +0.1×')],
    ['R',tr('直前の字幕をスロー再生','Replay previous line slowly')],
    ['B',tr('クイックしおりを追加','Add quick bookmark')],
    ['P',tr('ピクチャー・イン・ピクチャー','Picture-in-Picture')],
    ['S',tr('スクリーンショット保存','Save screenshot')],
    [', / .',tr('コマ戻し / コマ送り','Step frame back / forward')]
  ]) {
    const kbd = document.createElement('kbd');
    kbd.textContent = key;
    builtinGrid.append(kbd,element('span',label));
  }
  builtinDetails.append(builtinSummary,builtinGrid);
  const customShortcutsCard = element('section',null,'settings-card');
  customShortcutsCard.append(
    customHead,
    element('p',tr('よく使う操作に好きなキーを割り当てられます。初期ショートカットと重複した場合はこちらの設定が優先されます。','Assign custom keys to frequently used actions. Custom bindings take priority over built-in shortcuts.'),'setup-intro'),
    element('div',tr('再生・選曲','Playback & queue'),'shortcut-group-title'),
    buildShortcutGroupClean('playback'),
    element('div',tr('調律・音響','Sound & tuning'),'shortcut-group-title'),
    buildShortcutGroupClean('sound'),
    element('div',tr('字幕・表示・その他','Subtitles, view & other'),'shortcut-group-title'),
    buildShortcutGroupClean('view'),
    customConflictNote,
    builtinDetails
  );
  checkCustomConflicts();
  shortcutsContainer.append(customShortcutsCard);
  const trayOnCloseInput = document.createElement('input');
  trayOnCloseInput.type = 'checkbox';
  trayOnCloseInput.checked = Boolean(state.trayOnClose);
  const miniAlwaysOnTopInput = document.createElement('input');
  miniAlwaysOnTopInput.type = 'checkbox';
  miniAlwaysOnTopInput.checked = state.miniAlwaysOnTop !== false;
  const autoResumeOnLaunchInput = document.createElement('input');
  autoResumeOnLaunchInput.type = 'checkbox';
  autoResumeOnLaunchInput.checked = Boolean(state.autoResumeOnLaunch);
  const desktopCard = element('section',null,'settings-card');
  desktopCard.append(
    element('h3',tr('トレイ常駐・ミニプレイヤー・起動','Tray, mini player & launch')),
    element('p',tr('ウインドウを閉じたあともメニューバー／システムトレイに常駐して、音楽や環境音・脳波トーンの再生を継続できます。','Keep playing music, ambience, or brainwave tones in the menu bar / system tray after closing the window.'),'setup-intro'),
    labelled(tr('ウインドウを閉じたらトレイに常駐する','Keep running in tray when window is closed'),trayOnCloseInput),
    labelled(tr('ミニプレイヤーを常に最前面に表示','Keep mini player always on top'),miniAlwaysOnTopInput),
    labelled(tr('起動時に前回の続きを自動再生','Auto-resume playback on launch'),autoResumeOnLaunchInput)
  );
  generalPane.append(desktopCard);
  const folderIncludeSubfoldersInput = document.createElement('input');
  folderIncludeSubfoldersInput.type = 'checkbox';
  folderIncludeSubfoldersInput.id = 'folderIncludeSubfolders';
  folderIncludeSubfoldersInput.checked = Boolean(state.folderIncludeSubfolders);
  const folderMaxFilesInput = textInput('number',String(Number.isFinite(Number(state.folderMaxFiles)) ? Number(state.folderMaxFiles) : 2000));
  folderMaxFilesInput.id = 'folderMaxFiles';
  folderMaxFilesInput.min = '0';
  folderMaxFilesInput.max = '100000';
  folderMaxFilesInput.step = '100';
  const folderCard = element('section',null,'settings-card');
  folderCard.append(
    element('h3',tr('フォルダを開く','Open folder')),
    element('p',tr('「フォルダを開く」で選択したフォルダ内の再生可能なファイルをライブラリへ追加する際の動作を設定します。','Configure how Open folder adds playable files from a selected folder to the library.'),'setup-intro'),
    labelled(tr('サブフォルダ内のファイルも含める','Include files in subfolders'),folderIncludeSubfoldersInput),
    labelled(tr('追加ファイル数の上限（0で無制限）','Maximum files to add (0 for unlimited)'),folderMaxFilesInput)
  );
  generalPane.append(folderCard);
  const watchListEl = element('div',null,'watch-folder-list');
  const watchStatusEl = element('p','','setup-intro');
  let watchFolders = Array.isArray(state.watchFolders) ? [...state.watchFolders] : [];
  const renderWatchFolders = () => {
    watchListEl.replaceChildren();
    if (!watchFolders.length) {
      watchListEl.append(element('p',tr('監視フォルダはまだ登録されていません。','No watch folders added yet.'),'setup-intro'));
      return;
    }
    for (const dir of watchFolders) {
      const rowEl = element('div',null,'watch-folder-row');
      rowEl.append(element('span',dir),button(tr('解除','Remove'),async () => {
        const res = await api.watchFolderRemove(dir).catch(() => null);
        if (res?.folders) { watchFolders = res.folders; state.watchFolders = watchFolders; renderWatchFolders(); }
      }));
      watchListEl.append(rowEl);
    }
  };
  renderWatchFolders();
  const addWatchBtn = button(tr('+ フォルダを追加','+ Add watch folder'),async () => {
    const res = await api.watchFolderAdd().catch(error => { watchStatusEl.textContent = error.message; return null; });
    if (!res) return;
    watchFolders = res.folders || [];
    state.watchFolders = watchFolders;
    state.folderIncludeSubfolders = folderIncludeSubfoldersInput.checked;
    const parsedFolderMax = Number(folderMaxFilesInput.value);
    state.folderMaxFiles = Number.isFinite(parsedFolderMax) && parsedFolderMax >= 0 ? Math.floor(parsedFolderMax) : 2000;
    for (const item of res.files || []) items.set(item.id,item);
    renderWatchFolders(); renderLists();
    if (res.added?.length) inspectCatalog(res.added);
    watchStatusEl.textContent = tr('{count}件の新規メディアを追加しました。','Added {count} new media items.',{count:res.added?.length || 0});
  });
  const scanWatchBtn = button(tr('今すぐスキャン','Scan now'),async () => {
    const res = await api.watchFolderScan().catch(error => { watchStatusEl.textContent = error.message; return null; });
    if (!res) return;
    for (const item of res.files || []) items.set(item.id,item);
    renderLists();
    if (res.added?.length) inspectCatalog(res.added);
    const missingCount = (res.files || []).filter(item => item.missing).length;
    watchStatusEl.textContent = tr('スキャン完了（新規 {added}件 / リンク切れ {missing}件）','Scan complete ({added} new / {missing} missing)',{added:res.added?.length || 0,missing:missingCount});
  });
  const pruneMissingBtn = button(tr('リンク切れを整理','Remove missing links'),async () => {
    const list = await api.pruneMissing().catch(error => { watchStatusEl.textContent = error.message; return null; });
    if (!list) return;
    const valid = new Set(list.map(item => item.id));
    for (const [id,item] of [...items]) if (!item.youtube && !item.url && !valid.has(id)) items.delete(id);
    for (const item of list) items.set(item.id,item);
    renderLists();
    watchStatusEl.textContent = tr('リンク切れ項目をライブラリから整理しました。','Cleaned up missing file entries.');
  });
  const watchActions = element('div',null,'row');
  watchActions.append(addWatchBtn,scanWatchBtn,pruneMissingBtn);
  const watchCard = element('section',null,'settings-card');
  watchCard.append(
    element('h3',tr('監視フォルダ・リンク切れ管理','Watch folders & broken links')),
    element('p',tr('登録したフォルダ内の新しい動画・音楽ファイルを自動的にライブラリへ追加します。移動したファイルはライブラリ一覧から再リンクできます。','Automatically add new media files from registered folders to your library. Moved files can be relocated directly from the Library list.'),'setup-intro'),
    watchListEl,watchActions,watchStatusEl
  );
  generalPane.append(watchCard);
  const systemPane = element('div',null,'settings-pane');
  const systemBody = element('div',null,'system-info-body');
  const refreshSystemBtn = button(tr('更新','Refresh'),() => loadSystemInfo());
  const copySystemBtn = button(tr('情報をコピー','Copy info'),() => { if (lastSystemText) api.copyNotes(lastSystemText); });
  const systemActions = element('div',null,'row');
  systemActions.append(refreshSystemBtn,copySystemBtn);
  const systemCard = element('section',null,'settings-card');
  systemCard.append(element('h3',tr('システム情報・マシンスペック','System information & machine specs')),systemActions,systemBody);
  systemPane.append(systemCard);
  let lastSystemText = '';
  const fmtBytes = bytes => {
    const n = Number(bytes) || 0;
    if (n <= 0) return '0 B';
    const units = ['B','KB','MB','GB','TB'];
    const exp = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    return `${(n / 1024 ** exp).toFixed(exp >= 3 ? 1 : 0)} ${units[exp]}`;
  };
  const fmtUptime = sec => {
    const s = Math.max(0, Math.floor(sec || 0));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    return d ? tr(`${d}日 ${h}時間 ${m}分`,`${d}d ${h}h ${m}m`) : tr(`${h}時間 ${m}分`,`${h}h ${m}m`);
  };
  const makeMeter = (used, total) => {
    const pct = total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : 0;
    const bar = element('div',null,'system-meter');
    const fill = document.createElement('div');
    fill.className = 'system-meter-fill';
    fill.style.width = pct.toFixed(1) + '%';
    bar.append(fill);
    return { bar, pct };
  };
  const makeSpecBlock = (title, rows, meter = null) => {
    const block = element('div',null,'system-spec-block');
    block.append(element('h4',title));
    if (meter) block.append(meter.bar);
    const list = element('dl',null,'system-spec-list');
    for (const [k,v] of rows) {
      list.append(element('dt',k),element('dd',v));
    }
    block.append(list);
    return block;
  };
  const loadSystemInfo = async () => {
    refreshSystemBtn.disabled = true;
    systemBody.replaceChildren(element('p',tr('システム情報を取得中…','Loading system information…'),'setup-intro'));
    try {
      const info = await api.systemInfo();
      const gpuList = (info.gpu?.devices || []).map(d => {
        const vendor = d.vendorString || (d.vendorId === 0x106b ? 'Apple' : d.vendorId === 0x10de ? 'NVIDIA' : d.vendorId === 0x1002 ? 'AMD' : d.vendorId === 0x8086 ? 'Intel' : d.vendorId ? `0x${d.vendorId.toString(16)}` : '');
        const name = d.deviceString || (d.deviceId ? `Device 0x${d.deviceId.toString(16)}` : tr('標準GPU','Standard GPU'));
        return `${vendor ? vendor + ' ' : ''}${name}${d.active ? ' (Active)' : ''}`;
      });
      const memMeter = makeMeter(info.memory.usedBytes, info.memory.totalBytes);
      const diskMeter = info.storage ? makeMeter(info.storage.usedBytes, info.storage.totalBytes) : null;
      const blocks = [
        makeSpecBlock(tr('OS・ランタイム','OS & Runtime'),[
          [tr('OS','OS'),`${info.os.type} ${info.os.release} (${info.os.platform} / ${info.os.arch})`],
          [tr('稼働時間','Uptime'),fmtUptime(info.os.uptimeSec)],
          ['Onigiri / Electron',`v${info.versions.app} / Electron ${info.versions.electron}`],
          ['Chromium / Node.js',`${info.versions.chrome} / ${info.versions.node}`]
        ]),
        makeSpecBlock('CPU',[
          [tr('プロセッサ','Processor'),info.cpu.model || tr('不明','Unknown')],
          [tr('コア数','Logical cores'),`${info.cpu.cores}${info.cpu.speedMhz ? ` (${info.cpu.speedMhz} MHz)` : ''}`],
          [tr('ロードアベレージ','Load avg'),info.cpu.loadAvg.map(n => n.toFixed(2)).join(' / ')],
          [tr('アプリCPU使用率','App CPU usage'),info.cpu.appPercent !== null ? `${info.cpu.appPercent.toFixed(1)}%` : '-']
        ]),
        makeSpecBlock(tr('メモリー','Memory'),[
          [tr('使用量 / 合計','Used / Total'),`${fmtBytes(info.memory.usedBytes)} / ${fmtBytes(info.memory.totalBytes)} (${memMeter.pct.toFixed(0)}%)`],
          [tr('空き容量','Free'),fmtBytes(info.memory.freeBytes)],
          [tr('アプリ使用量','App memory'),fmtBytes(info.memory.appBytes)],
          ...(info.memory.swapTotalBytes > 0 ? [[tr('スワップ','Swap'),`${fmtBytes(info.memory.swapTotalBytes - info.memory.swapFreeBytes)} / ${fmtBytes(info.memory.swapTotalBytes)}`]] : [])
        ],memMeter),
        makeSpecBlock(tr('GPU・ディスプレイ','GPU & Display'),[
          ['GPU',gpuList.length ? gpuList.join(' / ') : tr('情報なし','Unavailable')],
          ['WebGL',info.gpu?.features?.webgl || '-'],
          [tr('ディスプレイ','Display'),`${info.display.width}×${info.display.height} (@${info.display.scaleFactor}x · ${info.display.count}${tr('画面',' display(s)')})`]
        ]),
        ...(info.storage ? [makeSpecBlock(tr('ストレージ','Storage'),[
          [tr('対象ボリューム','Volume'),info.storage.path],
          [tr('使用量 / 合計','Used / Total'),`${fmtBytes(info.storage.usedBytes)} / ${fmtBytes(info.storage.totalBytes)} (${diskMeter.pct.toFixed(0)}%)`],
          [tr('空き容量','Available'),fmtBytes(info.storage.availBytes)]
        ],diskMeter)] : [])
      ];
      systemBody.replaceChildren(...blocks);
      lastSystemText = blocks.map(b => {
        const title = b.querySelector('h4')?.textContent || '';
        const items = [...b.querySelectorAll('dt')].map((dt,i) => `${dt.textContent}: ${b.querySelectorAll('dd')[i]?.textContent || ''}`);
        return `[${title}]\n${items.join('\n')}`;
      }).join('\n\n');
    } catch (error) {
      systemBody.replaceChildren(element('p',error.message || tr('取得に失敗しました','Failed to load'),'setup-intro'));
    } finally {
      refreshSystemBtn.disabled = false;
    }
  };
  for (const details of [utilities,ai.box,tts.box,google,dataReset]) details.open = true;
  const tabs = [
    {id:'general',icon:'⚙',label:tr('全般・表示','General & display'),node:generalPane},
    {id:'lan',icon:'📡',label:tr('LAN共有','LAN sharing'),node:lanPane},
    {id:'shortcuts',icon:'⌨',label:tr('ショートカット・退避','Shortcuts & panic'),node:shortcutsPane},
    {id:'media',icon:'♫',label:tr('メディアツール','Media tools'),node:utilities},
    {id:'ai',icon:'✦',label:tr('AI接続','AI connection'),node:ai.box},
    {id:'youtube',icon:'▶',label:'YouTube',node:google},
    {id:'tts',icon:'◉',label:tr('音声ガイド','Voice guidance'),node:tts.box},
    {id:'data',icon:'⛁',label:tr('データ・管理','Data & backup'),node:dataReset},
    {id:'system',icon:'ⓘ',label:tr('システム情報','System info'),node:systemPane,onOpen:loadSystemInfo},
    {id:'updates',icon:'↻',label:tr('バージョン更新','App updates'),node:update}
  ];
  const shell = element('div',null,'settings-shell');
  const nav = element('div',null,'settings-nav');
  nav.setAttribute('role','tablist');
  const searchInput = textInput('search');
  searchInput.className = 'settings-search';
  searchInput.placeholder = tr('設定を検索…','Search settings…');
  searchInput.setAttribute('aria-label',tr('設定を検索','Search settings'));
  nav.append(searchInput);
  const body = element('div',null,'settings-body');
  const navButtons = new Map();
  const selectTab = target => {
    for (const tab of tabs) {
      const active = tab.id === target;
      navButtons.get(tab.id)?.setAttribute('aria-selected',String(active));
      tab.node.hidden = !active;
      if (active) tab.onOpen?.();
    }
  };
  for (const tab of tabs) {
    const btn = button(`${tab.icon}  ${tab.label}`,() => selectTab(tab.id));
    btn.setAttribute('role','tab');
    navButtons.set(tab.id,btn);
    nav.append(btn);
    body.append(tab.node);
  }
  searchInput.oninput = () => {
    const q = searchInput.value.trim().toLowerCase();
    let firstMatch = '';
    for (const tab of tabs) {
      const btn = navButtons.get(tab.id);
      const cards = tab.node.querySelectorAll('.settings-card');
      if (!q) {
        btn.classList.remove('is-match','is-dim');
        cards.forEach(c => c.classList.remove('is-search-match'));
        continue;
      }
      const tabText = `${tab.label} ${tab.node.textContent || ''}`.toLowerCase();
      const hit = tabText.includes(q);
      btn.classList.toggle('is-match',hit);
      btn.classList.toggle('is-dim',!hit);
      if (hit && !firstMatch) firstMatch = tab.id;
      cards.forEach(c => c.classList.toggle('is-search-match',(c.textContent || '').toLowerCase().includes(q)));
    }
    if (firstMatch) selectTab(firstMatch);
  };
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
  tts.close?.();
  if (accepted) {
    const previousLanProtocol = state.lanProtocol === 'https' ? 'https' : 'http';
    state.lanProtocol = lanProtocol.value === 'https' ? 'https' : 'http';
    state.lanSessionMinutes = Number(lanSessionMinutes.value) || 120;
    state.lanCodeMinutes = Number(lanCodeMinutes.value) || 10;
    state.language = languagePicker.value;
    state.theme = theme.value;
    state.modeVisibility = Object.fromEntries(Object.entries(modeVisibility).map(([id,visible]) => [id,Boolean(visible)]));
    state.autoModeLibrary = Object.fromEntries(Object.entries(autoModeLibSelects).map(([k,sel]) => [k,sel.value]));
    if (typeof isAutoMediaMode === 'function' && isAutoMediaMode() && typeof applyAutoModeLibrary === 'function') applyAutoModeLibrary();
    state.lanModes = Object.fromEntries(Object.entries(lanModes).map(([id,enabled]) => [id,Boolean(enabled)]));
    state.panicKeys = panicKeysValue.map(item => ({...item}));
    state.panicKey = state.panicKeys[0] ? {...state.panicKeys[0]} : '';
    state.globalPanicKeys = globalPanicKeysValue.map(item => ({...item}));
    state.customShortcuts = Object.fromEntries(
      customShortcutActions.map(action => [action.id, customShortcutState[action.id]?.() || []]).filter(([,list]) => list.length)
    );
    api.globalPanicKeys?.(state.globalPanicKeys).then(res => {
      if (res?.failed?.length) status(tr('一部のグローバル退避キーは他のアプリと競合して登録できませんでした: ','Could not register some global panic keys (in use by another app): ') + res.failed.join(', '),4500);
    }).catch(() => {});
    state.panicDisplay = panicDisplaySelect.value;
    state.panicText = panicTextInput.value;
    state.panicImage = panicImageValue;
    state.trayOnClose = trayOnCloseInput.checked;
    state.miniAlwaysOnTop = miniAlwaysOnTopInput.checked;
    state.autoResumeOnLaunch = autoResumeOnLaunchInput.checked;
    state.watchFolders = watchFolders;
    state.folderIncludeSubfolders = folderIncludeSubfoldersInput.checked;
    const parsedFolderMax = Number(folderMaxFilesInput.value);
    state.folderMaxFiles = Number.isFinite(parsedFolderMax) && parsedFolderMax >= 0 ? Math.floor(parsedFolderMax) : 2000;
    if (typeof syncMiniControls === 'function') syncMiniControls();
    state.integrations = {...config,ai:ai.value(),tts:tts.value(),...Object.fromEntries(Object.entries(paths).map(([key,input]) => [key,input.value.trim().slice(0,4096)])),convert:convert.checked,losslessConvert:losslessConvert.checked};
    state.integrations.region = state.integrations.region.toUpperCase();
    await save(true);
    if (activeLan && state.lanProtocol !== previousLanProtocol) {
      const address = activeLan.address;
      try {
        activeLan = await api.lan(address);
        status(tr('LAN共有の通信方式を変更しました。LAN画面の新しいURLから端末を再接続してください。','LAN protocol changed. Reconnect devices using the new URL in the LAN screen.'));
      } catch (error) { activeLan = null; status(error.message); }
      $('sharing').setAttribute('aria-pressed',String(Boolean(activeLan)));
    }
    language();
    trackControls();
  }
  refreshYoutubeGuide();
}
function combineDuration(entries) { return entries.reduce((seconds,entry) => seconds+(entry.item.duration || 0),0); }
function rememberAIPrompt(prompt,source) {
  const entry = {id:crypto.randomUUID(),prompt:prompt.slice(0,4000),source:source === 'youtube' ? 'youtube' : 'local',createdAt:new Date().toISOString(),status:'running',resultCount:0};
  state.aiPromptHistory = [entry,...(Array.isArray(state.aiPromptHistory) ? state.aiPromptHistory : [])].slice(0,100);
  save();
  return entry;
}
function finishAIPrompt(entry,status,resultCount = 0) {
  if (!entry) return;
  entry.status = status;
  entry.resultCount = Math.max(0,Math.min(1000,Number(resultCount) || 0));
  save();
}
function setSearchBusy(form,statusOutput,busy,message = '') {
  form.setAttribute('aria-busy',String(busy));
  const submit = form.querySelector('button:not([type]),button[type=submit]');
  if (submit) submit.disabled = busy;
  statusOutput.classList.toggle('busy-status',busy);
  if (message) statusOutput.value = message;
  if (!busy && statusOutput.id === 'selectionBusy') statusOutput.value = '';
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
    const titleButton = li.firstElementChild;
    titleButton.replaceChildren(element('span',item.name,'result-title'));
    const durationMeta = element('span',null,'item-meta');
    durationMeta.append(metaChip(tr('時間','Duration'),item.duration ? clock(item.duration) : tr('不明','Unknown')));
    const metadata = element('span',null,'item-meta');
    metadata.append(...[
      metaChip(tr('チャンネル','Channel'),item.channel),
      metaChip(tr('公開日','Published'),dateLabel(item.publishedAt)),
      metaChip(tr('視聴回数','Views'),countLabel(item.views)),
      metaChip(tr('分類','Category'),item.category)
    ].filter(Boolean));
    const content = element('div',null,'draft-result-content');
    content.append(titleButton,durationMeta);
    const detail = [
      item.officialHint ? tr('公式表記あり','Official wording') : '',item.available === false ? tr('地域制限','Restricted in region') : '',
      item.embeddable === false ? tr('外部再生のみ','External playback only') : '',entry.reason].filter(Boolean).join(' · ');
    const detailBox = element('div',null,'draft-result-details');
    detailBox.hidden = true;
    detailBox.append(metadata);
    if (detail) detailBox.append(element('small',detail,'item-detail'));
    const detailToggle = controlHint(button('ⓘ',() => {
      detailBox.hidden = !detailBox.hidden;
      detailToggle.setAttribute('aria-expanded',String(!detailBox.hidden));
      detailToggle.dataset.tooltipJa = detailBox.hidden ? '詳細情報を表示' : '詳細情報を隠す';
      detailToggle.dataset.tooltipEn = detailBox.hidden ? 'Show details' : 'Hide details';
      detailToggle.setAttribute('aria-label',tr(detailToggle.dataset.tooltipJa,detailToggle.dataset.tooltipEn));
    },'draft-control'), '詳細情報を表示','Show details');
    detailToggle.setAttribute('aria-expanded','false');
    controlBar.prepend(detailToggle);
    content.append(detailBox);
    li.replaceChildren(content,controlBar);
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
  items.forEach((item,index) => select.append(option(format(item),Array.isArray(item) ? item[0] : index)));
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
  const promptHistoryEntry = ai ? rememberAIPrompt(prompt,source) : null;
  const job = ai ? newAIJob('cancelPlaylistAI') : null;
  playlistAIJob = job;
  const explicitLimit = Number(prompt.match(/(\d+)\s*(?:分(?:以内)?|minutes?\b|min\b)/i)?.[1] || 0)*60;
  const category = /\bED\b|エンディング/i.test(prompt) && !/\bOP\b|オープニング/i.test(prompt) ? 'ED' :
    /\bOP\b|オープニング/i.test(prompt) && !/\bED\b|エンディング/i.test(prompt) ? 'OP' : '';
  try {
    setSearchBusy($('selectTracks'),$('selectionBusy'),true,tr('候補を準備中…','Preparing candidates…'));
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
      finishAIPrompt(promptHistoryEntry,'no-results');
      $('selectionStatus').value = interpreted?.message || tr('条件に合う曲がありません。','No tracks matched the request.');
      return;
    }
    draft = result;
    draftSource = source;
    draftToken = crypto.randomUUID();
    renderDraft(); save();
    finishAIPrompt(promptHistoryEntry,'completed',result.length);
    const shortage = draftLimit && elapsed > draftLimit ? tr('固定曲だけで指定時間を超えています。','Locked tracks alone exceed the time limit.') : '';
    $('selectionStatus').value = [shortage,interpreted?.message, tr('{count}曲','{count} tracks',{count:result.length})].filter(Boolean).join(' · ');
  } catch (error) { finishAIPrompt(promptHistoryEntry,'failed'); reportError($('selectionStatus'),error); }
  finally { setSearchBusy($('selectTracks'),$('selectionBusy'),false); draftSearch = false; playlistAIJob = undefined; $('cancelPlaylistAI').hidden = true; }
}
function downloadText(filename, content, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8'}));
  const link = element('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),2000);
}
function showAIResult(markdown = '') {
  aiResultMarkdown = String(markdown).trim();
  $('aiResultPanel').hidden = !aiResultMarkdown;
  $('aiResultText').textContent = aiResultMarkdown;
  $('copyAIResult').disabled = !aiResultMarkdown;
  $('exportAIResult').disabled = !aiResultMarkdown;
}
function aiResultTitle() {
  return itemName(current?.id) || 'onigiri-player-result';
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
  if (!current || current.youtube || current.url) {
    $('transcriptStatus').value = tr('文字起こしには、この端末に保存された動画または音声ファイルを開いてください。','Open a video or audio file on this device to transcribe it.');
    return;
  }
  const pick = picker([['auto','自動判定','Auto'],...transcriptionLanguages],tr('音声の言語','Audio language'),entry => `${tr(entry[1],entry[2])} (${entry[0]})`);
  pick.select.append(option(tr('その他（ISOコード入力）','Other (enter ISO code)'), 'custom'));
  const custom = textInput('text');
  custom.placeholder = tr('例: sv、cs、el','e.g. sv, cs, el');
  custom.maxLength = 3;
  custom.autocomplete = 'off';
  custom.hidden = true;
  const languageFields = element('div',null,'language-picker');
  const customField = labelled(tr('ISO言語コード（その他）','ISO language code (other)'),custom);
  customField.hidden = true;
  languageFields.append(pick.field,customField);
  pick.select.onchange = () => {
    const showCustom = pick.select.value === 'custom';
    customField.hidden = custom.hidden = !showCustom;
    custom.required = showCustom;
  };
  const selected = current;
  if (!await modal(tr('音声をローカルで文字起こし','Transcribe audio locally'),languageFields)) return;
  const language = pick.select.value === 'custom' ? custom.value.trim().toLowerCase() : pick.select.value;
  if (!/^(auto|[a-z]{2,3})$/.test(language || '')) {
    $('transcriptStatus').value = tr('ISO 639-1/639-2形式の言語コードを入力してください（例: sv、cs、el）。','Enter an ISO 639-1/639-2 language code, for example sv, cs, or el.');
    return;
  }
  const ticket = ++transcriptRevision;
  $('cancelTranscript').hidden = false;
  $('transcribe').disabled = true;
  $('transcriptStatus').value = tr('文字起こし中…','Transcribing…');
  try {
    const srt = await api.transcribe(selected.id,language);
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
  if (!query) return;
  if (!current) { $('sceneStatus').value = tr('先に動画または音声を開いてください。','Open a video or audio file first.'); return; }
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
  if (!current) { $('transcriptStatus').value = tr('先に動画または音声を開いてください。','Open a video or audio file first.'); return; }
  const all = cues();
  if (!all.length) { $('transcriptStatus').value = tr('字幕を選ぶか、音声を文字起こししてください。','Choose subtitles or transcribe the audio first.'); return; }
  cancelAIJob(sceneAIJob);
  const id = current.id, step = Math.max(1,Math.ceil(all.length/200));
  const sampled = all.filter((_,index) => index % step === 0).slice(0,200);
  const job = newAIJob('cancelSceneAI');
  sceneAIJob = job;
  showAIResult();
  $('transcriptStatus').value = tr('AIで要約と目次を生成中…','Generating AI summary and chapters…');
  try {
    const result = await requestAI(job,'summarize',{
      language:state.language,
      cues:sampled.map((cue,index) => ({index,text:cue.text.slice(0,300)}))
    });
    if (id !== current?.id) return;
    if (result.summary) state.notes.push({id,time:sampled[0]?.startTime || 0,text:tr('【要約】','[Summary] ')+result.summary});
    for (const ch of result.chapters || []) {
      const cue = sampled[ch.index];
      if (cue) state.notes.push({id,time:cue.startTime,text:ch.title});
    }
    const chapters = (result.chapters || []).map(ch => {
      const cue = sampled[ch.index];
      return cue ? `- ${clock(cue.startTime)} · ${ch.title}` : `- ${ch.title}`;
    });
    showAIResult([
      `# ${aiResultTitle()}`,
      '',
      '## '+tr('要約','Summary'),
      result.summary || tr('要約はありません。','No summary was returned.'),
      '',
      '## '+tr('目次','Chapters'),
      chapters.length ? chapters.join('\n') : tr('目次はありません。','No chapters were returned.'),
      ''
    ].join('\n'));
    renderLists(); save();
    $('transcriptStatus').value = result.summary || tr('目次を時刻付きメモに追加しました。','Chapters added to timestamped notes.');
  } finally {
    if (sceneAIJob === job) { sceneAIJob = undefined; $('cancelSceneAI').hidden = true; }
  }
}
async function translateSubtitles() {
  if (!current) { $('transcriptStatus').value = tr('先に動画または音声を開いてください。','Open a video or audio file first.'); return; }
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
    showAIResult([
      `# ${aiResultTitle()}`,
      '',
      `## ${tr('AI翻訳','AI translation')} · ${targetLanguage}`,
      '',
      ...translated.map(cue => `- ${clock(cue.startTime)} · ${cue.text}`),
      ''
    ].join('\n'));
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
  const taskButtons = [...document.querySelectorAll('[data-ai-task]')];
  const setTask = task => {
    for (const button of taskButtons) button.setAttribute('aria-pressed',String(button.dataset.aiTask === task));
    for (const panel of document.querySelectorAll('[data-ai-panel]')) panel.hidden = panel.dataset.aiPanel !== task;
    $('notes').hidden = task === 'playlist';
  };
  for (const control of taskButtons) control.onclick = () => setTask(control.dataset.aiTask);
  setTask('playlist');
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
    },
    copyAIResult:async () => {
      if (!aiResultMarkdown) return;
      await api.copyNotes(aiResultMarkdown);
      $('transcriptStatus').value = tr('AI結果をコピーしました。','AI result copied.');
    },
    exportAIResult:() => {
      if (!aiResultMarkdown) return;
      downloadText('onigiri-player-ai-result.md',aiResultMarkdown,'text/markdown');
      $('transcriptStatus').value = tr('AI結果をMarkdownとして保存しました。','AI result saved as Markdown.');
    }
  };
  for (const [id,task] of Object.entries(tasks)) $(id).onclick = () => Promise.resolve().then(task).catch(error =>
    reportError(id.startsWith('draft') ? $('selectionStatus') : $('transcriptStatus'),error));
}
