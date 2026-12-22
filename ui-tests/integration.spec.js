import {test,expect} from "@playwright/test";
import {openApp,mockApp,holding,trade,button} from "./fixture.js";
import {readFile} from "node:fs/promises";
import pkg from "../package.json" with {type:"json"};

test("password session stays out of storage and logout hides both tabs",async({page,context})=>{
  const first=await mockApp(page,{guest:true,holdings:[holding],transactions:[trade]});
  await page.goto("/");
  await button(page,"Use password instead").click();
  await page.locator('input[type="password"]').fill("fake-password");
  await button(page,"Unlock with password").click();
  await expect(page.getByRole("heading",{name:"Holdings"})).toBeVisible();
  expect(await page.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).not.toContain("fake-password");
  const tab=await context.newPage();
  const second=await openApp(tab,{holdings:[holding],transactions:[trade]});
  await button(tab,"Sign out").click();
  await expect(button(tab,"Use password instead")).toBeVisible();
  await expect(button(page,"Use password instead")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("AAA");
  second.holdings=[];second.transactions=[];second.guest=false;second.account="different";second.context="new";
  await tab.reload();
  await expect(tab.getByRole("heading",{name:"Holdings"})).toBeVisible();
  await expect(tab.locator("body")).not.toContainText("AAA");
  expect([...first.errors,...second.errors]).toEqual([]);
});

test("a missing price including DELL pauses the monthly snapshot",async({page})=>{
  const state=await openApp(page,{holdings:[holding,{...holding,ticker:"DELL",id:"dell",price:null}],
    transactions:[trade,{...trade,id:"second",ticker:"DELL"}]});
  await expect(page.getByText(/Check price or FX · DELL/)).toBeVisible();
  await page.waitForTimeout(5400);
  expect(state.writes.some(w=>w.resource==="networth-history")).toBe(false);
  expect(state.errors).toEqual([]);
});

test("all seven desktop views render, share reads and keep the version visible",async({page})=>{
  await page.setViewportSize({width:1200,height:850});
  const data=await openApp(page,{holdings:[holding],transactions:[trade]});
  await expect(page.getByText("v"+pkg.version,{exact:true})).toBeVisible();
  for(const tab of ["Transactions","Performance","Dividends","Events","Contributions","Planning","Holdings"]){
    await button(page,tab).click();
    await expect(page.getByRole("heading",{name:tab,exact:true})).toBeVisible();
    await page.waitForTimeout(160);
    expect(data.errors).toEqual([]);
  }
  expect(data.calls.filter(p=>p==="/api/transactions").length).toBe(1);
});
test("changing a quantity from the ledger keeps the draft on a conflict",async({page})=>{
  const data=await openApp(page,{holdings:[{...holding,qty:2}],transactions:[trade],conflict:true});
  await expect(page.getByText("Holdings changed on another device.")).toBeVisible();
  data.holdings=[{...holding,qty:2,target:80}];
  await button(page,"Compare with server").click();
  await expect(page.getByText(/Changed on server · AAA/)).toBeVisible();
  data.conflict=false;
  await button(page,"Reapply my changes").click();
  await expect.poll(()=>data.holdings[0].qty).toBe(17);
  expect(data.holdings[0].target).toBe(80);
  expect(data.errors).toEqual([]);
});

test("encrypted restore requires a preview and recovery download",async({page})=>{
  const data=await openApp(page,{holdings:[holding],transactions:[trade]});
  await page.getByText("Encrypted portfolio backup",{exact:true}).click();
  for (const label of ["Backup passphrase","Confirm for export"]) await page.getByLabel(label).fill("sample secret phrase");
  const download=page.waitForEvent("download");
  await button(page,"Download encrypted backup").click();
  const path=await (await download).path();
  const file=await readFile(path);
  expect(file.toString()).not.toContain("demo-holding");
  await page.getByLabel("Encrypted file").setInputFiles({name:"test.json",mimeType:"application/json",buffer:file});
  await page.getByLabel("Backup passphrase").fill("sample secret phrase");
  await button(page,"Preview restore").click();
  await expect(page.getByText("Net buys · USD excl. fees")).toBeVisible();
  await expect(page.getByText("255.00 → 255.00",{exact:true})).toBeVisible();
  await expect(button(page,"Replace account records")).toBeDisabled();
  const recovery=page.waitForEvent("download");
  await button(page,"Download recovery copy").click();
  expect((await recovery).suggestedFilename()).toContain("before-restore");
  await expect(button(page,"Replace account records")).toBeEnabled();
  expect(data.writes.filter(x=>x.resource==="backup")).toHaveLength(0);
  expect(data.errors).toEqual([]);
});

test("dynamic simulation displays budget and BRL without changing orders",async({page})=>{
  const month=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");});
  const data=await openApp(page,{prefs:{strategy:"dynamic"},history:{[month]:{planTotal:1000,planComplete:true}},
    holdings:[{...holding,originalCurrency:"BRL",originalPrice:75}],transactions:[trade]});
  await button(page,"Rebalance").click();
  const preview=page.getByRole("region",{name:"Purchase simulation"});
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Planned buys");
  await expect(preview).toContainText("Above period budget");
  await expect(preview).not.toContainText("-$");
  await expect(preview).toContainText("R$");
  expect(data.writes.filter(x=>x.path==="/api/transactions")).toHaveLength(0);
  expect(data.errors).toEqual([]);
});

test("enlarged text keeps extra contribution actions inside the viewport",async({page})=>{
  await page.setViewportSize({width:320,height:850});
  await openApp(page);
  await button(page,"Contributions").click();
  await expect(page.getByLabel("Extra amount in USD")).toBeVisible();
  await page.addStyleTag({content:"html {font-size:200% !important} input {font-size:28px !important} button {font-size:22px !important}"});
  for(const el of [button(page,"Add"),page.getByLabel("Extra amount in USD"),page.getByLabel("Extra label")]){
    const box=await el.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(320);
  }
});

test("a second administrator can revoke without opening the feed or deleting the portfolio",async({page})=>{
  const state=await openApp(page,{admin:true,feedOwner:false});
  await page.getByText("Manage Users",{exact:true}).click();
  page.once("dialog",dialog=>dialog.accept());
  await button(page,"Revoke").click();
  await expect(button(page,"Erase data")).toBeVisible();
  expect(state.adminAction).toEqual({email:"demo@example.test",action:"revoke"});
  page.once("dialog",dialog=>dialog.accept("other@example.test"));
  await button(page,"Erase data").click();
  await button(page,"Transactions").click();
  await button(page,"Sync & Import").click();
  await expect(page.getByRole("dialog",{name:"Sync & Import"})).toBeVisible();
  await expect(button(page,"Sync")).toHaveCount(0);
  expect(state.adminAction.action).toBe("revoke");
  expect(state.calls).not.toContain("/api/fidelity-pending");
  expect(state.errors).toEqual([]);
});

test("partial transaction data prevents writes even with a valid holdings response",async({page})=>{
  const state=await mockApp(page,{holdings:[holding],incomplete:true});
  await page.goto("/");
  await expect(page.getByText(/Saving is paused/)).toBeVisible();
  await expect(page.getByText("Transactions · The response was incomplete.")).toBeVisible();
  await page.waitForTimeout(1000);
  expect(state.writes).toEqual([]);
  expect(state.errors).toEqual([]);
});

test("a private server error stays hidden and retry can read a legacy repurchase",async({page})=>{
  const state=await mockApp(page,{holdings:[holding],
    transactions:[{...trade,harvestRebuySaleId:"",harvestRebuySaleIds:[]}],
    ledgerFailure:{code:"INCOME",error:"private-value"}});
  await page.goto("/");
  await expect(page.getByText("Transactions · Income history could not be verified. (503)")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("private-value");
  await expect(page.locator("body")).not.toContainText("255.00");
  expect(state.writes).toEqual([]);
  state.ledgerFailure=null;
  await button(page,"Retry").click();
  await expect(page.getByRole("heading",{name:"Holdings",exact:true})).toBeVisible();
  await expect(page.locator("body")).toContainText("255.00");
  expect(state.errors).toEqual([]);
});

test("allocation CSV keeps a dirty draft on Escape until discard is confirmed",async({page})=>{
  const state=await openApp(page,{holdings:[holding],transactions:[trade]});
  const opener=page.getByRole("button",{name:/Import Allocation Targets/i});
  await opener.click();
  const dialog=page.getByRole("dialog",{name:"Import allocation"});
  await expect(dialog).toBeVisible();
  const input=dialog.locator('input[type="file"]');
  await input.setInputFiles({name:"demo.csv",mimeType:"text/csv",buffer:Buffer.from("AAA, 45")});
  await expect(dialog.locator("textarea")).toHaveValue("AAA, 45");
  page.once("dialog",d=>d.dismiss());
  await page.keyboard.press("Escape");
  await expect(dialog.locator("textarea")).toHaveValue("AAA, 45");
  page.once("dialog",d=>d.accept());
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  expect(state.errors).toEqual([]);
});
