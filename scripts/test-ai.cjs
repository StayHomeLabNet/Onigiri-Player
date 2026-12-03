const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {createAI,discoverAI,listAIModels,keyFlags,keyChanges,cliEnvironment} = require('../app/ai.cjs');

test('model picker loads live API and local catalogs without sending keys to the renderer', async () => {
  const openai = await listAIModels('openai',{
    readCredentials:async () => ({'ai:openai':'private-openai'}),
    fetcher:async (url,request) => {
      assert.equal(url,'https://api.openai.com/v1/models');
      assert.equal(request.headers.Authorization,'Bearer private-openai');
      assert.equal(request.redirect,'error');
      return response({data:[{id:'gpt-6-luna'},{id:'gpt-6-luna'},{id:'../bad'}]});
    }
  });
  assert.deepEqual(openai,{models:['gpt-6-luna'],source:'live'});
  let pages = 0;
  const anthropic = await listAIModels('anthropic',{
    readCredentials:async () => ({'ai:anthropic':'private-claude'}),
    fetcher:async (url,request) => {
      assert.equal(request.headers['x-api-key'],'private-claude');
      pages++;
      assert.equal(url,pages === 1 ? 'https://api.anthropic.com/v1/models' :
        'https://api.anthropic.com/v1/models?after_id=next');
      return response(pages === 1 ? {data:[{id:'claude-sonnet',lifecycle:'active'},
        {id:'retired',lifecycle:'retired'}],has_more:true,last_id:'next'} :
        {data:[{id:'claude-haiku',capabilities:{structured_outputs:{supported:true}}}],has_more:false});
    }
  });
  assert.deepEqual(anthropic,{models:['claude-sonnet','claude-haiku'],source:'live'});
  const gemini = await listAIModels('gemini',{
    readCredentials:async () => ({'ai:gemini':'private-gemini'}),
    fetcher:async (url,request) => {
      assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100');
      assert.equal(request.headers['x-goog-api-key'],'private-gemini');
      return response({models:[{name:'models/gemini-3.1-flash-lite',supportedGenerationMethods:['generateContent']},
        {name:'models/embedding-1',supportedGenerationMethods:['embedContent']}]});
    }
  });
  assert.deepEqual(gemini,{models:['gemini-3.1-flash-lite'],source:'live'});
  const ollama = await listAIModels('ollama',{
    fetcher:async url => { assert.equal(url,'http://127.0.0.1:11434/api/tags');
      return response({models:[{name:'qwen3:4b'},{name:'cloud:cloud'}]}); }
  });
  assert.deepEqual(ollama,{models:['qwen3:4b'],source:'live'});
  const cache = await listAIModels('codex',{
    stat:async () => ({size:200}),
    readFile:async () => JSON.stringify({models:[{slug:'gpt-6-sol',visibility:'list'},
      {slug:'hidden',visibility:'hide'}]})
  });
  assert.deepEqual(cache,{models:['gpt-6-sol'],source:'cache'});
  const agy = await listAIModels('antigravity',{
    configuration:() => ({ai:{profiles:{antigravity:{executable:'/custom/agy'}}}}),
    find:async (binary,override) => { assert.equal(binary,'agy'); assert.equal(override,'/custom/agy'); return override; },
    run:async (_exe,args) => { assert.deepEqual(args,['models']); return {stdout:'gemini-4-hydrogen-medium\tGemini 4 Hydrogen\nclaude-sonnet-5-5-medium    Claude Sonnet\n',stderr:''}; }
  });
  assert.deepEqual(agy,{models:['gemini-4-hydrogen-medium','claude-sonnet-5-5-medium'],source:'live'});
  assert.deepEqual(await listAIModels('claude'),{models:['sonnet','opus','haiku'],source:'suggested'});
  assert.deepEqual(await listAIModels('openai',{readCredentials:async () => ({})}),
    {models:[],source:'unavailable',code:'key'});
  assert.doesNotMatch(JSON.stringify({openai,anthropic,gemini,ollama,cache,agy}),/private-/);
});

test('connection discovery reports actionable status without exposing credentials or CLI output', async () => {
  const found = [];
  const status = await discoverAI({
    configuration:() => ({ai:{profiles:{}}}),
    readCredentials:async () => ({'ai:openai':'secret-value'}),
    fetcher:async url => {
      assert.equal(url,'http://127.0.0.1:11434/api/tags');
      return response({models:[{name:'qwen3:4b'},{name:'cloud:cloud'}]});
    },
    find:async binary => { found.push(binary); return '/usr/local/bin/'+binary; },
    run:async (_file,args) => ({stdout:args[0] === 'login' ? 'Logged in using ChatGPT' :
      '{"loggedIn":false,"authMethod":"api_key"}',stderr:'token secret-value'})
  });
  assert.deepEqual(found.sort(),['agy','claude','codex']);
  assert.deepEqual(status.ollama,{state:'ready',models:['qwen3:4b']});
  assert.equal(status.codex.state,'ready');
  assert.equal(status.claude.state,'auth');
  assert.equal(status.antigravity.state,'installed');
  assert.equal(status.openai.state,'ready');
  assert.equal(status.anthropic.state,'key');
  assert.doesNotMatch(JSON.stringify(status),/secret-value|api_key/);
});

