'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {randomUUID,createHash} = require('node:crypto');

const activeChildren = new Set();
const qwenWorkers = new Map();
const kokoroWorkers = new Map();
const cacheJobs = new Map();
const CACHE_VERSION = 1;
function stopChild(child) {
  if (!child || child.exitCode != null || child.signalCode != null) return;
  try { child.kill('SIGTERM'); } catch {}
  setTimeout(() => { try { if (child.exitCode == null && child.signalCode == null) child.kill('SIGKILL'); } catch {} },1500).unref?.();
}

const qwenScript = [
  'import sys,json,base64,io,soundfile as sf',
  'from qwen_tts import Qwen3TTSModel',
  'model=Qwen3TTSModel.from_pretrained(sys.argv[1],device_map="auto")',
  'for line in sys.stdin:',
  '  try:',
  '    req=json.loads(line)',
  '    wavs,sr=model.generate_custom_voice(text=req["text"],language=req["language"],speaker=req.get("speaker","Serena"),instruct=req["instruct"] )',
  '    buf=io.BytesIO(); sf.write(buf,wavs[0],sr,format="WAV")',
  '    print(json.dumps({"id":req["id"],"audio":base64.b64encode(buf.getvalue()).decode()}),flush=True)',
  '  except Exception as error:',
  '    print(json.dumps({"id":req.get("id",0),"error":str(error)}),flush=True)'
].join('\n');

function qwenWorker(executable,model) {
  return jsonLineWorker(qwenWorkers, qwenScript, executable, model, 'Qwen');
}

function jsonLineWorker(pool, script, executable, model, label = 'TTS') {
  const key = executable+'\0'+model;
  let worker = pool.get(key);
  if (worker?.child && !worker.closed && !worker.child.killed) return worker;
  const child = spawn(executable,['-u','-c',script,model],{stdio:['pipe','pipe','pipe'],windowsHide:true});
  worker = {child,key,nextId:1,busy:false,closed:false,queue:[],pending:new Map(),buffer:'',error:''};
  pool.set(key,worker); activeChildren.add(child);
  const fail = error => {
    worker.closed = true;
    if (pool.get(key) === worker) pool.delete(key);
    const message = String(error || worker.error || `${label} process stopped`).slice(-1200);
    for (const item of worker.pending.values()) { clearTimeout(item.timer); item.reject(Error(message)); }
    worker.pending.clear();
    for (const item of worker.queue) { clearTimeout(item.timer); item.reject(Error(message)); }
    worker.queue = []; worker.busy = false;
  };
  const pump = () => {
    if (worker.closed || worker.busy || !worker.queue.length || child.killed) return;
    const item = worker.queue.shift(); worker.busy = true;
    const id = worker.nextId++; worker.pending.set(id,item);
    try { child.stdin.write(JSON.stringify({...item.request,id})+'\n'); }
    catch (error) { fail(error); stopChild(child); }
  };
  child.stdout.on('data',chunk => {
    if (worker.closed) return;
    worker.buffer += String(chunk);
    if (worker.buffer.length > 32*1024*1024) { fail(`${label} response is too large`); stopChild(child); return; }
    const lines = worker.buffer.split('\n'); worker.buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      let response; try { response = JSON.parse(line); } catch { continue; }
      const item = worker.pending.get(response.id); if (!item) continue;
      clearTimeout(item.timer);
      worker.pending.delete(response.id); worker.busy = false;
      response.error ? item.reject(Error(response.error)) : item.resolve(response);
      pump();
    }
  });
  child.stderr.on('data',chunk => { worker.error = (worker.error+String(chunk)).slice(-4000); });
  child.stdin.on('error',error => { fail(error); stopChild(child); });
  child.once('error',error => { activeChildren.delete(child); fail(error); });
  child.once('close',() => { activeChildren.delete(child); fail(worker.error || `${label} process stopped before responding`); });
  worker.request = request => new Promise((resolve,reject) => {
    if (worker.closed) return reject(Error(`${label} process stopped`));
    const timer = setTimeout(() => { fail(`${label} speech generation timed out`); stopChild(child); },300000);
    worker.queue.push({request,resolve,reject,timer}); pump();
  });
  worker.cancel = () => {
    fail('TTS process stopped');
    stopChild(child);
  };
  return worker;
}

