// Optional maintenance step. The regular Node build reads the checked-in WASM.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const target='wasm32-unknown-unknown';
const cache=path.resolve(process.env.CARGO_HOME||path.join(os.homedir(),'.cargo'));
const output=path.resolve(process.env.CARGO_TARGET_DIR||path.join(__dirname,'target'));
const flags=[
  '-C','link-arg=--max-memory=536870912',
  '--remap-path-prefix='+cache+'=/cargo',
  '--remap-path-prefix='+__dirname+'=/heic'
];
execFileSync('cargo',['build','--release','--locked','--target',target,'--target-dir',output],{
  cwd:__dirname,stdio:'inherit',env:{...process.env,CARGO_ENCODED_RUSTFLAGS:flags.join('\x1f')}
});
const binary=fs.readFileSync(path.join(output,target,'release','pm_heic.wasm'));
if(binary.includes(os.homedir())||binary.includes(cache)||binary.includes(__dirname)){
  throw Error('Build path found in decoder');
}
fs.writeFileSync(path.join(__dirname,'decoder.wasm'),binary);
