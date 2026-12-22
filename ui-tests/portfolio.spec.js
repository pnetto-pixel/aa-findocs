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
  await expect(page.getByText("1 results · Net purchases")).toBeVisible();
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
