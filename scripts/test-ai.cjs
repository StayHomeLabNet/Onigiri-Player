const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {createAI,discoverAI,listAIModels,keyFlags,keyChanges,cliEnvironment} = require('../app/ai.cjs');

test('Google Cloud ADC sends Gemini and Claude to their correct project endpoints', async () => {
  for (const [provider,location,url,result] of [
    ['vertex_gemini','us-central1','https://us-central1-aiplatform.googleapis.com/v1/projects/test-project/locations/us-central1/publishers/google/models/gemini-2.5-flash:generateContent', {candidates:[{finishReason:'STOP',content:{parts:[{text:'{"connected":true}'}]}}]}],
    ['vertex_claude','global','https://aiplatform.googleapis.com/v1/projects/test-project/locations/global/publishers/anthropic/models/claude-sonnet-4-5:rawPredict',{stop_reason:'end_turn',content:[{type:'text',text:'{"connected":true}'}]}]
  ]) {
    const ai = createAI({configuration:() => ({ai:{provider,profiles:{[provider]:{project:'test-project',location}}}}),
      readCredentials:async () => ({}),tokenProvider:async () => 'fake-token',fetcher:async (actual,request) => {
        assert.equal(actual,url); assert.equal(request.headers.Authorization,'Bearer fake-token');
        assert.equal(request.headers['x-goog-user-project'],'test-project');
        if (provider === 'vertex_claude') assert.equal(JSON.parse(request.body).anthropic_version,'vertex-2023-10-16');
        return response(result);
      }});
    assert.deepEqual(await ai.generate('cloud-test','test',{}),{ok:true,value:{connected:true}});
    ai.close();
  }
});

test('Google Cloud rejects an invalid project before obtaining credentials', async () => {
  const ai = createAI({configuration:() => ({ai:{provider:'vertex_gemini'}}),readCredentials:async () => ({}),
    tokenProvider:async () => { throw Error('must not run'); }});
  assert.deepEqual(await ai.generate('bad-project','test',{}),{ok:false,code:'cloudProject'});
  ai.close();
});

test('Google Cloud model picker lists publisher Gemini models with ADC', async () => {
  const models = await listAIModels('vertex_gemini',{
    configuration:() => ({ai:{profiles:{vertex_gemini:{project:'test-project',location:'global'}}}}),
    tokenProvider:async () => 'fake-token',
    fetcher:async (url,request) => {
      assert.equal(url,'https://aiplatform.googleapis.com/v1beta1/publishers/google/models?pageSize=100');
      assert.equal(request.headers.Authorization,'Bearer fake-token');
      assert.equal(request.headers['x-goog-user-project'],'test-project');
      return response({publisherModels:[{name:'publishers/google/models/gemini-2.5-flash'},
        {name:'publishers/google/models/embedding-001'},{name:'publishers/google/models/gemini-2.5-flash-lite'}]});
    }
  });
  assert.deepEqual(models,{models:['gemini-2.5-flash','gemini-2.5-flash-lite'],source:'live'});
});

test('Agent Platform express uses its own API key and Google endpoint', async () => {
  const ai = createAI({configuration:() => ({ai:{provider:'vertex'}}),
    readCredentials:async () => ({'ai:vertex':'vertex-test-key','ai:gemini':'different-key'}),
    fetcher:async (url,request) => {
      assert.equal(url,'https://aiplatform.googleapis.com/v1/publishers/google/models/gemini-2.5-flash:generateContent');
      assert.equal(request.headers['x-goog-api-key'],'vertex-test-key');
      assert.equal(JSON.parse(request.body).generationConfig.responseMimeType,'application/json');
      return response({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"connected":true}'}]}}]});
    }});
  assert.deepEqual(await ai.generate('vertex-test','test',{}),{ok:true,value:{connected:true}});
  ai.close();
});

test('local OpenAI-compatible providers discover models and send structured requests', async () => {
  const catalog = await listAIModels('lmstudio',{
    configuration:() => ({ai:{profiles:{lmstudio:{endpoint:'http://127.0.0.1:1234/v1'}}}}),
    fetcher:async (url,request) => {
      assert.equal(url,'http://127.0.0.1:1234/v1/models');
      assert.equal(request.headers.Authorization,undefined);
      return response({data:[{id:'qwen2.5-7b-instruct'},{id:'embedding-model'}]});
    }
  });
  assert.deepEqual(catalog,{models:['qwen2.5-7b-instruct','embedding-model'],source:'live'});
  const ai = createAI({configuration:() => ({ai:{provider:'lmstudio',profiles:{lmstudio:{model:'qwen2.5-7b-instruct',endpoint:'http://127.0.0.1:1234/v1'}}}}),
    readCredentials:async () => ({}),fetcher:async (url,request) => {
      assert.equal(url,'http://127.0.0.1:1234/v1/chat/completions');
      const body = JSON.parse(request.body);
      assert.equal(body.model,'qwen2.5-7b-instruct');
      assert.equal(body.response_format.type,'json_object');
      return response({choices:[{message:{content:'{"connected":true}'}}]});
    }});
  assert.deepEqual(await ai.generate('local-test','test',{}),{ok:true,value:{connected:true}});
  ai.close();
});

test('local provider rejects external endpoints before contacting them', async () => {
  for (const endpoint of ['https://example.invalid/v1','http://192.168.1.50:1234/v1','http://127.0.0.1@example.invalid/v1']) {
    const configuration = () => ({ai:{provider:'lmstudio',profiles:{lmstudio:{endpoint}}}});
    const readCredentials = async () => ({});
    let requests = 0;
    const fetcher = async () => { requests++; throw Error('Unexpected network request'); };
    const ai = createAI({configuration,readCredentials,fetcher});
    assert.deepEqual(await ai.generate('local-test','test',{}),{ok:false,code:'localEndpoint'});
    assert.equal((await listAIModels('lmstudio',{configuration,fetcher})).code,'localEndpoint');
    await discoverAI({configuration,readCredentials,fetcher:async (url,options) => {
      if (url === 'http://127.0.0.1:11434/api/tags' || url === 'http://127.0.0.1:8080/v1/models' ||
          url === 'http://127.0.0.1:1234/v1/models') return response({});
      return fetcher(url,options);
    },find:async () => null});
    assert.equal(requests,0);
  }
});

test('Gemini failures expose an HTTP status without provider text or credentials', async () => {
  for (const [httpStatus,code] of [[400,'model'],[401,'auth'],[402,'quota'],[403,'auth'],[404,'model'],[429,'quota'],[503,'unavailable']]) {
    const ai = createAI({configuration:() => ({ai:{provider:'gemini'}}),
      readCredentials:async () => ({'ai:gemini':'private-test-key'}),
      fetcher:async () => new Response('private-test-key provider details',{status:httpStatus})});
    assert.deepEqual(await ai.generate('http-test','test',{}),{ok:false,code,httpStatus});
    ai.close();
  }
});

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
  assert.deepEqual(limited,{ok:false,code:'quota',httpStatus:429});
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
  assert.deepEqual(keyFlags({'ai:openai':'one','ai:gemini':'two'}),{openai:true,anthropic:false,gemini:true,vertex:false});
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
