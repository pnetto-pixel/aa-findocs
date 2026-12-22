const utf8=new TextEncoder();
const options={format:"portfolio-v1",cipher:"AES-GCM",kdf:"PBKDF2-SHA256",iterations:600000};
function encode(data) {
  const bytes=new Uint8Array(data);
  let text="";
  for(let i=0;i<bytes.length;i+=8192) text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text);
}
const decode=str=>Uint8Array.from(atob(str),x=>x.charCodeAt(0));
async function keyFor(password,salt) {
  if(typeof password!=="string" || password.length<12) throw Error("Use at least 12 characters.");
  const material=await crypto.subtle.importKey("raw",utf8.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:options.iterations,hash:"SHA-256"},
    material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}

export async function sealBackup(backup,password) {
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const key=await keyFor(password,salt);
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,utf8.encode(JSON.stringify(backup)));
  return JSON.stringify({...options,salt:encode(salt),iv:encode(iv),data:encode(bytes)});
}

export async function openBackup(text,password) {
  if (text.length>5400000) throw Error("File too large.");
  const file=JSON.parse(text);
  if (!Object.entries(options).every(([k,v])=>file[k]===v)) throw Error("Unknown backup format.");
  const salt=decode(file.salt),iv=decode(file.iv);
  if (salt.length!==16 || iv.length!==12) throw Error("Invalid file.");
  const key=await keyFor(password,salt);
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv},key,decode(file.data));
  return JSON.parse(new TextDecoder().decode(bytes));
}
