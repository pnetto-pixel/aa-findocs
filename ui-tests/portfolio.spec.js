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
    const dimensions = await page.locator(".account-tools > button, .account-sync").evaluateAll(items =>
      items.map(item => [item.clientWidth, item.clientHeight, item.querySelector("svg").getBoundingClientRect().width]));
    expect(dimensions.every(size=>size.every((value,i)=>value===dimensions[0][i]))).toBe(true);
    const tabs=page.getByRole("navigation",{name:"Portfolio"}).getByRole("button");
    await expect(tabs).toHaveCount(6);
    expect(await tabs.evaluateAll(items=>items.map(item=>item.getAttribute("aria-label"))))
      .toEqual(["Holdings","Dividends","Performance","Transactions","Contributions","More"]);
    await expect(page.locator("header button[aria-label=More]")).toHaveCount(0);
    const overflowingTabs = () => tabs.evaluateAll(items => items
      .filter(item => item.scrollWidth > item.clientWidth)
      .map(item => ({ label: item.getAttribute("aria-label"), width: item.clientWidth, content: item.scrollWidth })));
    expect(await overflowingTabs()).toEqual([]);
    const fallback = await page.addStyleTag({content:".mobile-nav button {font-family: system-ui, sans-serif}"});
    expect(await overflowingTabs()).toEqual([]);
    await fallback.evaluate(style => style.remove());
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
  const tickerFilter=page.getByRole("dialog",{name:"Ticker",exact:true});
  await expect(tickerFilter.getByRole("checkbox",{name:"BBB",exact:true})).toHaveCount(0);
  await tickerFilter.getByRole("button",{name:/Stocks/}).click();
  await tickerFilter.getByRole("checkbox",{name:"BBB",exact:true}).uncheck();
  await expect(page.getByText(/Net quantity · AAA/)).toBeVisible();
  expect(state.errors).toEqual([]);
});

