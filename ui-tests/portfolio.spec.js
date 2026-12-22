import {test,expect} from "@playwright/test";
import {openApp,mockApp,holding,trade,button} from "./fixture.js";

for(const width of [320,375,430]){
  test("mobile navigation and Add fit at "+width,async({page})=>{
    await page.setViewportSize({width,height:820});
    const state=await openApp(page,{holdings:[holding],transactions:[trade]});
    const fits=async()=>{
      const size=await page.evaluate(()=>document.documentElement.scrollWidth);
      expect(size).toBeLessThanOrEqual(width);
    };
    await fits();
    const tabs=page.getByRole("navigation",{name:"Portfolio"}).getByRole("button");
    await expect(tabs).toHaveCount(5);
    expect(await tabs.evaluateAll(items=>items.every(item=>item.scrollWidth<=item.clientWidth))).toBe(true);
    await button(page,"Dividends").click();
    await expect(page.getByRole("heading",{name:"Dividends",exact:true})).toBeVisible();
    await button(page,"Contributions").click();
    await expect(page.getByLabel("Extra amount in USD")).toBeVisible();
    await fits();
    const add=button(page,"Add");
    await expect(add).toBeVisible();
    const box=await add.boundingBox();
    expect(box.x+box.width).toBeLessThanOrEqual(width);
    await button(page,"More").click();
    await button(page,"Planning").click();
    await expect(page.getByText("Monthly close",{exact:true})).toBeVisible();
    await fits();
    expect(state.errors).toEqual([]);
  });
}
test("compact trades and keyboard focus stay private",async({page})=>{
  const state=await openApp(page,{holdings:[holding],transactions:[trade]});
  await button(page,"Transactions").click();
  await expect(page.getByText("2026-03-16").first()).toBeVisible();
  await expect(page.getByText("1 result · Net purchases")).toBeVisible();
  await expect(page.getByText("$255.00",{exact:false}).first()).toBeVisible();
  const opener=button(page,"Sync & Import");
  await opener.click();
  const dialog=page.getByRole("dialog",{name:"Sync & Import"});
  await expect(dialog).toBeVisible();
  for(const key of ["Tab","Shift+Tab","Shift+Tab","Tab"]){
    await page.keyboard.press(key);
    expect(await dialog.evaluate(d=>d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await button(page,"Hide values and quantities").click();
  await expect(page.locator("body")).not.toContainText("255.00");
  expect(state.calls.filter(p=>p==="/api/transactions").length).toBe(1);
  expect(state.errors).toEqual([]);
});
test("offline, lost access and another account never inherit unowned positions",async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem("holdings",JSON.stringify([{ticker:"OLD",id:"unowned123"}]));
    localStorage.setItem("auth",JSON.stringify({password:"obsolete"}));
    localStorage.setItem("alertLog:p:obsolete","[]");
  });
  const state=await mockApp(page,{offline:true});
  await page.goto("/");
  await expect(page.getByText(/Saving is paused/)).toBeVisible();
  await expect(page.getByText(/Holdings · Request interrupted/)).toBeVisible();
  state.offline=false;
  state.refused=true;
  await button(page,"Retry").click();
  await expect(page.getByRole("heading",{name:"Holdings"})).toHaveCount(0);
  state.refused=false;
  state.account="other";
  await page.reload();
  await expect(page.getByRole("heading",{name:"Holdings"})).toBeVisible();
  await expect(page.locator("body")).not.toContainText("OLD");
  expect(await page.evaluate(()=>localStorage.getItem("auth")||localStorage.getItem("alertLog:p:obsolete"))).toBeNull();
  await page.waitForTimeout(900);
  expect(state.writes.filter(x=>x.path==="/api/holdings")).toEqual([]);
  expect(state.errors).toEqual([]);
});
test("monthly close keeps a residual separate from external flows",async({page})=>{
  const state=await openApp(page);
  await button(page,"More").click(); await button(page,"Planning").click();
  for (const [label,value] of [["Opening balance","10000"],["Observed closing balance","11000"],["Price change","130"],["Currency change","0"],["Other fees","10"],["Amount in USD","800"]])
    await page.getByLabel(label,{exact:false}).first().fill(value);
  await button(page,"Add movement").click();
  await page.getByRole("combobox",{name:"Movement"}).selectOption("transfer");
  await page.getByLabel("Amount in USD").fill("1000");
  await button(page,"Add movement").click();
  await expect(page.getByText("$80.00")).toBeVisible();
  await button(page,"Save plan").click();
  await expect(page.getByText("Plan saved.")).toBeVisible();
  expect(state.plan.months[Object.keys(state.plan.months)[0]].flows).toHaveLength(2);
  expect(state.errors).toEqual([]);
});


