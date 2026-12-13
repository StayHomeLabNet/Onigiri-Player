'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const {spawn} = require('node:child_process');

// Commands and model identifiers are owned by the application, never shell input.
function createInstaller({root,progress = () => {},spawnProcess = spawn}) {
  let child, cancelled = false, busy = false;
  const run = (exe,args,stage) => new Promise((resolve,reject) => {
    if (cancelled) return reject(Error('導入を中止しました。'));
    progress({stage});
    child = spawnProcess(exe,args,{windowsHide:true,stdio:['ignore','pipe','pipe'],env:{...process.env,HF_HUB_DISABLE_PROGRESS_BARS:'0'}});
    let tail = '';
    const receive = chunk => { tail = (tail+chunk.toString()).slice(-4000); progress({stage,detail:tail}); };
    child.stdout.on('data',receive); child.stderr.on('data',receive);
    const timer = setTimeout(() => child?.kill(),30*60*1000);
    child.once('error',error => { clearTimeout(timer); reject(error); });
    child.once('close',code => { clearTimeout(timer); child = null; code === 0 && !cancelled ? resolve() : reject(Error(cancelled ? '導入を中止しました。' : stage+'に失敗しました。\n'+tail)); });
  });
  async function install(id,python) {
    if (!['piper','qwen06','qwen17','kokoro'].includes(id)) throw Error('Unknown TTS provider');
    if (busy) throw Error('別のTTSを導入中です。');
    if (typeof python !== 'string' || python.length > 4096 || !path.isAbsolute(python)) throw Error('Python 3.10～3.12の実行ファイルを選択してください。');
    busy = true; cancelled = false;
    try {
      const base = path.join(root,id), env = path.join(base,'runtime');
      await fs.mkdir(base,{recursive:true});
      await run(python,['-c','import sys; assert (3,10) <= sys.version_info[:2] <= (3,12), "Python 3.10-3.12 required"'],'Pythonの確認');
      await run(python,['-m','venv',env],'専用実行環境の作成');
      const executable = path.join(env,process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
      await run(executable,['-m','pip','install','--upgrade','pip'],'インストーラーの準備');
      const packages = id === 'piper' ? ['piper-tts[ja]'] : id === 'kokoro' ? ['kokoro','soundfile','misaki[ja,en]'] : ['qwen-tts','huggingface_hub'];
      await run(executable,['-m','pip','install',...packages],'音声エンジンの導入');
      let model;
      if (id === 'piper') {
        const voice = 'ja_JP-hi_fi_captain-medium';
        // Resolve the installed package's supported module name across Piper releases.
        const script = 'import importlib.util,runpy,sys; name="piper_tts.download_voices" if importlib.util.find_spec("piper_tts") else "piper.download_voices"; sys.argv=[name]+sys.argv[1:]; runpy.run_module(name,run_name="__main__")';
        await run(executable,['-c',script,voice,'--data-dir',base],'日本語音声モデルのダウンロード');
        model = path.join(base,voice+'.onnx');
      } else if (id === 'kokoro') {
        model = path.join(base,'kokoro');
        await fs.mkdir(model,{recursive:true});
      } else {
        const name = `Qwen3-TTS-12Hz-${id === 'qwen06' ? '0.6B' : '1.7B'}-CustomVoice`;
        model = path.join(base,name);
        await run(executable,['-c','from huggingface_hub import snapshot_download; import sys; snapshot_download(repo_id=sys.argv[1],local_dir=sys.argv[2])','Qwen/'+name,model],'音声モデルのダウンロード');
      }
      await fs.access(model);
      const result = {provider:id,executable,modelPath:model,managed:true};
      await fs.writeFile(path.join(base,'installation.json'),JSON.stringify(result),{mode:0o600});
      progress({stage:'導入完了'});
      return result;
    } finally { busy = false; }
  }
  return {install,cancel() { cancelled = true; child?.kill(); }};
}
module.exports = {createInstaller};
