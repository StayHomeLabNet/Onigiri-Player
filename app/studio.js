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
  target.textContent = error.message.replace(/^Error invoking remote method '[^']+': Error: /,'');
}
async function checkUpdate(check, result) {
  check.disabled = true;
  result.textContent = tr('GitHub Releasesを確認中…','Checking GitHub Releases…');
  try {
    const update = await api.updateCheck();
    if (!update.available) {
      result.textContent = update.supported ? tr('利用可能な新しいバージョンはありません。','No newer version is available.') :
        tr('アプリ内更新はmacOS・Windowsの配布版で利用できます。','In-app updates require the packaged macOS or Windows build.');
      return;
    }
    const install = button(tr('更新して再起動','Update and restart'),async () => {
      install.disabled = true;
      const unsubscribe = api.onUpdateProgress(percent => {
        result.textContent = tr('ダウンロード中 ','Downloading ')+percent+'%';
      });
      try {
        await save(true);
        await api.updateInstall();
        result.textContent = tr('更新を適用しています…','Applying the update…');
      } catch (error) {
        reportError(result,error);
        install.disabled = false;
        result.append(' ',install);
      } finally { unsubscribe(); }
    },'primary');
    result.replaceChildren('v'+update.version+' · '+Math.round(update.size/1024/1024)+' MB ',install);
  } catch (error) { reportError(result,error); }
  finally { check.disabled = false; }
}
async function openSettings() {
  const languagePicker = element('select'), theme = element('select');
  languagePicker.replaceChildren(option('日本語','ja'),option('English','en'));
  theme.replaceChildren(option(tr('ダーク','Dark'),'dark'),option(tr('ライト','Light'),'light'));
  languagePicker.value = state.language; theme.value = state.theme;
  const config = state.integrations || {};
  const paths = Object.fromEntries(['ffmpeg','ffprobe','whisper','whisperModel','ollama','region'].map(key => [key,textInput('text',config[key] || '')]));
  paths.ffmpeg.placeholder = '/path/to/ffmpeg';
  paths.ffprobe.placeholder = '/path/to/ffprobe';
  paths.whisper.placeholder = '/path/to/whisper-cli';
  paths.whisperModel.placeholder = '/path/to/ggml-base.bin';
  paths.ollama.placeholder = 'qwen3:4b';
  paths.region.placeholder = 'JP / NZ / US';
  paths.region.maxLength = 2;
  const convert = textInput('checkbox');
  convert.checked = Boolean(config.convert);
  const key = textInput('password');
  key.autocomplete = 'off';
  const accounts = element('p');
  const accountButtons = element('div',null,'row');
  const refresh = async () => {
    const flags = await api.integrationStatus();
    accounts.textContent = [
      flags.key ? tr('検索キー設定済み','Search key stored') : tr('検索キー未設定','Search key missing'),
      flags.client ? tr('OAuth設定済み','OAuth client imported') : tr('OAuth未設定','OAuth client missing'),
      flags.connected ? tr('Google連携済み','Google connected') : tr('Google未連携','Google disconnected')
    ].join(' · ');
  };
  const accountAction = (label,callback) => {
    const control = button(label,async () => {
      control.disabled = true;
      try { await callback(); await refresh(); } catch (error) { reportError(accounts,error); }
      finally { control.disabled = false; }
    });
    accountButtons.append(control);
  };
  accountAction(tr('検索キーを保存','Save search key'),async () => { if (key.value.trim()) { await api.youtubeKey(key.value); key.value = ''; } });
  accountAction(tr('検索キーを削除','Remove search key'),() => api.youtubeKey(''));
  accountAction(tr('OAuth設定を読み込む','Import OAuth client'),() => api.googleClient());
  accountAction(tr('Googleに接続','Connect Google'),async () => {
    accounts.textContent = tr('システムブラウザでGoogle認証を完了してください。','Finish Google authorization in your system browser.');
    await api.googleConnect();
  });
  accountAction(tr('連携を解除','Disconnect'),() => api.googleDisconnect());
  refresh().catch(error => reportError(accounts,error));
  const utilities = optionGroup(tr('メディアツール','Media tools'),
    labelled(tr('ホストでの変換を許可','Allow host conversion'),convert),
    labelled('FFmpeg',paths.ffmpeg),labelled('ffprobe',paths.ffprobe),
    labelled('whisper-cli',paths.whisper),labelled(tr('Whisperモデル','Whisper model'),paths.whisperModel));
  const ai = optionGroup(tr('ローカルAI','Local AI'),labelled(tr('Ollamaモデル','Ollama model'),paths.ollama),
    element('p',tr('選曲時は曲名など、場面検索時は字幕を同じPCのOllamaに渡します。','Track metadata or subtitles are sent to the Ollama service on this computer.')));
  const google = optionGroup('YouTube',labelled('Data API key',key),labelled(tr('視聴地域','Viewing region'),paths.region),
    accounts,accountButtons,element('p',tr('検索語はYouTubeに送信されます。非公開リストを作成するときだけ曲の動画IDを送信します。','Search terms go to YouTube. Video IDs are sent when creating a private playlist.')));
  const check = button(tr('更新を確認','Check for updates'),() => checkUpdate(check,updateResult));
  const updateResult = element('p');
  const update = optionGroup(tr('バージョン更新','App updates'),element('p','Onigiri Player '+configVersion),check,updateResult);
  if (await modal(tr('設定','Settings'),labelled(tr('言語','Language'),languagePicker),labelled(tr('テーマ','Theme'),theme),utilities,ai,google,update)) {
    state.language = languagePicker.value;
    state.theme = theme.value;
    state.integrations = {...Object.fromEntries(Object.entries(paths).map(([key,input]) => [key,input.value.trim().slice(0,4096)])),convert:convert.checked};
    state.integrations.region = state.integrations.region.toUpperCase();
    await save(true);
    language();
    trackControls();
  }
}
function combineDuration(entries) { return entries.reduce((seconds,entry) => seconds+(entry.item.duration || 0),0); }
function loadDraft(ids) {
  draft = ids.flatMap(id => {
    const item = items.get(id);
    return item ? [{item:{...item,...state.metadata[id]},reason:tr('保存済みプレイリスト','Saved playlist')}] : [];
  });
  draftToken = crypto.randomUUID();
  draftLimit = 0;
  draftSource = draft.every(entry => entry.item.youtube) ? 'youtube' : 'local';
  $('playlistSource').value = draftSource;
  renderDraft();
}
function renderDraft() {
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
      button(entry.locked ? '●' : '○',() => { entry.locked = !entry.locked; renderDraft(); save(); }),
      button('↑',() => moveDraft(index,-1)),button('↓',() => moveDraft(index,1)),
      button('×',() => { draft.splice(index,1); draftToken = crypto.randomUUID(); renderDraft(); save(); })
    ];
    controls[0].title = tr('固定・解除','Lock / unlock');
    controls[0].setAttribute('aria-pressed',String(entry.locked));
    controls[1].disabled = index === 0;
    controls[2].disabled = index === draft.length-1;
    controls[3].disabled = Boolean(entry.locked);
    if (item.youtube) {
      const replace = button('⇄',() => replaceVideo(index).catch(error => reportError($('selectionStatus'),error)));
      replace.title = tr('別の動画を探す','Find an alternate video');
      replace.disabled = Boolean(entry.locked);
      controls.push(replace);
    }
    const li = row($('draftItems'),item.name,() => {
      registerExternal([item]);
      enqueue([item],true);
    },controls);
    const detail = [item.duration ? clock(item.duration) : '—',item.channel,item.category,
      item.officialHint ? tr('公式表記あり','Official wording') : '',item.available === false ? tr('地域制限','Restricted in region') : '',
      item.embeddable === false ? tr('外部再生のみ','External playback only') : '',entry.reason].filter(Boolean).join(' · ');
    li.firstElementChild.append(element('small',detail,'item-detail'));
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
  $('selectionStatus').value = tr('代替候補を検索中…','Searching for alternate videos…');
  const query = old.item.name.replace(/\s*[|｜]\s*.*$/,'').slice(0,95);
  const candidates = (await api.youtubeSearch(query,state.integrations?.region || '',old.item.youtube))
    .filter(item => !draft.some(entry => entry.item.id === item.id));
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
  const explicitLimit = Number(prompt.match(/(\d+)\s*(?:分(?:以内)?|minutes?\b|min\b)/i)?.[1] || 0)*60;
  const category = /\bED\b|エンディング/i.test(prompt) && !/\bOP\b|オープニング/i.test(prompt) ? 'ED' :
    /\bOP\b|オープニング/i.test(prompt) && !/\bED\b|エンディング/i.test(prompt) ? 'OP' : '';
  try {
    $('selectionStatus').value = tr('候補を準備中…','Preparing candidates…');
    let candidates, interpreted;
    if (source === 'youtube') {
      let query = prompt.replace(/\d+\s*(?:分(?:以内)?|minutes?\b|min\b)/gi,'').trim();
      if (ai) {
        interpreted = await api.aiPlan({request:prompt,source,candidates:[],previous:original.map(entry => entry.item.name)});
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
    const locked = draftSource === source ? original.filter(entry => entry.locked) : [];
    const pool = new Map(candidates.map(item => [item.id,item]));
    if (ai && candidates.length) interpreted = await api.aiPlan({request:prompt,source,candidates:candidates.slice(0,150).map(item => ({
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
    $('selectionStatus').value = [shortage,interpreted?.message, result.length+tr('曲',' tracks')].filter(Boolean).join(' · ');
  } catch (error) { reportError($('selectionStatus'),error); }
  finally { draftSearch = false; }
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
    $('transcriptStatus').value = generated.length+tr('行を生成しました。',' lines transcribed.');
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
  const id = current.id, ticket = ++sceneRevision;
  const all = cues();
  $('results').replaceChildren();
  const offset = Number(value('subtitleOffset'));
  const insert = (cue,reason) => {
    if (ticket !== sceneRevision || id !== current?.id) return;
    const li = row($('results'),clock(cue.startTime)+' · '+cue.text,() => seek(cue.startTime+offset));
    if (reason) li.firstElementChild.append(element('small',reason,'item-detail'));
  };
  if (!all.length) { status(tr('字幕を選ぶか、音声を文字起こししてください。','Choose subtitles or transcribe the audio first.')); return; }
  if (!value('sceneAI')) all.filter(cue => cue.text.toLowerCase().includes(query.toLowerCase())).forEach(cue => insert(cue));
  else {
    status(tr('字幕と文字起こしから場面を検索中…','Searching subtitles or transcript…'));
    try {
      const matches = [];
      for (let index = 0; index < all.length; index += 200) {
        if (ticket !== sceneRevision || id !== current?.id) return;
        const block = all.slice(index,index+200);
        const result = await api.aiScenes(query,block.map((cue,i) => ({index:i,text:cue.text.slice(0,300)})));
        result.forEach(match => matches.push({cue:block[match.index],reason:match.reason}));
      }
      matches.slice(0,20).forEach(match => insert(match.cue,match.reason));
    } catch (error) { if (ticket === sceneRevision) status(error.message); return; }
  }
  if (ticket === sceneRevision && id === current?.id) status($('results').children.length ? '' : tr('一致する場面がありません。','No matching scenes.'));
}
function notesMarkdown() {
  if (!state.notes.length) return '';
  const text = state.notes.map(note => '- '+clock(note.time)+' · '+itemName(note.id)+' · '+note.text.replace(/\r?\n/g,' ')).join('\n');
  return '# Onigiri Player\n\n'+text+'\n';
}
function wireStudio() {
  $('selectTracks').onsubmit = buildDraft;
  $('sceneForm').onsubmit = searchScenes;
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