const kokoroScript = [
  'import sys,json,base64,io,soundfile as sf',
  'from kokoro import KPipeline',
  'pipelines={}',
  'def get_pipe(lc):',
  '  if lc not in pipelines: pipelines[lc]=KPipeline(lang_code=lc)',
  '  return pipelines[lc]',
  'for line in sys.stdin:',
  '  try:',
  '    req=json.loads(line)',
  '    lc="j" if str(req.get("language","ja")).lower().startswith("ja") else "a"',
  '    pipe=get_pipe(lc)',
  '    voice=req.get("voice") or ("jm_kumo" if lc=="j" and req.get("gender")=="male" else "jf_alpha" if lc=="j" else "am_adam" if req.get("gender")=="male" else "af_heart")',
  '    chunks=[]',
  '    for _,_,audio in pipe(req["text"],voice=voice,speed=float(req.get("speed",1.0))): chunks.append(audio)',
  '    import numpy as np',
  '    wav=np.concatenate(chunks) if len(chunks)>1 else (chunks[0] if chunks else np.zeros(1,dtype=np.float32))',
  '    buf=io.BytesIO(); sf.write(buf,wav,24000,format="WAV")',
  '    print(json.dumps({"id":req["id"],"audio":base64.b64encode(buf.getvalue()).decode()}),flush=True)',
  '  except Exception as error:',
  '    print(json.dumps({"id":req.get("id",0),"error":str(error)}),flush=True)'
].join('\n');

async function kokoroSpeak(executable,model,text,language,style,voiceGender = 'auto') {
  try {
    const speed = style === 'powerful' ? 1.08 : style === 'calm' ? 0.92 : 1.0;
    const result = await jsonLineWorker(kokoroWorkers, kokoroScript, executable, model || 'kokoro', 'Kokoro').request({text,language,speed,gender:voiceGender});
    return {ok:true,audio:result.audio};
  } catch (error) { return {ok:false,error:error.message}; }
}

async function qwenSpeak(executable,model,text,language,instruct,speaker = 'Serena') {
  try {
    const result = await qwenWorker(executable,model).request({text,language,instruct,speaker});
    return {ok:true,audio:result.audio};
  } catch (error) { return {ok:false,error:error.message}; }
}

const providers = Object.freeze({
  native: {
    label: 'OS標準音声', kind: 'native',
    description: '追加ダウンロード不要。まず試すのに最適です。',
    languages: ['ja','en'], docs: ''
  },
  piper: {
    label: 'Piper（ローカル）', kind: 'local',
    description: '軽量・高速・オフライン。対応する音声モデルを別途導入します。',
    languages: ['ja','en'], executableNames: ['piper','piper-tts','piper.exe','piper-tts.exe'],
    modelExtensions: ['.onnx'], minMemoryGB: 4,
    installCommand: 'python -m pip install -U piper-tts',
    docs: 'https://github.com/OHF-Voice/piper1-gpl',
    setup: 'https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md'
  },
  qwen06: {
    label: 'Qwen3-TTS 0.6B（ローカル）', kind: 'local',
    description: '日本語対応。比較的軽量で、感情・話速・抑揚を指示できます。',
    languages: ['ja','en','zh','ko','de','fr','es','it','pt','ru'],
    modelDir: 'Qwen3-TTS-12Hz-0.6B-CustomVoice', minMemoryGB: 8,
    installCommand: 'python -m pip install -U qwen-tts huggingface_hub\nhuggingface-cli download Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice --local-dir "$HOME/models/tts/Qwen3-TTS-12Hz-0.6B-CustomVoice"',
    docs: 'https://github.com/QwenLM/Qwen3-TTS',
    setup: 'https://github.com/QwenLM/Qwen3-TTS#quickstart'
  },
  qwen17: {
    label: 'Qwen3-TTS 1.7B（ローカル）', kind: 'local',
    description: '高品質・高表現力。十分なメモリと処理性能が必要です。',
    languages: ['ja','en','zh','ko','de','fr','es','it','pt','ru'],
    modelDir: 'Qwen3-TTS-12Hz-1.7B-CustomVoice', minMemoryGB: 16,
    installCommand: 'python -m pip install -U qwen-tts huggingface_hub\nhuggingface-cli download Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice --local-dir "$HOME/models/tts/Qwen3-TTS-12Hz-1.7B-CustomVoice"',
    docs: 'https://github.com/QwenLM/Qwen3-TTS',
    setup: 'https://github.com/QwenLM/Qwen3-TTS#quickstart'
  },
  kokoro: {
    label: 'Kokoro（ローカル）', kind: 'local',
    description: '超軽量・高速なニューラル音声合成。日本語と英語に対応しています。',
    languages: ['ja','en'],
    modelDir: 'kokoro', minMemoryGB: 2,
    installCommand: 'python -m pip install -U kokoro soundfile "misaki[ja,en]"',
    docs: 'https://github.com/hexgrad/kokoro',
    setup: 'https://github.com/hexgrad/kokoro#usage'
  },
  voicevox: {
    label: 'VOICEVOX（ローカルAPI）', kind: 'local-api',
    description: 'VOICEVOX アプリを起動した状態でローカル API（127.0.0.1:50021）経由で合成します。',
    languages: ['ja'], endpoint: 'http://127.0.0.1:50021', speakersPath: '/speakers', minMemoryGB: 4,
    docs: 'https://voicevox.hiroshiba.jp/',
    setup: 'https://voicevox.hiroshiba.jp/'
  },
  aivis: {
    label: 'AivisSpeech（ローカルAPI）', kind: 'local-api',
    description: 'AivisSpeech を起動した状態でローカル API（127.0.0.1:10101）経由で自然な日本語を合成します。',
    languages: ['ja'], endpoint: 'http://127.0.0.1:10101', speakersPath: '/speakers', minMemoryGB: 4,
    docs: 'https://aivis-project.com/',
    setup: 'https://aivis-project.com/'
  },
  coeiroink: {
    label: 'COEIROINK（ローカルAPI）', kind: 'local-api',
    description: 'COEIROINK v2 を起動した状態でローカル API（127.0.0.1:50032）経由で合成します。',
    languages: ['ja'], endpoint: 'http://127.0.0.1:50032', speakersPath: '/v1/speakers', minMemoryGB: 4,
    docs: 'https://coeiroink.com/',
    setup: 'https://coeiroink.com/'
  },
  google: {
    label: 'Google Cloud TTS', kind: 'cloud',
    description: 'クラウドで自然な音声を生成します。通信と料金が発生する場合があります。',
    languages: ['ja','en'], docs: 'https://cloud.google.com/text-to-speech/docs', minMemoryGB: 0
  },
  openai: {
    label: 'OpenAI TTS', kind: 'cloud',
    description: 'クラウドで自然な音声を生成します。通信と料金が発生する場合があります。',
    languages: ['ja','en'], docs: 'https://platform.openai.com/docs/guides/text-to-speech', minMemoryGB: 0
  }
});

