"use strict";
const fs=require("fs"),path=require("path"),os=require("os");
const APP_NAME="Aura",APP_VERSION="9.5.1";
function dataDir(){const base=process.env.AURA_DATA_DIR||process.env.APPDATA||os.homedir(),p=path.join(base,APP_NAME);if(!fs.existsSync(p))fs.mkdirSync(p,{recursive:true});return p;}
function workspaceDir(){const p=path.join(dataDir(),"workspace");if(!fs.existsSync(p))fs.mkdirSync(p,{recursive:true});return p;}
function loadJson(name,fallback){try{return JSON.parse(fs.readFileSync(path.join(dataDir(),name),"utf8"));}catch(_e){return fallback;}}
function saveJson(name,value){try{fs.writeFileSync(path.join(dataDir(),name),JSON.stringify(value,null,1),"utf8");}catch(_e){}}
module.exports={APP_NAME,APP_VERSION,dataDir,workspaceDir,loadJson,saveJson};