const call = (options,task = 'test',input = {}) =>
  createAI({configuration:() => ({}),readCredentials:async () => ({}),...options}).generate('test-request',task,input);
const settings = (provider,model = '') => () => ({ai:{provider,profiles:{[provider]:{model}}}});
const response = data => new Response(JSON.stringify(data));
const success = {connected:true};

test('all API routes send structured requests to the correct host using their own key', async () => {
  const cases = [
    {
      provider:'openai',url:'https://api.openai.com/v1/responses',keyHeader:'Authorization',keyPrefix:'Bearer ',
      reply:{status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(success)}]}]},
      schema:body => body.text.format.schema
    },
    {
      provider:'anthropic',url:'https://api.anthropic.com/v1/messages',keyHeader:'x-api-key',keyPrefix:'',
      reply:{stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(success)}]},
      schema:body => body.output_config.format.schema
    },
    {
      provider:'gemini',url:'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
      keyHeader:'x-goog-api-key',keyPrefix:'',
      reply:{candidates:[{finishReason:'STOP',content:{parts:[{thought:true,text:'ignore'},{text:JSON.stringify(success)}]}}]},
      schema:body => body.generationConfig.responseJsonSchema
    }
  ];
  for (const entry of cases) {
    const result = await call({
      configuration:settings(entry.provider),
      readCredentials:async () => ({['ai:'+entry.provider]:'synthetic-key',key:'youtube-key'}),
      fetcher:async (url,request) => {
        assert.equal(url,entry.url);
        assert.equal(request.headers[entry.keyHeader],entry.keyPrefix+'synthetic-key');
        assert.equal(request.redirect,'error');
        assert.equal(JSON.parse(request.body).store,entry.provider === 'openai' ? false : undefined);
        assert.equal(entry.schema(JSON.parse(request.body)).additionalProperties,false);
        assert.doesNotMatch(request.body,/synthetic-key|youtube-key/);
        return response(entry.reply);
      }
    });
    assert.deepEqual(result,{ok:true,value:success},entry.provider);
  }
});

test('Ollama keeps previous settings and providers only receive opted-in data', async () => {
  const result = await call({
    configuration:() => ({ollama:'test-model:4b'}),
    fetcher:async (url,request) => {
      assert.equal(url,'http://127.0.0.1:11434/api/chat');
      const payload = JSON.parse(request.body);
      const input = JSON.parse(payload.messages[1].content);
      assert.equal(payload.model,'test-model:4b');
      assert.equal(input.candidates[0].name,'Public track name');
      assert.equal(Object.hasOwn(input.candidates[0],'path'),false);
      assert.equal(Object.hasOwn(input,'audio'),false);
      return response({message:{content:JSON.stringify({
        query:'',message:'Ready',maxMinutes:12,tracks:[
          {id:'made-up',reason:'No'}, {id:'one',reason:'Matches'}, {id:'one',reason:'Duplicate'}
        ]
      })}});
    }
  },'playlist',{request:'pick a track',audio:'do not share',candidates:[{id:'one',name:'Public track name',path:'/private/music'}]});
  assert.deepEqual(result,{ok:true,value:{query:'',message:'Ready',maxMinutes:12,tracks:[{id:'one',reason:'Matches'}]}});
});