const executableFile = name => process.platform === 'win32' && !name.endsWith('.exe') ? name + '.exe' : name;
const unique = values => [...new Set(values.filter(Boolean))];
const exists = async file => Boolean(await fs.stat(file).catch(() => null));
const fileExists = async file => Boolean((await fs.stat(file).catch(() => null))?.isFile());

function executableCandidates(name) {
  const entries = String(process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const names = unique([name, executableFile(name)]);
  return unique(entries.flatMap(dir => names.map(item => path.join(dir,item))));
}

async function findExecutable(names) {
  for (const name of names || []) {
    if (path.isAbsolute(name) && await fileExists(name)) return name;
    for (const candidate of executableCandidates(name)) if (await fileExists(candidate)) return candidate;
  }
  return '';
}

function modelRoots(userData) {
  const home = os.homedir();
  return unique([
    path.join(userData || home,'models','tts'),
    path.join(home,'.cache','huggingface','hub'),
    path.join(home,'.cache','huggingface'),
    path.join(home,'Models','tts'),
    path.join(home,'models','tts')
  ]);
}

async function findModel({provider,userData}) {
  if (provider.modelExtensions) {
    for (const root of modelRoots(userData)) {
      const entries = await fs.readdir(root,{withFileTypes:true}).catch(() => []);
      for (const entry of entries) {
        if (entry.isFile() && provider.modelExtensions.some(ext => entry.name.toLowerCase().endsWith(ext))) return path.join(root,entry.name);
        if (!entry.isDirectory()) continue;
        const nested = await fs.readdir(path.join(root,entry.name),{withFileTypes:true}).catch(() => []);
        const model = nested.find(item => item.isFile() && provider.modelExtensions.some(ext => item.name.toLowerCase().endsWith(ext)));
        if (model) return path.join(root,entry.name,model.name);
      }
    }
    return '';
  }
  for (const root of modelRoots(userData)) {
    const direct = path.join(root,provider.modelDir);
    if (await exists(direct)) return direct;
    const entries = await fs.readdir(root,{withFileTypes:true}).catch(() => []);
    const match = entries.find(item => item.isDirectory() && item.name.toLowerCase().includes(provider.modelDir.toLowerCase()));
    if (match) return path.join(root,match.name);
  }
  return '';
}

function diagnoseMachine() {
  const memoryGB = Math.round(os.totalmem() / 1024 / 1024 / 1024 * 10) / 10;
  const cpuCount = os.cpus().length;
  const architecture = process.arch;
  const score = memoryGB >= 16 && cpuCount >= 6 ? 'high' : memoryGB >= 8 && cpuCount >= 4 ? 'medium' : 'low';
  return {platform:process.platform,architecture,memoryGB,cpuCount,score,
    summary: score === 'high' ? '高性能。Qwen3-TTS 1.7Bも候補にできます。' :
      score === 'medium' ? '標準的。Qwen3-TTS 0.6BまたはPiperがおすすめです。' :
        '軽量構成。PiperまたはOS標準音声がおすすめです.'};
}

async function probeLocalApi(provider) {
  try {
    const res = await fetch(provider.endpoint + provider.speakersPath, { signal: AbortSignal.timeout(700) });
    if (!res.ok) return { state: 'not-running', endpoint: provider.endpoint };
    const list = await res.json().catch(() => []);
    return { state: 'ready', endpoint: provider.endpoint, speakerCount: Array.isArray(list) ? list.length : 0 };
  } catch {
    return { state: 'not-running', endpoint: provider.endpoint };
  }
}

async function detect({userData,readCredentials = async () => ({}),configured = {}} = {}) {
  const machine = diagnoseMachine();
  const credentials = await readCredentials().catch(() => ({}));
  const result = {};
  result.native = {state:'ready',source:'system',reason:'OSの音声合成を利用できます。'};
  const apiProbes = [];
  for (const [id,provider] of Object.entries(providers)) {
    if (id === 'native') continue;
    if (provider.kind === 'cloud') {
      const key = id === 'google' ? credentials['tts:google'] : credentials['tts:openai'];
      result[id] = {state:key ? 'ready' : 'setup',source:key ? 'credential-store' : 'not-configured'};
      continue;
    }
    if (provider.kind === 'local-api') {
      apiProbes.push(probeLocalApi(provider).then(info => { result[id] = info; }));
      continue;
    }
    const custom = configured.provider === id ? configured : {};
    const managed = await fs.readFile(path.join(userData,'models','tts',id,'installation.json'),'utf8').then(JSON.parse).catch(() => ({}));
    if (!custom.executable && managed.executable) custom.executable = managed.executable;
    if (!custom.modelPath && managed.modelPath) custom.modelPath = managed.modelPath;
    const executable = await (custom.executable ? (await fileExists(custom.executable) ? custom.executable : '') : findExecutable(provider.executableNames || ['python','python3']));
    const model = custom.modelPath && await exists(custom.modelPath) ? custom.modelPath : await findModel({provider,userData});
    const lowMemory = provider.minMemoryGB && machine.memoryGB < provider.minMemoryGB;
    result[id] = {state:model && executable ? (lowMemory ? 'not-recommended' : 'ready') : model ? 'runtime' : executable ? 'model' : 'not-installed',executable,model,lowMemory};
  }
  await Promise.all(apiProbes);
  return {machine,providers:result,recommended:recommendation({machine,providers:result}),modelRoot:path.join(userData || os.homedir(),'models','tts')};
}

function recommendation({machine = diagnoseMachine(),providers:detected = {}} = {}) {
  if (detected.qwen17?.state === 'ready' && machine.memoryGB >= 16) return 'qwen17';
  if (detected.qwen06?.state === 'ready' && machine.memoryGB >= 8) return 'qwen06';
  if (detected.piper?.state === 'ready') return 'piper';
  if (machine.memoryGB >= 8) return 'qwen06';
  return 'native';
}

function runCommand(command,args) {
  return new Promise(resolve => {
    const child = spawn(command,args,{stdio:['ignore','pipe','pipe'],windowsHide:true});
    activeChildren.add(child);
    let output = '';
    let settled = false;
    const finish = result => { if (settled) return; settled = true; activeChildren.delete(child); resolve(result); };
    child.stdout.on('data',data => { output += String(data).slice(0,2000); });
    child.stderr.on('data',data => { output += String(data).slice(0,2000); });
    child.once('error',() => finish({ok:false,output}));
    const timer = setTimeout(() => { stopChild(child); finish({ok:false,output:output || 'Timed out'}); },120000);
    child.once('close',code => { clearTimeout(timer); finish({ok:code === 0,output}); });
  });
}

async function findPython() {
  const names = process.platform === 'win32'
    ? ['python.exe','python3.exe','py.exe']
    : ['python3.12','python3.11','python3.10','python3','python'];
  const candidates = unique([
    ...names,
    '/opt/homebrew/bin/python3.12','/opt/homebrew/bin/python3.11','/opt/homebrew/bin/python3.10',
    '/usr/local/bin/python3.12','/usr/local/bin/python3.11','/usr/local/bin/python3.10',
    '/usr/bin/python3.12','/usr/bin/python3.11','/usr/bin/python3.10'
  ]);
  for (const candidate of candidates) {
    const executable = path.isAbsolute(candidate) ? candidate : await findExecutable([candidate]);
    if (!executable) continue;
    const result = await runCommand(executable,['-c','import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")']);
    if (!result.ok) continue;
    const match = result.output.match(/\b(3\.(?:10|11|12))\b/);
    if (match) return {path:executable,version:match[1]};
    // The Windows launcher accepts `-3.12` rather than `-c`.
    if (process.platform === 'win32' && /(?:^|[\\/])py(?:\.exe)?$/i.test(executable)) {
      for (const version of ['3.12','3.11','3.10']) {
        const launched = await runCommand(executable,['-'+version,'-c','import sys; print(f"{sys.version_info[0]}.{sys.version_info[1]}")']);
        if (launched.ok && launched.output.includes(version)) return {path:executable,version};
      }
    }
  }
  return null;
}

function pythonSetup() {
  if (process.platform === 'win32') return {
    url:'https://www.python.org/downloads/windows/',
    command:'winget install --id Python.Python.3.12 --exact'
  };
  if (process.platform === 'darwin') return {
    url:'https://www.python.org/downloads/macos/',
    command:'brew install python@3.12'
  };
  return {
    url:'https://www.python.org/downloads/',
    command:'sudo apt update && sudo apt install python3.12 python3.12-venv'
  };
}

async function test({id,executable,model,voiceGender = 'auto',readCredentials = async () => ({})}) {
  if (id === 'native') return {ok:true,message:'OS標準音声を利用できます。'};
  const provider = providers[id];
  if (id === 'google' || id === 'openai' || provider?.kind === 'local-api') {
    const result = await synthesize({id,text:'これは音声ガイドのテストです。',language:'ja',style:'calm',voiceGender,readCredentials});
    return {ok:Boolean(result.ok),message:result.ok ? '音声を生成しました。再生します。' : '音声を生成できませんでした。 '+(result.detail || result.error || ''),mime:result.mime,data:result.data};
  }
  if (!executable || (!model && id !== 'kokoro')) return {ok:false,message:'実行ファイルとモデルの両方が必要です。'};
  const result = await synthesize({id,text:'これは音声ガイドのテストです。',language:'ja',style:'calm',voiceGender,executable,model,readCredentials});
  return {ok:Boolean(result.ok),message:result.ok ? '音声を生成しました。再生します。' : '音声を生成できませんでした。 '+(result.detail || result.error || ''),mime:result.mime,data:result.data};
}

function languageName(code) {
  return ({ja:'Japanese',en:'English',zh:'Chinese',ko:'Korean',de:'German',fr:'French',es:'Spanish',it:'Italian',pt:'Portuguese',ru:'Russian'})[code] || 'Japanese';
}

const PRONUNCIATION_VERSION = 2;
function speechText(text,language = 'ja') {
  if (!/^ja(?:-|$)/i.test(language)) return text;
  // Long phrases precede individual words so anatomical terms retain their
  // intended reading. Keep the original script in cache metadata and the UI.
  const readings = [
    ['腕立て伏せ','うでたてふせ'],['四つ這い','よつばい'],['仰向け','あおむけ'],
    ['足裏全体','あしうらぜんたい'],['足裏','あしうら'],['前足','まえあし'],
    ['下半身','かはんしん'],['上半身','じょうはんしん'],['体幹','たいかん'],
    ['肩甲骨','けんこうこつ'],['骨盤','こつばん'],['対角','たいかく'],
    ['右ひじ','みぎひじ'],['左ひじ','ひだりひじ'],['一直線','いっちょくせん'],
    ['反らさない','そらさない'],['反らさず','そらさず'],['持ち上げ','もちあげ'],
    ['引き締め','ひきしめ'],['反動','はんどう'],['姿勢','しせい'],
    ['呼吸','こきゅう'],['水分','すいぶん'],['休憩','きゅうけい'],
    ['手足','てあし'],['お腹','おなか'],['お尻','おしり'],
    ['肩','かた'],['腰','こし'],['胸','むね'],['床','ゆか'],
    ['（右）','、みぎ'],['（左）','、ひだり'],['開始','かいし'],['終了','しゅうりょう']
  ];
  for (const [word,reading] of readings) text = text.split(word).join(reading);
  return text;
}

function styleInstruction(style = 'auto') {
  return ({bright:'明るく元気に、テンポよく励ますトレーナーの声で話してください。',powerful:'力強く、前向きで、運動を促すトレーナーの声で話してください。',calm:'落ち着いて、安心感のあるゆっくりした声で話してください。',auto:'自然で分かりやすい音声で話してください。'})[style] || '自然で分かりやすい音声で話してください。';
}

function speakerForGender(gender = 'auto') {
  // Qwen3-TTS CustomVoice includes both preset voices in every supported
  // 0.6B/1.7B model. Keep the mapping small and predictable for beginners.
  return gender === 'male' ? 'Ryan' : 'Serena';
}

function speechInstruction(style,language) {
  return styleInstruction(style) + (/^ja(?:-|$)/i.test(language) ? ' 日本語の台本を、そのまま自然に読み上げてください。ひらがなで指定された読み方を守り、説明や言い換えを追加せず、句読点で短く間を取ってください。' : '');
}

async function runToFile(command,args,input,output,timeout = 30000) {
  return new Promise(resolve => {
    const child = spawn(command,args,{stdio:['pipe','ignore','pipe'],windowsHide:true});
    activeChildren.add(child);
    let error = '';
    let settled = false;
    const finish = result => { if (settled) return; settled = true; activeChildren.delete(child); resolve(result); };
    const timer = setTimeout(() => { stopChild(child); finish({ok:false,error:'timeout'}); },timeout);
    child.stderr.on('data',data => { error += String(data).slice(0,4000); });
    child.once('error',err => { clearTimeout(timer); finish({ok:false,error:err.message}); });
    child.once('close',async code => { clearTimeout(timer); finish({ok:code === 0 && await fileExists(output),error}); });
    child.stdin.on('error',() => {});
    child.stdin.end(input);
  });
}

async function synthesizeVoicevoxCompat(endpoint, textValue, style, voiceGender) {
  const speakersRes = await fetch(`${endpoint}/speakers`, { signal: AbortSignal.timeout(5000) });
  if (!speakersRes.ok) return { ok: false, mode: 'native', error: 'local-api-' + speakersRes.status };
  const speakers = await speakersRes.json();
  let speakerId = speakers?.[0]?.styles?.[0]?.id;
  if (voiceGender === 'male' && Array.isArray(speakers)) {
    const male = speakers.find(s => /玄野|青山|剣崎|白上|麒ヶ島|猫使ビビ|ちび式じい/.test(s.name || ''));
    if (male?.styles?.[0]?.id != null) speakerId = male.styles[0].id;
  }
  if (speakerId == null) return { ok: false, mode: 'native', error: 'no-speaker' };
  const queryRes = await fetch(`${endpoint}/audio_query?speaker=${encodeURIComponent(speakerId)}&text=${encodeURIComponent(textValue)}`, {
    method: 'POST', signal: AbortSignal.timeout(10000)
  });
  if (!queryRes.ok) return { ok: false, mode: 'native', error: 'query-' + queryRes.status };
  const query = await queryRes.json();
  query.speedScale = style === 'powerful' ? 1.08 : style === 'calm' ? 0.92 : style === 'bright' ? 1.03 : 1.0;
  const synthRes = await fetch(`${endpoint}/synthesis?speaker=${encodeURIComponent(speakerId)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query), signal: AbortSignal.timeout(30000)
  });
  if (!synthRes.ok) return { ok: false, mode: 'native', error: 'synth-' + synthRes.status };
  return { ok: true, mode: 'audio', mime: 'audio/wav', data: Buffer.from(await synthRes.arrayBuffer()).toString('base64') };
}

async function synthesizeCoeiroink(endpoint, textValue, style) {
  const speakersRes = await fetch(`${endpoint}/v1/speakers`, { signal: AbortSignal.timeout(5000) });
  if (!speakersRes.ok) return { ok: false, mode: 'native', error: 'local-api-' + speakersRes.status };
  const speakers = await speakersRes.json();
  const sp = speakers?.[0];
  const st = sp?.styles?.[0];
  if (!sp?.speakerUuid || st?.styleId == null) return { ok: false, mode: 'native', error: 'no-speaker' };
  const speedScale = style === 'powerful' ? 1.08 : style === 'calm' ? 0.92 : style === 'bright' ? 1.03 : 1.0;
  const synthRes = await fetch(`${endpoint}/v1/synthesis`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      speakerUuid: sp.speakerUuid,
      styleId: st.styleId,
      text: textValue,
      speedScale,
      volumeScale: 1.0,
      pitchScale: 0.0,
      intonationScale: 1.0,
      prePhonemeLength: 0.1,
      postPhonemeLength: 0.1,
      outputSamplingRate: 24000
    }),
    signal: AbortSignal.timeout(30000)
  });
  if (!synthRes.ok) return { ok: false, mode: 'native', error: 'synth-' + synthRes.status };
  return { ok: true, mode: 'audio', mime: 'audio/wav', data: Buffer.from(await synthRes.arrayBuffer()).toString('base64') };
}

async function synthesize({id = 'native',text:input,language = 'ja',style = 'auto',voiceGender = 'auto',executable = '',model = '',readCredentials = async () => ({})} = {}) {
  const textValue = speechText(typeof input === 'string' ? input.trim().slice(0,1000) : '',language);
  if (!textValue) return {ok:false,mode:'native',error:'empty'};
  if (id === 'native') return {ok:true,mode:'native',text:textValue,language,style};
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-tts-'));
  const output = path.join(directory,randomUUID()+'.wav');
  try {
    if (id === 'piper') {
      if (!executable || !model) return {ok:false,mode:'native',error:'not-configured'};
      const args = /python(?:\d+(?:\.\d+)*)?(?:\.exe)?$/i.test(path.basename(executable)) ? ['-c','import importlib.util,runpy; runpy.run_module("piper_tts" if importlib.util.find_spec("piper_tts") else "piper",run_name="__main__")'] : [];
      const result = await runToFile(executable,[...args,'--model',model,'--output_file',output],textValue,output);
      if (!result.ok) return {ok:false,mode:'native',error:result.error || 'piper-failed',detail:result.error?.slice(-1200)};
      return {ok:true,mode:'audio',mime:'audio/wav',data:(await fs.readFile(output)).toString('base64')};
    }
    if (id === 'qwen06' || id === 'qwen17') {
      if (!executable || !model) return {ok:false,mode:'native',error:'not-configured'};
      const result = await qwenSpeak(executable,model,textValue,languageName(language),speechInstruction(style,language),speakerForGender(voiceGender));
      if (!result.ok) return {ok:false,mode:'native',error:'qwen-failed',detail:result.error};
      return {ok:true,mode:'audio',mime:'audio/wav',data:result.audio};
    }
    if (id === 'kokoro') {
      if (!executable) return {ok:false,mode:'native',error:'not-configured'};
      const result = await kokoroSpeak(executable,model,textValue,language,style,voiceGender);
      if (!result.ok) return {ok:false,mode:'native',error:'kokoro-failed',detail:result.error};
      return {ok:true,mode:'audio',mime:'audio/wav',data:result.audio};
    }
    if (id === 'voicevox' || id === 'aivis') {
      try {
        return await synthesizeVoicevoxCompat(providers[id].endpoint, textValue, style, voiceGender);
      } catch (error) {
        return {ok:false,mode:'native',error:'not-running',detail:error.message};
      }
    }
    if (id === 'coeiroink') {
      try {
        return await synthesizeCoeiroink(providers.coeiroink.endpoint, textValue, style);
      } catch (error) {
        return {ok:false,mode:'native',error:'not-running',detail:error.message};
      }
    }
    const credentials = await readCredentials().catch(() => ({}));
    if (id === 'openai') {
      const key = credentials['tts:openai'];
      if (!key) return {ok:false,mode:'native',error:'not-configured'};
      const voice = voiceGender === 'male' ? 'onyx' : voiceGender === 'female' ? 'nova' : 'alloy';
      const response = await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-4o-mini-tts',voice,input:textValue,instructions:speechInstruction(style,language),response_format:'wav'}),signal:AbortSignal.timeout(30000)});
      if (!response.ok) return {ok:false,mode:'native',error:'cloud-'+response.status};
      return {ok:true,mode:'audio',mime:'audio/wav',data:Buffer.from(await response.arrayBuffer()).toString('base64')};
    }
    if (id === 'google') {
      const key = credentials['tts:google'];
      if (!key) return {ok:false,mode:'native',error:'not-configured'};
      const ssmlGender = voiceGender === 'male' ? 'MALE' : voiceGender === 'female' ? 'FEMALE' : 'NEUTRAL';
      const response = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input:{text:textValue},voice:{languageCode:language === 'ja' ? 'ja-JP' : 'en-US',ssmlGender},audioConfig:{audioEncoding:'MP3',speakingRate:style === 'powerful' ? 1.08 : style === 'calm' ? .92 : 1}}),signal:AbortSignal.timeout(30000)});
      if (!response.ok) return {ok:false,mode:'native',error:'cloud-'+response.status};
      const body = await response.json();
      if (typeof body.audioContent !== 'string') return {ok:false,mode:'native',error:'empty-audio'};
      return {ok:true,mode:'audio',mime:'audio/mpeg',data:body.audioContent};
    }
    return {ok:false,mode:'native',error:'provider'};
  } finally {
    await fs.rm(directory,{recursive:true,force:true}).catch(() => {});
  }
}

function cacheKey({id,text,language = 'ja',style = 'auto',voiceGender = 'auto',executable = '',model = ''} = {}) {
  return createHash('sha256').update(JSON.stringify({version:CACHE_VERSION,pronunciation:PRONUNCIATION_VERSION,id,text,language,style,voiceGender,executable,model})).digest('hex');
}
function cacheDirectory(root) { return path.join(root,'models','tts-cache'); }
function cacheFile(root,id,mime = 'audio/wav') { return path.join(cacheDirectory(root),id,mime === 'audio/mpeg' ? 'audio.mp3' : 'audio.wav'); }
async function readCache(root,id) {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const directory = path.join(cacheDirectory(root),id);
  const metadata = await fs.readFile(path.join(directory,'metadata.json'),'utf8').then(JSON.parse).catch(() => null);
  if (!metadata || metadata.version !== CACHE_VERSION) return null;
  const audio = path.join(directory,metadata.mime === 'audio/mpeg' ? 'audio.mp3' : 'audio.wav');
  if (!(await fileExists(audio))) return null;
  return {id,metadata,audio};
}
async function synthesizeCached({root,id = 'native',text,language = 'ja',style = 'auto',voiceGender = 'auto',executable = '',model = '',readCredentials = async () => ({}),force = false} = {}) {
  if (id === 'native' || !root) return synthesize({id,text,language,style,voiceGender,executable,model,readCredentials});
  const key = cacheKey({id,text,language,style,voiceGender,executable,model});
  const cached = force ? null : await readCache(root,key);
  if (cached) return {ok:true,mode:'audio',mime:cached.metadata.mime,data:(await fs.readFile(cached.audio)).toString('base64'),cache:true,cacheId:key};
  if (cacheJobs.has(key)) return cacheJobs.get(key);
  const job = (async () => {
    const result = await synthesize({id,text,language,style,voiceGender,executable,model,readCredentials});
    if (!result.ok || result.mode !== 'audio' || !result.data) return result;
    const mime = result.mime === 'audio/mpeg' ? 'audio/mpeg' : 'audio/wav';
    const directory = path.join(cacheDirectory(root),key);
    await fs.mkdir(directory,{recursive:true});
    await fs.writeFile(cacheFile(root,key,mime),Buffer.from(result.data,'base64'));
    await fs.writeFile(path.join(directory,'metadata.json'),JSON.stringify({version:CACHE_VERSION,id:key,provider:id,text:String(text).slice(0,1000),language,style,voiceGender,mime,createdAt:new Date().toISOString()}));
    return {...result,cache:true,cacheId:key};
  })().finally(() => cacheJobs.delete(key));
  cacheJobs.set(key,job);
  return job;
}
async function listCache(root) {
  const entries = await fs.readdir(cacheDirectory(root),{withFileTypes:true}).catch(() => []);
  const result = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const cached = await readCache(root,entry.name);
    if (!cached) continue;
    const stat = await fs.stat(cached.audio).catch(() => null);
    result.push({...cached.metadata,id:cached.id,size:stat?.size || 0});
  }
  return result.sort((a,b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
async function deleteCache(root,id) {
  if (!/^[a-f0-9]{64}$/.test(id)) return false;
  await fs.rm(path.join(cacheDirectory(root),id),{recursive:true,force:true});
  return true;
}
async function clearCache(root) {
  await fs.rm(cacheDirectory(root),{recursive:true,force:true});
  return true;
}
async function prepareCache({root,id,texts = [],language = 'ja',style = 'auto',voiceGender = 'auto',executable = '',model = '',readCredentials = async () => ({}),onProgress = () => {}} = {}) {
  if (id === 'native' || !Array.isArray(texts) || !texts.length) return {ok:true,created:0,skipped:texts.length};
  let created = 0, skipped = 0;
  const total = Math.min(texts.length,200);
  onProgress({state:'started',completed:0,total});
  for (const text of texts.slice(0,200)) {
    const key = cacheKey({id,text,language,style,voiceGender,executable,model});
    if (await readCache(root,key)) { skipped++; onProgress({state:'progress',completed:created+skipped,total}); continue; }
    const result = await synthesizeCached({root,id,text,language,style,voiceGender,executable,model,readCredentials});
    if (result.ok && result.cache) created++;
    else throw Error(result.detail || result.error || 'Voice generation failed');
    onProgress({state:'progress',completed:created+skipped,total});
  }
  onProgress({state:'complete',completed:total,total,created,skipped});
  return {ok:true,created,skipped};
}

function cancelAll() {
  for (const worker of qwenWorkers.values()) worker.cancel?.();
  for (const worker of kokoroWorkers.values()) worker.cancel?.();
  for (const child of activeChildren) stopChild(child);
  activeChildren.clear();
}

module.exports = {providers,diagnoseMachine,detect,recommendation,test,speechText,synthesize,synthesizeCached,prepareCache,listCache,readCache,deleteCache,clearCache,modelRoots,findExecutable,findPython,pythonSetup,cancelAll};
