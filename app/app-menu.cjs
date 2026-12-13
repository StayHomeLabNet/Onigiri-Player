const {translate} = require('./locales.js');

function appMenu(platform,locale,action,{allowDevTools = true} = {}) {
  const t = (ja,en) => translate(locale,en,ja);
  const role = (role,ja,en) => ({role,label:t(ja,en)});
  const separator = {type:'separator'};
  const command = (name,ja,en,accelerator) => ({label:t(ja,en),accelerator,click:() => action(name)});
  const mac = platform === 'darwin';
  return [
    ...(mac ? [{label:'Onigiri Player',submenu:[
      role('about','Onigiri Playerについて','About Onigiri Player'),
      command('settings','設定','Settings','CmdOrCtrl+,'),separator,
      role('services','サービス','Services'),separator,
      role('hide','隠す','Hide'),role('hideOthers','ほかを隠す','Hide Others'),
      role('unhide','すべてを表示','Show All'),separator,role('quit','終了','Quit')
    ]}] : []),
    {label:t('ファイル','File'),submenu:[
      command('open','ファイルを開く','Open files','CmdOrCtrl+O'),
      command('openFolder','フォルダを開く','Open folder','CmdOrCtrl+Shift+O'),
      command('url','URLを開く','Open URL','CmdOrCtrl+L'),
      ...(mac ? [] : [separator,command('settings','設定','Settings','CmdOrCtrl+,')]),
      separator,mac ? role('close','ウインドウを閉じる','Close Window') : role('quit','終了','Quit')
    ]},
    {label:t('編集','Edit'),submenu:[
      role('undo','取り消す','Undo'),role('redo','やり直す','Redo'),separator,
      role('cut','切り取り','Cut'),role('copy','コピー','Copy'),role('paste','貼り付け','Paste'),
      role('delete','削除','Delete'),role('selectAll','すべてを選択','Select All')
    ]},
    {label:t('表示','View'),submenu:[
      role('togglefullscreen','全画面','Fullscreen'),separator,
      role('resetzoom','実際のサイズ','Actual Size'),role('zoomin','拡大','Zoom In'),role('zoomout','縮小','Zoom Out'),
      ...(allowDevTools ? [
        separator,role('reload','再読み込み','Reload'),role('forceReload','強制再読み込み','Force Reload'),
        role('toggleDevTools','開発者ツール','Developer Tools')
      ] : [])
    ]},
    {label:t('ウインドウ','Window'),submenu:[
      role('minimize','最小化','Minimize'),role('zoom','ズーム','Zoom'),
      ...(mac ? [role('front','すべてを手前に表示','Bring All to Front')] : [role('close','ウインドウを閉じる','Close Window')])
    ]},
    {label:t('ヘルプ','Help'),role:'help',submenu:[
      command('manual','オンラインマニュアル','Online Manual'),
      command('shortcuts','キーボードショートカット','Keyboard shortcuts'),
      separator,
      command('updates','アップデートを確認','Check for updates')
    ]}
  ];
}
module.exports = {appMenu};