test("net receipts change the SPY spread and wide KPIs fit on phones",async({page})=>{
  const dates=["2026-03-16","2026-03-17"];
  const state=await openApp(page,{holdings:[holding],transactions:[trade],
    performance:{dates,portfolio:[0,130],spy:[0,20],portfolioUSD:[100000,230000],dailyFactors:[1,2.3],
      meta:{coverage:{total:2,priced:["AAA"],missing:["BBB"],carried:[]}}},
    dividends:{meta:{payDatesWarm:false},events:[{date:dates[1],ticker:"AAA",assetClass:"Stocks",incomeType:"dividend",totalReceived:25000}],
      foreignTax:[{date:dates[1],ticker:"AAA",assetClass:"Stocks",incomeType:"tax",totalReceived:-1000}]}});
  await button(page,"Performance").click();
  const coverage=page.getByText(/Missing price or FX on some dates/);
  await expect(coverage).toHaveCount(0);
  await button(page,"Performance coverage information").click();
  await expect(coverage).toContainText("BBB");
  await expect(page.getByRole("dialog").getByText("Income data partial.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(coverage).toHaveCount(0);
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


test("whole ticker classes can be excluded and restored from a collapsed filter",async({page})=>{
  const trades=[trade,{...trade,id:"second",ticker:"BBB"},{...trade,id:"third",ticker:"CCC",assetClass:"Real Estate"}];
  const state=await openApp(page,{holdings:[holding],transactions:trades});
  await button(page,"Transactions").click();
  await button(page,"Sort and filter by Ticker").click();
  const filter=page.getByRole("dialog",{name:"Ticker",exact:true});
  const stocks=filter.getByRole("checkbox",{name:"All tickers in Stocks"});
  await expect(stocks).toBeChecked();
  await expect(filter.getByRole("button",{name:/Stocks/})).toHaveAttribute("aria-expanded","false");
  await stocks.uncheck();
  await expect(page.getByText(/Net quantity · CCC/)).toBeVisible();
  await filter.getByRole("checkbox",{name:"All tickers in Real Estate"}).uncheck();
  await expect(page.getByText("0 results · Net purchases")).toBeVisible();
  await stocks.check();
  await expect(page.getByText("2 results · Net purchases")).toBeVisible();
  await filter.getByRole("button",{name:"Select all"}).click();
  await expect(page.getByText("3 results · Net purchases")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(filter).toHaveCount(0);
  expect(state.errors).toEqual([]);
});

test("Holdings shows the day change in dollars and colors Delta by side",async({page})=>{
  const rows=[["AAA","Stocks",60],["BBB","Bonds",20],["CCC","Alternative",20]];
  const state=await openApp(page,{
    holdings:rows.map(([ticker,assetClass,target],i)=>({...holding,id:"h"+i,ticker,assetClass,target,qty:100,price:15,previousClose:14})),
    transactions:rows.map(([ticker,assetClass],i)=>({...trade,id:"t"+i,ticker,assetClass,qty:100})),
  });
  const day=page.getByLabel("Day change in dollars");
  await expect(day).toHaveText("+$300.00 (+7.14%)");
  const red="rgb(232, 140, 140)",green="rgb(125, 211, 164)";
  await expect(page.getByText("-26.67",{exact:true}).first()).toHaveCSS("color",green);
  await expect(page.getByText("+13.33",{exact:true}).first()).toHaveCSS("color",red);
  await button(page,"Day change information").click();
  await expect(page.getByRole("dialog",{name:"Day change"})).toContainText("previous close");
  await page.keyboard.press("Escape");
  await page.getByRole("button",{name:/hide/i}).first().click();
  await expect(day).toHaveText("$ •••• (+7.14%)");
  expect(state.errors).toEqual([]);
});

test("phone text is readable, small controls take nearby taps and fonts are local",async({page})=>{
  const state=await openApp(page,{holdings:[holding],transactions:[trade]});
  const tooSmall=()=>page.evaluate(()=>[...document.querySelectorAll("body *")].filter(e=>
    e.offsetParent&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&parseFloat(getComputedStyle(e).fontSize)<11).map(e=>e.textContent));
  for(const view of ["Holdings","Dividends","Performance","Transactions","Contributions"]){
    await button(page,view).click();
    await page.waitForTimeout(300);
    expect(await tooSmall()).toEqual([]);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  }
  await button(page,"Transactions").click();
  const box=page.getByRole("checkbox",{name:"Select AAA 2026-03-16"});
  const r=await box.boundingBox();
  await page.mouse.click(r.x+r.width/2,r.y-10);
  await expect(box).toBeChecked();
  const info=button(page,"Net purchases information");
  const i=await info.boundingBox();
  await page.mouse.click(i.x+i.width/2,i.y-6);
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.evaluate(async()=>{
    await document.fonts.ready;
    return ["Fraunces","Manrope","JetBrains Mono"].map(f=>[...document.fonts].some(x=>x.family.replace(/["']/g,"")===f&&x.status==="loaded"));
  })).toEqual([true,true,true]);
  expect(state.errors).toEqual([]);
});
test("floating phone bars keep every control, follow the scroll and return focus",async({page})=>{
  await page.setViewportSize({width:390,height:700});
  const state=await openApp(page,{holdings:[holding],transactions:[trade]});
  const tools=page.locator(".account-tools");
  for(const name of ["Refresh all","Hide values and quantities","Sign out"]) await expect(button(page,name)).toBeVisible();
  await expect(tools.locator("[title^=Alerts], [title$=alert], [title$=alerts]")).toBeVisible();
  await expect(tools.locator(".account-sync")).toBeVisible();
  await expect(tools.locator(".app-version")).toBeVisible();
  await expect(page.getByText(/^(Saved|Synced)/)).toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,400));
  await expect(page.locator(".top-bar")).toHaveCSS("opacity","1");
  expect((await tools.boundingBox()).y).toBeLessThan(20);
  const more=button(page,"More");
  await more.click();
  const menu=page.getByRole("dialog",{name:"More"});
  await expect(menu.getByRole("button")).toHaveText(["Events","Planning"]);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
  const from=await button(page,"Holdings").boundingBox(),to=await button(page,"Performance").boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);
  await page.mouse.down();
  await page.mouse.move(to.x+to.width/2,to.y+to.height/2,{steps:6});
  await page.mouse.up();
  await expect(page.getByRole("heading",{name:"Performance",exact:true})).toBeVisible();
  expect(state.errors).toEqual([]);
});
test("Holdings surfaces are rounded on phones only and keep every asset detail",async({page})=>{
  const radius=async locator=>locator.evaluate(e=>getComputedStyle(e).borderTopLeftRadius);
  await page.setViewportSize({width:390,height:820});
  const state=await openApp(page,{holdings:[holding],transactions:[trade]});
  const total=page.getByRole("region",{name:"Total Value"});
  expect(await radius(total)).toBe("24px");
  const map=button(page,"Portfolio Map");
  await map.click();
  await expect(map).toHaveAttribute("aria-expanded","true");
  await expect(map).toHaveCSS("border-bottom-left-radius","0px");
  await page.getByRole("button",{name:/^Holdings/}).filter({hasText:"1"}).click();
  await page.getByRole("button",{name:"AAA",exact:true}).click();
  const detail=page.locator(".app-shell .inset").filter({hasText:"Refresh price"});
  for(const text of ["Actual","Target","Delta","Position","Class","Refresh price","Lots","Gain / Loss"])
    await expect(detail.getByText(text,{exact:false}).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({width:1280,height:820});
  expect(await radius(total)).toBe("4px");
  expect(await radius(detail)).toBe("2px");
  expect(state.errors).toEqual([]);
});
test("every phone view uses rounded cards and glass popups, and desktop keeps square ones",async({page})=>{
  const round=()=>page.evaluate(()=>[...document.querySelectorAll(".surface,.surface-head,.panel")].filter(e=>e.offsetParent)
    .map(e=>getComputedStyle(e).borderTopLeftRadius));
  const open=async view=>{
    if(["Events","Planning"].includes(view)) await button(page,"More").click();
    await button(page,view).click();
    await expect(page.getByRole("heading",{name:view,exact:true})).toBeVisible();
  };
  await page.setViewportSize({width:390,height:820});
  const state=await openApp(page,{holdings:[{...holding,previousClose:14}],transactions:[trade]});
  await button(page,"Day change information").click();
  await expect(page.locator(".popup")).toHaveCSS("backdrop-filter",/blur/);
  await page.keyboard.press("Escape");
  for(const view of ["Performance","Dividends","Transactions","Contributions","Planning"]){
    await open(view);
    await expect.poll(async()=>(await round()).length).toBeGreaterThan(0);
    expect(new Set(await round())).toEqual(new Set(["24px"]));
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await page.setViewportSize({width:1280,height:820});
  expect(await round()).not.toContain("24px");
  expect(state.errors).toEqual([]);
});
