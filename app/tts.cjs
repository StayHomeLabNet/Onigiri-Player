'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {randomUUID} = require('node:crypto');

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

async function detect({userData,readCredentials = async () => ({}),configured = {}} = {}) {
  const machine = diagnoseMachine();
  const credentials = await readCredentials().catch(() => ({}));
  const result = {};
  result.native = {state:'ready',source:'system',reason:'OSの音声合成を利用できます。'};
  for (const [id,provider] of Object.entries(providers)) {
    if (id === 'native') continue;
    if (provider.kind === 'cloud') {
      const key = id === 'google' ? credentials['tts:google'] : credentials['tts:openai'];
      result[id] = {state:key ? 'ready' : 'setup',source:key ? 'credential-store' : 'not-configured'};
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
    let output = '';
    child.stdout.on('data',data => { output += String(data).slice(0,2000); });
    child.stderr.on('data',data => { output += String(data).slice(0,2000); });
    child.once('error',() => resolve({ok:false,output}));
    const timer = setTimeout(() => { child.kill(); resolve({ok:false,output:'Timed out'}); },120000);
    child.once('close',code => { clearTimeout(timer); resolve({ok:code === 0,output}); });
    child.once('error',() => clearTimeout(timer));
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

async function test({id,executable,model}) {
  if (id === 'native') return {ok:true,message:'OS標準音声を利用できます。'};
  if (!executable || !model) return {ok:false,message:'実行ファイルとモデルの両方が必要です。'};
  if (id === 'piper') {
    const result = await runCommand(executable,['--help']);
    return {ok:result.ok,message:result.ok ? 'Piperの起動を確認しました。' : 'Piperを起動できませんでした。'};
  }
  const result = await runCommand(executable,['-c','import qwen_tts; print("ok")']);
  return {ok:result.ok,message:result.ok ? 'Qwen3-TTSのPython環境を確認しました。' : 'Qwen3-TTSのPython環境を確認できませんでした。'};
}

function languageName(code) {
  return ({ja:'Japanese',en:'English',zh:'Chinese',ko:'Korean',de:'German',fr:'French',es:'Spanish',it:'Italian',pt:'Portuguese',ru:'Russian'})[code] || 'Japanese';
}

function styleInstruction(style = 'auto') {
  return ({bright:'明るく元気に、テンポよく励ますトレーナーの声で話してください。',powerful:'力強く、前向きで、運動を促すトレーナーの声で話してください。',calm:'落ち着いて、安心感のあるゆっくりした声で話してください。',auto:'自然で分かりやすい音声で話してください。'})[style] || '自然で分かりやすい音声で話してください。';
}

async function runToFile(command,args,input,output,timeout = 30000) {
  return new Promise(resolve => {
    const child = spawn(command,args,{stdio:['pipe','ignore','pipe'],windowsHide:true});
    let error = '';
    const timer = setTimeout(() => { child.kill(); resolve({ok:false,error:'timeout'}); },timeout);
    child.stderr.on('data',data => { error += String(data).slice(0,4000); });
    child.once('error',err => { clearTimeout(timer); resolve({ok:false,error:err.message}); });
    child.once('close',async code => { clearTimeout(timer); resolve({ok:code === 0 && await fileExists(output),error}); });
    child.stdin.on('error',() => {});
    child.stdin.end(input);
  });
}

async function synthesize({id = 'native',text:input,language = 'ja',style = 'auto',executable = '',model = '',readCredentials = async () => ({})} = {}) {
  const textValue = typeof input === 'string' ? input.trim().slice(0,1000) : '';
  if (!textValue) return {ok:false,mode:'native',error:'empty'};
  if (id === 'native') return {ok:true,mode:'native',text:textValue,language,style};
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-tts-'));
  const output = path.join(directory,randomUUID()+'.wav');
  try {
    if (id === 'piper') {
      if (!executable || !model) return {ok:false,mode:'native',error:'not-configured'};
      const args = /python(?:\d+(?:\.\d+)*)?(?:\.exe)?$/i.test(path.basename(executable)) ? ['-c','import importlib.util,runpy; runpy.run_module("piper_tts" if importlib.util.find_spec("piper_tts") else "piper",run_name="__main__")'] : [];
      const result = await runToFile(executable,[...args,'--model',model,'--output_file',output],textValue,output);
      if (!result.ok) return {ok:false,mode:'native',error:result.error || 'piper-failed'};
      return {ok:true,mode:'audio',mime:'audio/wav',data:(await fs.readFile(output)).toString('base64')};
    }
    if (id === 'qwen06' || id === 'qwen17') {
      if (!executable || !model) return {ok:false,mode:'native',error:'not-configured'};
      const script = [
        'import sys, soundfile as sf',
        'from qwen_tts import Qwen3TTSModel',
        'text, model_dir, language, instruct, output = sys.argv[1:]',
        'model = Qwen3TTSModel.from_pretrained(model_dir, device_map="auto")',
        'wavs, sr = model.generate_custom_voice(text=text, language=language, speaker="Serena", instruct=instruct)',
        'sf.write(output, wavs[0], sr)'
      ].join('; ');
      const result = await runCommand(executable,['-c',script,textValue,model,languageName(language),styleInstruction(style),output]);
      if (!result.ok || !await fileExists(output)) return {ok:false,mode:'native',error:'qwen-failed'};
      return {ok:true,mode:'audio',mime:'audio/wav',data:(await fs.readFile(output)).toString('base64')};
    }
    const credentials = await readCredentials().catch(() => ({}));
    if (id === 'openai') {
      const key = credentials['tts:openai'];
      if (!key) return {ok:false,mode:'native',error:'not-configured'};
      const response = await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-4o-mini-tts',voice:'alloy',input:textValue,instructions:styleInstruction(style),response_format:'wav'}),signal:AbortSignal.timeout(30000)});
      if (!response.ok) return {ok:false,mode:'native',error:'cloud-'+response.status};
      return {ok:true,mode:'audio',mime:'audio/wav',data:Buffer.from(await response.arrayBuffer()).toString('base64')};
    }
    if (id === 'google') {
      const key = credentials['tts:google'];
      if (!key) return {ok:false,mode:'native',error:'not-configured'};
      const response = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(key)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({input:{text:textValue},voice:{languageCode:language === 'ja' ? 'ja-JP' : 'en-US',ssmlGender:'NEUTRAL'},audioConfig:{audioEncoding:'MP3',speakingRate:style === 'powerful' ? 1.08 : style === 'calm' ? .92 : 1}}),signal:AbortSignal.timeout(30000)});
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

module.exports = {providers,diagnoseMachine,detect,recommendation,test,synthesize,modelRoots,findExecutable,findPython};
