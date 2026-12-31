const {execFile,spawn} = require('node:child_process');
const {promisify} = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {randomUUID} = require('node:crypto');
const {parseMetadata,parseGainDb,parseR128GainDb} = require('./metadata-parser.cjs');
const exec = promisify(execFile);
const localInput = ['-protocol_whitelist','file,pipe'];
const httpInput = ['-protocol_whitelist','http,https,tcp,tls,file,pipe'];
const isHttpInput = file => /^https?:\/\//i.test(String(file || ''));
const quiet = ['-nostdin','-hide_banner','-loglevel','error'];
function executable(name, override) {
  if (override) return override;
  return process.platform === 'darwin' ?
    ['/opt/homebrew/bin/','/usr/local/bin/','/opt/local/bin/'].map(prefix => prefix+name).concat(name) : [name];
}
async function run(name, override, args, options = {}) {
  for (const file of [].concat(executable(name,override))) {
    try { return await exec(file,args,{windowsHide:true,maxBuffer:12*1024*1024,...options}); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  throw Error(name + ' is unavailable. Set its full path in Settings.');
}
async function probe(file, config = {}) {
  const inputFlags = isHttpInput(file) ? httpInput : localInput;
  try {
    const {stdout} = await run('ffprobe',config.ffprobe,[
      '-v','error',...inputFlags,'-show_format','-show_streams','-show_chapters','-of','json',file
    ],{timeout:20000});
    const {format,streams,chapters} = JSON.parse(stdout);
    const tags = Object.fromEntries(Object.entries(format?.tags || {}).map(([key,value]) => [key.toLowerCase(),value]));
    const streamTags = Object.fromEntries((streams || []).flatMap(item => Object.entries(item.tags || {})).map(([key,value]) => [key.toLowerCase(),value]));
    const replayGainDb = parseGainDb(tags.replaygain_track_gain ?? streamTags.replaygain_track_gain) ??
      parseR128GainDb(tags.r128_track_gain ?? streamTags.r128_track_gain);
    const track = item => ({
      index:item.index,name:item.tags?.title || item.tags?.language || String(item.index),codec:item.codec_name,
      ...(item.codec_type === 'audio' && Number(item.sample_rate) ? {sampleRate:Number(item.sample_rate)} : {}),
      ...(item.codec_type === 'audio' && Number(item.bits_per_raw_sample || item.bits_per_sample) ? {bitDepth:Number(item.bits_per_raw_sample || item.bits_per_sample)} : {})
    });
    const attached = streams?.find(item => item.disposition?.attached_pic);
    return {
      artist:tags.artist,album:tags.album,title:tags.title,duration:Number(format?.duration) || 0,
      audio:(streams || []).filter(item => item.codec_type === 'audio').map(track),
      subtitles:(streams || []).filter(item => item.codec_type === 'subtitle' && !['hdmv_pgs_subtitle','dvd_subtitle','dvb_subtitle','xsub'].includes(item.codec_name)).map(track),
      chapters:(chapters || []).map(item => ({time:Number(item.start_time),name:item.tags?.title || String(item.id+1)})),
      hasVideo:Boolean(streams?.some(item => item.codec_type === 'video' && !item.disposition?.attached_pic)), artwork:attached?.index,
      ...(replayGainDb != null ? {replayGainDb} : {})
    };
  } catch (error) {
    try {
      return await parseMetadata(file);
    } catch {
      throw error;
    }
  }
}
async function exportClip(file, config = {}, {start, end, output, format = 'mp3'} = {}) {
  const from = Number(start), to = Number(end);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from) throw Error('Invalid A-B range.');
  if (!output) throw Error('Output path is required.');
  const duration = Number((to - from).toFixed(3));
  const args = [...quiet, ...localInput, '-ss', String(from.toFixed(3)), '-i', file, '-t', String(duration)];
  if (format === 'mp4') {
    args.push('-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart');
  } else if (format === 'flac') {
    args.push('-vn','-c:a','flac');
  } else if (format === 'wav') {
    args.push('-vn','-c:a','pcm_s16le');
  } else {
    args.push('-vn','-c:a','libmp3lame','-q:a','2');
  }
  args.push('-y', output);
  await run('ffmpeg', config.ffmpeg, args, {timeout: 300000});
  return {output, duration};
}
async function extract(file, config, stream, artwork = false) {
  if (!Number.isInteger(stream) || stream < 0) throw Error('Invalid track');
  const {stdout} = await run('ffmpeg',config.ffmpeg,[
    ...quiet,...localInput,'-i',file,'-map','0:'+stream,
    ...(artwork ? ['-frames:v','1','-vf','scale=400:400:force_original_aspect_ratio=decrease','-c:v','mjpeg','-f','image2pipe'] : ['-f','webvtt']), 'pipe:1'
  ],{timeout:30000,encoding:artwork ? 'buffer' : 'utf8'});
  return artwork ? 'data:image/jpeg;base64,'+stdout.toString('base64') : stdout;
}
async function transcribe(file, config, language, signal) {
  if (!config.whisperModel) throw Error('Select a whisper.cpp model in Settings.');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-transcript-'));
  try {
    const wav = path.join(dir,'audio.wav'), out = path.join(dir,'transcript');
    await run('ffmpeg',config.ffmpeg,[...quiet,...localInput,'-i',file,'-vn','-ac','1','-ar','16000','-c:a','pcm_s16le',wav],{signal});
    await run('whisper-cli',config.whisper,['-m',config.whisperModel,'-f',wav,'-l',language,'-osrt','-of',out],{signal});
    return await fs.readFile(out+'.srt','utf8');
  } finally {
    await fs.rm(dir,{recursive:true,force:true});
  }
}
async function detectExecutable(name) {
  const command = process.platform === 'win32' ? 'where.exe' : 'which';
  try {
    const {stdout} = await exec(command,[name],{windowsHide:true,timeout:5000,maxBuffer:64*1024});
    return String(stdout).split(/\r?\n/).map(value => value.trim()).find(Boolean) || '';
  } catch { return ''; }
}
async function detectTools(config = {}, {home = os.homedir(), platform = process.platform, find = detectExecutable,
  systemDirectories = platform === 'darwin' ? ['/opt/homebrew/bin','/usr/local/bin','/opt/local/bin'] : [],
  winGetRoots = [process.env.LOCALAPPDATA,process.env.ProgramFiles].filter(Boolean)
    .map(root => path.join(root,'Microsoft','WinGet'))} = {}) {
  const result = {};
  const roots = [path.join(home,'Onigiri-Tools'),home,path.join(home,'Downloads'),path.join(home,'Desktop'),path.join(home,'Documents')];
  // Inspect only immediate download folders; do not crawl the whole home directory.
  for (const item of await fs.readdir(path.join(home,'Downloads'),{withFileTypes:true}).catch(() => [])) {
    if (item.isDirectory() && !item.name.startsWith('.')) roots.push(path.join(home,'Downloads',item.name));
    if (roots.length >= 105) break;
  }
  const winGetBins = [];
  if (platform === 'win32') {
    for (const root of winGetRoots) {
      winGetBins.push(path.join(root,'Links'));
      const packages = path.join(root,'Packages');
      for (const entry of await fs.readdir(packages,{withFileTypes:true}).catch(() => [])) {
        if (!entry.isDirectory() || !/^Gyan\.FFmpeg_/i.test(entry.name)) continue;
        const folder = path.join(packages,entry.name);
        winGetBins.push(path.join(folder,'bin'),folder);
        for (const child of await fs.readdir(folder,{withFileTypes:true}).catch(() => [])) {
          if (child.isDirectory() && /^ffmpeg-/i.test(child.name)) winGetBins.push(path.join(folder,child.name,'bin'));
        }
      }
    }
  }
  for (const [key,name] of [['ffmpeg','ffmpeg'],['ffprobe','ffprobe'],['whisper','whisper-cli']]) {
    if (config[key]) continue;
    let found = await find(name);
    if (!found) {
      const file = name+(platform === 'win32' ? '.exe' : '');
      const candidates = systemDirectories.map(dir => path.join(dir,file));
      if (key !== 'whisper') candidates.push(...winGetBins.map(dir => path.join(dir,file)));
      for (const root of roots) {
        candidates.push(path.join(root,file),path.join(root,'bin',file));
        if (platform === 'win32' && key === 'whisper') {
          candidates.push(path.join(root,'Release',file),path.join(root,'whisper-b5907-x64','Release',file));
        }
        if (key === 'whisper') candidates.push(path.join(root,'whisper.cpp','build','bin',file),path.join(root,'build','bin',file),path.join(root,'whisper-bin-x64',file),path.join(root,'whisper-bin-x64','bin',file));
      }
      for (const candidate of candidates) {
        if ((await fs.stat(candidate).catch(() => null))?.isFile()) { found = candidate; break; }
      }
    }
    if (found) result[key] = found;
  }
  if (!config.whisperModel) {
    for (const root of roots) {
      for (const candidate of [path.join(root,'ggml-base.bin'),path.join(root,'models','ggml-base.bin'),path.join(root,'whisper.cpp','models','ggml-base.bin')]) {
        if ((await fs.stat(candidate).catch(() => null))?.isFile()) { result.whisperModel = candidate; break; }
      }
      if (result.whisperModel) break;
    }
  }
  return result;
}
async function toolStatus(config = {}) {
  const status = {};
  for (const [key,name] of [['ffmpeg','ffmpeg'],['ffprobe','ffprobe'],['whisper','whisper-cli']]) {
    let file = config[key];
    if (!file) {
      file = await detectExecutable(name);
      if (!file && process.platform === 'darwin') {
        for (const candidate of executable(name)) {
          if (candidate === name) continue;
          if ((await fs.stat(candidate).catch(() => null))?.isFile()) { file = candidate; break; }
        }
      }
    }
    if (!file) { status[key] = 'missing'; continue; }
    try {
      await exec(file,[key === 'whisper' ? '--help' : '-version'],{windowsHide:true,timeout:5000,maxBuffer:1024*1024});
      status[key] = config[key] ? 'ready' : 'path';
    } catch (error) {
      status[key] = 'error';
    }
  }
  status.whisperModel = !config.whisperModel ? 'missing' :
    (await fs.stat(config.whisperModel).catch(() => null))?.isFile() ? 'file' : 'error';
  return status;
}
function createConverter(directory, configuration) {
  const jobs = new Map(), completed = new Map();
  const maximum = 2, cacheSize = 6;
  async function prepare(file, stream, signal) {
    signal.throwIfAborted();
    const config = configuration();
    if (!config.convert) throw Object.assign(Error('Conversion disabled on host'),{status:503});
    const remoteHttp = isHttpInput(file);
    const source = remoteHttp ? {size:0,mtimeMs:0} : await fs.stat(file);
    const inputFlags = remoteHttp ? httpInput : localInput;
    const lossless = Boolean(config.losslessConvert);
    const audioOnly = lossless && /\.(flac|wav|aiff?|alac|m4a|mp3|aac|ogg|opus|wma|dsf|dff|wv|ape|mka)(\?|$)/i.test(file);
    const key = JSON.stringify([file,source.size,source.mtimeMs,stream,lossless]);
    if (completed.has(key)) {
      const output = completed.get(key);
      completed.delete(key); completed.set(key,output);
      return output;
    }
    let job = jobs.get(key);
    if (!job) {
      if (jobs.size >= maximum) throw Object.assign(Error('Host is busy converting media'),{status:429});
      const abort = new AbortController(), output = path.join(directory,randomUUID()+(audioOnly ? '.flac' : '.mp4'));
      job = {abort,clients:0};
      jobs.set(key,job);
      const args = audioOnly
        ? [...quiet,...inputFlags,'-i',file,'-vn','-map',stream === null ? '0:a:0?' : '0:'+stream,'-c:a','flac','-compression_level','5',output]
        : [...quiet,...inputFlags,'-i',file,'-map','0:V:0?','-map',stream === null ? '0:a:0?' : '0:'+stream,
           '-vf',"scale='min(1280,iw)':-2",'-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p',
           '-c:a','aac','-b:a',lossless ? '320k' : '160k','-movflags','+faststart','-fs','1073741824',output];
      job.promise = run('ffmpeg',config.ffmpeg,args,{timeout:900000,signal:abort.signal}).then(async () => {
        completed.set(key,output);
        if (completed.size > cacheSize) {
          const [oldKey,oldPath] = completed.entries().next().value;
          completed.delete(oldKey);
          await fs.rm(oldPath,{force:true}).catch(() => {});
        }
        return output;
      }).catch(async error => {
        await fs.rm(output,{force:true}).catch(() => {});
        throw error;
      }).finally(() => jobs.delete(key));
    }
    job.clients++;
    return new Promise((resolve,reject) => {
      const cancel = () => {
        if (job.clients === 1) job.abort.abort();
        reject(signal.reason);
      };
      signal.addEventListener('abort',cancel,{once:true});
      if (signal.aborted) cancel();
      job.promise.then(resolve,reject).finally(() => signal.removeEventListener('abort',cancel));
    }).finally(() => job.clients--);
  }
  return {prepare, abort:() => jobs.forEach(job => job.abort.abort())};
}
module.exports = {probe,extract,transcribe,exportClip,detectTools,toolStatus,createConverter};