test("net quantities require a ticker filter and the three actions share a row",async({page})=>{
  await page.setViewportSize({width:320,height:760});
  const state=await openApp(page,{holdings:[holding],transactions:[trade,{...trade,ticker:"BBB",id:"second"}]});
  await button(page,"Transactions").click();
  const actions=page.locator(".transaction-actions button");
  await expect(actions).toHaveCount(3);
  expect(await actions.evaluateAll(items=>items.every(item=>item.offsetTop===items[0].offsetTop &&
    item.getBoundingClientRect().right<=innerWidth && item.scrollWidth<=item.clientWidth))).toBe(true);
  await expect(button(page,"Sync & Import")).toHaveClass(/primary/);
  await expect(page.getByText(/Net quantit/)).toHaveCount(0);
  await button(page,"Net purchases information").click();
  await expect(page.getByRole("dialog")).toContainText("Purchases minus sales");
  await page.keyboard.press("Escape");
  await button(page,"Sort and filter by Ticker").click();
  await page.getByText("BBB",{exact:true}).last().click();
  await expect(page.getByText(/Net quantity · AAA/)).toBeVisible();
  expect(state.errors).toEqual([]);
});

test("net receipts change the SPY spread and wide KPIs fit on phones",async({page})=>{
  const dates=["2026-03-16","2026-03-17"];
  const state=await openApp(page,{holdings:[holding],transactions:[trade],
    performance:{dates,portfolio:[0,130],spy:[0,20],portfolioUSD:[100000,230000],dailyFactors:[1,2.3],
      meta:{coverage:{total:1,priced:["AAA"],missing:[],carried:[]}}},
    dividends:{events:[{date:dates[1],ticker:"AAA",assetClass:"Stocks",incomeType:"dividend",totalReceived:25000}],
      foreignTax:[{date:dates[1],ticker:"AAA",assetClass:"Stocks",incomeType:"tax",totalReceived:-1000}]}});
  await button(page,"Performance").click();
  await button(page,"MAX").click();
  await button(page,"Compare vs SPY").click();
  const spread=page.locator(".kpi-card").filter({hasText:"Difference (pp)"}).locator(".kpi-value");
  await expect(spread).toHaveText("+110.00");
  await button(page,"Include net income").click();
  await expect(spread).toHaveText("+134.00");
  await expect(page.getByText("$24,000.00",{exact:true})).toBeVisible();
  await expect(page.getByText("Return with net income vs SPY price",{exact:true})).toBeVisible();
  for (const width of [320,375,390,430,480,820,1150]) {
    await page.setViewportSize({width,height:840});
    expect(await page.locator(".kpi-value").evaluateAll(items=>items.every(el=>
      el.scrollWidth<=el.clientWidth && el.getBoundingClientRect().height < parseFloat(getComputedStyle(el).lineHeight)*1.5))).toBe(true);
  }
  await button(page,"Compare vs SPY").click();
  await expect(button(page,"Include net income")).toHaveAttribute("aria-pressed","true");
  await button(page,"Compare vs SPY").click();
  await expect(spread).toHaveText("+134.00");
  expect(state.errors).toEqual([]);
});
