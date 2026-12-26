import {test,expect} from "@playwright/test";
import {openApp,mockApp,holding,trade,button} from "./fixture.js";
import {sealBackup} from "../src/lib/backupFile.js";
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
  await expect(page.getByText(/Check prices or FX for DELL/)).toBeVisible();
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

test("Dividends shows imported credits without trades and identifies partial history", async ({page}) => {
  const credit = {ticker:"TFLO",date:"2025-12-24",kind:"dividend",amount:34.42};
  const result = await openApp(page, {
    bondIncome:[credit],
    dividends:{
      events:[{...credit,incomeType:"dividend",totalReceived:34.42,assetClass:"Bonds",source:"fidelity"}],
      meta:{historyUnavailableTickers:1,coverage:{failed:["VT"],unknown:[],awaiting:[],
        unconfirmed:[{ticker:"TSM",exDate:"2026-03-17",amountPerShare:.8,qty:10}]}},
    },
  });
  await button(page,"Dividends").click();
  await expect(page.getByText("Dividend history may be incomplete.")).toBeVisible();
  const help=page.getByRole("button",{name:"Dividend coverage information"});
  await help.click();
  await expect(page.getByText("TSM · ex-date 2026-03-17 · about $8.00")).toBeVisible();
  await expect(page.getByText(/^VT\. Saved payments/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(help).toBeFocused();
  await expect(page.getByText("$34",{exact:true}).first()).toBeVisible();
  await expect(page.getByText(/\d{4} complete/i)).toHaveCount(0);
  expect(result.errors).toEqual([]);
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

test("one restore control previews full JSON, older holdings and encrypted files",async({page})=>{
  const data=await openApp(page,{holdings:[holding],transactions:[trade]});
  await button(page,"Portfolio backup").click();
  await expect(page.locator(".backup input[type=password]")).toHaveCount(0);
  await expect(page.getByText(/Unencrypted JSON/)).toBeVisible();
  const download=page.waitForEvent("download");
  await button(page,"Download").click();
  const file=await readFile(await (await download).path());
  const backup=JSON.parse(file);
  expect(backup.records.holdings.holdings[0].id).toBe(holding.id);
  const choose=async buffer=>{
    const selected=page.waitForEvent("filechooser");
    await button(page,"Restore").click();
    await (await selected).setFiles({name:"test.json",mimeType:"application/json",buffer});
  };
  await choose(file);
  await expect(page.getByText("Net buys · USD excl. fees")).toBeVisible();
  await expect(page.getByText("255.00 → 255.00",{exact:true})).toBeVisible();
  await expect(button(page,"Replace account records")).toHaveCount(0);
  const recovery=page.waitForEvent("download");
  await button(page,"Save recovery copy").click();
  expect((await recovery).suggestedFilename()).toContain("before-restore");
  await expect(button(page,"Replace account records")).toBeEnabled();
  await choose(Buffer.from(JSON.stringify({...backup,accountId:"other"})));
  await expect(page.getByText(/different account/)).toBeVisible();
  await expect(button(page,"Replace account records")).toHaveCount(0);
  await choose(Buffer.from(JSON.stringify({holdings:[holding]})));
  await expect(page.getByText(/Only positions will be replaced/)).toBeVisible();
  await choose(Buffer.from(JSON.stringify({schemaVersion:2,holdings:[holding]})));
  await expect(page.getByText(/Unrecognized portfolio file/)).toBeVisible();
  const old=await sealBackup(backup,"old demo password");
  await choose(Buffer.from(old));
  await page.getByLabel(/original passphrase/).fill("old demo password");
  await button(page,"Preview file").click();
  await expect(page.getByText("Net buys · USD excl. fees")).toBeVisible();
  expect(data.writes.filter(x=>x.resource==="backup")).toHaveLength(0);
  expect(data.errors).toEqual([]);
});

test("dynamic orders stay available without simulation or shortcuts",async({page})=>{
  const month=await page.evaluate(()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");});
  const data=await openApp(page,{prefs:{strategy:"dynamic"},history:{[month]:{planTotal:1000,planComplete:true}},
    holdings:[{...holding,originalCurrency:"BRL",originalPrice:75}],transactions:[trade]});
  await expect(button(page,"This period")).toHaveCount(0);
  await expect(button(page,"Rebalance")).toHaveCount(0);
  await button(page,"Rebalance Suggestion").click();
  await expect(page.locator("#rebalance").getByLabel("Details for AAA")).toBeVisible();
  await expect(page.getByRole("region",{name:"Purchase simulation"})).toHaveCount(0);
  await expect(page.locator("#rebalance")).not.toContainText("Planned buys");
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

test("income preview excludes old approvals, protects ambiguous payments and explains sale review",async({page})=>{
  const income={id:"earlier",ticker:"AAA",date:trade.date,kind:"dividend",amount:12,simplefinId:"paid"};
  const current={...income,id:"repeated",accountId:"demo"};
  const sale={...trade,side:"sell",id:"sale",fee:0.05};
  const state=await openApp(page,{admin:true,holdings:[holding],transactions:[trade,sale],bondIncome:[income],
    queue:{revision:"queue",dismissedUnmapped:[],bondHoldings:[],bondBindings:{},
      bondIncome:[current,{...current,id:"uncertain",simplefinId:"similar"},{...current,id:"next",simplefinId:"next",amount:13}],
      unmapped:[{simplefinId:"review",date:sale.date,description:"YOU SOLD EXAMPLE (AAA) (Cash)",amount:245,reason:"Check the fee",reviewTradeId:"sale"}]}});
  await button(page,"Transactions").click();
  await button(page,"Sync & Import").click();
  const dialog=page.getByRole("dialog",{name:"Sync & Import"});
  await expect(dialog.getByText("2 pending",{exact:true})).toBeVisible();
  await expect(dialog.getByText(/Check similar AAA dividend in history/)).toBeVisible();
  await expect(dialog.getByText(/Saved AAA sell/)).toContainText("Fee $0.05");
  await button(page,"Approve 1 of 2").click();
  await expect.poll(()=>state.writes.find(w=>w.path==="/api/transactions")?.body.bondIncome.map(e=>e.id))
    .toEqual(["earlier","next"]);
  expect(state.errors).toEqual([]);
});

test("SimpleFin buy and sell review hides legacy notes and keeps personal notes",async({page})=>{
  const saved={...trade,notes:"Personal note"};
  const buy={...trade,id:"feed-buy",ticker:"BBB",source:"simplefin",simplefinId:"buy",
    notes:"Old SimpleFin buy note",rawFields:{"extra.shares":17}};
  const sale={...buy,id:"feed-sell",side:"sell",simplefinId:"sell",notes:"Old SimpleFin sell note"};
  const state=await openApp(page,{admin:true,holdings:[holding],transactions:[saved],
    queue:{revision:"queue",dismissedUnmapped:[],bondHoldings:[],bondBindings:{},transactions:[buy,sale]}});
  await button(page,"Transactions").click();
  await button(page,"Sync & Import").click();
  const table=page.getByRole("table",{name:"Staged Fidelity trades"});
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader",{name:"Notes"})).toHaveCount(0);
  await table.getByRole("cell",{name:"BBB",exact:true}).first().click();
  await expect(table.getByText("extra.shares")).toBeVisible();
  await expect(table).not.toContainText("Old SimpleFin");
  await button(page,"Approve 2 of 2").click();
  await expect.poll(()=>state.writes.find(w=>w.path==="/api/transactions")?.body.transactions.map(({id,notes})=>[id,notes]))
    .toEqual([[trade.id,"Personal note"],["feed-buy",""],["feed-sell",""]]);
  expect(state.errors).toEqual([]);
});