test('CLI providers use their documented output formats and do not read API keys', async () => {
  const raw = JSON.stringify(success);
  const clauses = [
    ['codex','codex',async (args,{directory,input}) => {
      if (args[0] === 'login') return {stdout:'Logged in using ChatGPT',stderr:''};
      assert.equal(args[0],'exec');
      assert.ok(args.includes('--ignore-user-config') && args.includes('--ephemeral') && args.includes('read-only'));
      assert.ok(args.includes('shell_tool') && args.includes('web_search="disabled"'));
      assert.ok(args.includes('forced_login_method="chatgpt"'));
      assert.match(input,/Onigiri Player/);
      await fs.writeFile(args[args.indexOf('--output-last-message')+1],raw);
      assert.ok((await fs.readdir(directory)).includes('schema.json'));
      return {stdout:'',stderr:''};
    }],
    ['claude','claude',async (args,{input}) => {
      if (args[0] === 'auth') return {stdout:'{"loggedIn":true,"authMethod":"claude.ai"}',stderr:''};
      assert.equal(args[0],'-p');
      assert.equal(args[args.indexOf('--tools')+1],'');
      assert.ok(args.includes('--safe-mode') && args.includes('--strict-mcp-config') && args.includes('--no-session-persistence'));
      assert.match(input,/Onigiri Player/);
      return {stdout:JSON.stringify({structured_output:success}),stderr:''};
    }],
    ['antigravity','agy',async (args,{input}) => {
      assert.ok(args.includes('--input-format') && args.includes('stream-json'));
      assert.equal(JSON.parse(input).event,'user');
      assert.match(JSON.parse(input).message.content,/Onigiri Player/);
      const config = JSON.parse(await fs.readFile(args[args.indexOf('--settings')+1],'utf8'));
      assert.equal(config.useG1Credits,false);
      assert.equal(config.toolPermission,'strict');
      assert.ok(config.permissions.deny.includes('command(*)'));
      return {stdout:'{"event":"init"}\n'+JSON.stringify({event:'result',result:{status:'SUCCESS',structured_output:success}})+'\n',stderr:''};
    }]
  ];
  for (const [provider,binary,run] of clauses) {
    const result = await call({
      configuration:settings(provider),run:(_exe,args,options) => run(args,options),
      find:async found => { assert.equal(found,binary); return found; },
      readCredentials:() => assert.fail('CLI must not read stored API keys'),
      fetcher:() => assert.fail('CLI must not make direct API requests')
    });
    assert.deepEqual(result,{ok:true,value:success},provider);
  }
});

test('account modes do not fall through to API billing, and rate limits are reported', async () => {
  for (const provider of ['codex','claude']) {
    let calls = 0;
    const result = await call({
      configuration:settings(provider),find:async binary => binary,
      run:async () => { calls++; return {stdout:provider === 'codex' ? 'Logged in using an API key' :
        '{"loggedIn":true,"authMethod":"api_key"}',stderr:''}; }
    });
    assert.deepEqual(result,{ok:false,code:'auth'});
    assert.equal(calls,1);
  }
  let calls = 0;
  const limited = await call({
    configuration:settings('openai'),readCredentials:async () => ({'ai:openai':'sample'}),
    fetcher:async () => { calls++; return new Response('secret provider error', {status:429}); }
  });
  assert.deepEqual(limited,{ok:false,code:'quota'});
  assert.equal(calls,1);
  assert.deepEqual(cliEnvironment({PATH:'/bin',CODEX_HOME:'/auth',OPENAI_API_KEY:'secret',GEMINI_API_KEY:'secret',CLAUDE_CODE_OAUTH_TOKEN:'secret'}),
    {PATH:'/bin',CODEX_HOME:'/auth'});
});

test('requests can be canceled and secret keys are kept separate by API provider', async () => {
  const ai = createAI({
    configuration:settings('anthropic'),readCredentials:async () => ({'ai:anthropic':'sample'}),
    fetcher:(_url,{signal}) => new Promise((_,reject) => signal.addEventListener('abort',() => reject(signal.reason)))
  });
  const pending = ai.generate('cancel-me','test',{});
  ai.cancel('cancel-me');
  assert.deepEqual(await pending,{ok:false,code:'cancelled'});
  assert.deepEqual(keyChanges('anthropic',' one '),{'ai:anthropic':'one'});
  assert.deepEqual(keyChanges('gemini',''),{'ai:gemini':undefined});
  assert.throws(() => keyChanges('claude','illegal'));
  assert.throws(() => keyChanges('openai','with space'));
  assert.deepEqual(keyFlags({'ai:openai':'one','ai:gemini':'two'}),{openai:true,anthropic:false,gemini:true});
});

test('summarize and translate tasks validate indices and sanitize output', async () => {
  const wrap = payload => JSON.stringify({status:'completed',output:[{type:'message',role:'assistant',content:[{type:'output_text',text:JSON.stringify(payload)}]}]});
  const aiSum = createAI({
    configuration:settings('openai'),readCredentials:async () => ({'ai:openai':'sample'}),
    fetcher:async () => new Response(wrap({summary:'Short summary',chapters:[{index:0,title:'Intro'},{index:99,title:'Invalid'},{index:0,title:'Dup'}]}),{status:200})
  });
  const sum = await aiSum.generate('sum-1','summarize',{language:'ja',cues:[{index:0,text:'Hello'}]});
  assert.deepEqual(sum,{ok:true,value:{summary:'Short summary',chapters:[{index:0,title:'Intro'}]}});

  const aiTr = createAI({
    configuration:settings('openai'),readCredentials:async () => ({'ai:openai':'sample'}),
    fetcher:async () => new Response(wrap({translations:[{index:0,text:'こんにちは'},{index:5,text:'Bad'}]}),{status:200})
  });
  const trResult = await aiTr.generate('tr-1','translate',{targetLanguage:'ja',cues:[{index:0,text:'Hello'}]});
  assert.deepEqual(trResult,{ok:true,value:{translations:[{index:0,text:'こんにちは'}]}});
});
