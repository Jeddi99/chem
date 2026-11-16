// QA probe: do concurrent read-modify-write cycles on one localStorage key from 3 tabs lose updates? (mock-store pattern)
import { launch } from "../../e2e/helpers.mjs";
const BASE = process.env.BASE_URL || "http://localhost:3400";
const browser = await launch();
const ctx = await browser.newContext();
const pages = await Promise.all([0, 1, 2].map(() => ctx.newPage()));
await Promise.all(pages.map((p) => p.goto(BASE + "/")));
await pages[0].evaluate(() => localStorage.setItem("qa:race", JSON.stringify({ a: 0, b: 0, c: 0 })));
const N = 200;
const run = (p, k) =>
  p.evaluate(
    async ({ k, N }) => {
      for (let i = 0; i < N; i++) {
        const db = JSON.parse(localStorage.getItem("qa:race"));
        db[k] += 1;
        localStorage.setItem("qa:race", JSON.stringify(db));
        await new Promise((r) => setTimeout(r, 3));
      }
    },
    { k, N },
  );
await Promise.all([run(pages[0], "a"), run(pages[1], "b"), run(pages[2], "c")]);
await new Promise((r) => setTimeout(r, 500));
const final = await pages[0].evaluate(() => JSON.parse(localStorage.getItem("qa:race")));
console.log("expected", { a: N, b: N, c: N }, "got", final, "lost", N * 3 - (final.a + final.b + final.c));
await browser.close();
