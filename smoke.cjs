process.env.PORT = "3197";
process.env.CLINIC_DB = ":memory:";
const { ready } = require("./dist/main");
const { chromium } = require("playwright");
(async () => {
  await ready;
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const p = await browser.newPage({ baseURL: "http://127.0.0.1:3197" });
    p.setDefaultTimeout(3500);
    p.on("pageerror", console.error);
    const fill = (n, v) => p.fill("[name=" + n + "]", v);
    const click = (t) => p.getByRole("button", { name: t }).first().click();
    await p.goto("http://127.0.0.1:3197");
    const credentials = async () => {
      await fill("email", "test@example.org");
      await fill("password", "testing123");
    };
    await fill("name", "Demo");
    await credentials();
    await click("Create profile");
    await click("Medicines");
    await click("Add medicine");
    await fill("name", "Sample");
    await click("Save medicine");
    await p.getByText("Sample", { exact: true }).waitFor();
    await click("Patients");
    await click("Add patient");
    const assert = require("node:assert/strict");
    const patient = {
      doctorId: 1,
      name: "Test Patient",
      age: "100",
      phone: "0123456789",
    };
    for (const invalid of [
      { name: "A1" },
      { age: "101" },
      { age: "2000" },
      { phone: "123456789a" },
      { phone: "12345678901" },
      { phone: "123" },
    ]) {
      const response = await p.request.post("/patient", {
        data: { ...patient, ...invalid },
      });
      assert.equal(response.status(), 400);
    }
    await fill("name", "12345");
    await p.locator("[name=age]").focus();
    await p.keyboard.insertText("2000");
    await fill("phone", "abcd");
    for (const n of ["name", "age", "phone"])
      assert.equal(await p.inputValue("[name=" + n + "]"), "");
    await fill("name", "Test Patient");
    await p.locator("[name=name]").pressSequentially("9");
    assert.equal(await p.inputValue("[name=name]"), "Test Patient");
    await fill("age", "0");
    await fill("phone", "123");
    await click("Save patient");
    assert.equal(
      await p
        .locator("[name=phone]")
        .evaluate((i) => i.validity.patternMismatch),
      true,
    );
    await fill("phone", patient.phone);
    await p.locator("[name=phone]").pressSequentially("3a");
    assert.equal(await p.inputValue("[name=phone]"), patient.phone);

    await fill("age", "100");
    await click("Save patient");
    await click("New prescription");
    await p.selectOption("select", { label: "Dolo" });
    for (const n of ["dose", "frequency", "duration"])
      await fill(n, "Test " + n);
    await click("Save prescription");
    await p.getByText("Test dose").waitFor();
    await click("Sign out");
    await p.getByText("Welcome back").waitFor();
    await click("Create doctor account");
    await fill("name", "Second Doctor");
    await credentials();
    await click("Create profile");
    await p.getByText(/Email already registered/).waitFor();
    await fill("email", "second@example.org");
    await click("Create profile");
    await p.getByText("Second Doctor").waitFor();

    const state = await (await p.request.post("/state", { data: {} })).json();
    assert.equal(state.patients.length, 0);
    assert.equal(state.rx.length, 0);
    assert(state.medicines.some((m) => m.name === "Sample"));
    const attempt = await p.request.post("/prescribe", {
      data: {
        doctorId: state.doctor.id,
        patient: 1,
        items: [
          {
            id: 1,
            dose: "test",
            frequency: "test",
            duration: "test",
            notes: "",
          },
        ],
      },
    });
    assert.equal(attempt.status(), 400);
    await click("Profile");
    await fill("name", "Edited Doctor");
    await click("Save changes");
    await p.getByText("Edited Doctor").waitFor();
    await click("Sign out");
    await p.getByText("Welcome back").waitFor();
    await credentials();
    await click("Sign in");
    await p.getByText("Demo", { exact: true }).waitFor();
    await click("Open record");
    await p.getByText("Test dose").waitFor();
    console.log("Passed");
  } finally {
    await browser.close();
  }
})().then(
  () => process.exit(0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
