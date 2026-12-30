'use strict';
const fs = require('node:fs');
const path = require('node:path');
const [home,out] = process.argv.slice(2);
const xml = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const exec = ['/opt/homebrew/bin/node','/usr/local/bin/node'].find(file=>{
  try {return fs.realpathSync(file)===fs.realpathSync(process.execPath);} catch {return false;}
}) || process.execPath;
fs.writeFileSync(out, [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
  '<plist version="1.0"><dict>',
  '<key>Label</key><string>local.goosefilm.mac</string>',
  '<key>ProgramArguments</key><array>',
  '<string>'+xml(exec)+'</string>',
  '<string>'+xml(path.join(home,'index.js'))+'</string></array>',
  '<key>WorkingDirectory</key><string>'+xml(home)+'</string>',
  '<key>EnvironmentVariables</key><dict><key>PORT</key><string>17000</string>',
  '<key>NODE_ENV</key><string>production</string>',
  ...(process.env.GOOSE_ADDON_ID ? ['<key>GOOSE_ADDON_ID</key><string>'+xml(process.env.GOOSE_ADDON_ID)+'</string>'] : []),
  '</dict>',
  '<key>RunAtLoad</key><true/>',
  '<key>KeepAlive</key><true/>',
  '<key>ThrottleInterval</key><integer>10</integer>',
  '<key>ProcessType</key><string>Background</string>',
  '</dict></plist>',''
].join('\n'), {flag:'wx',mode:0o600});
