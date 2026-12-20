import { test, expect } from "@playwright/test";
test("Швидке введення назви під час відкриття редактора", async ({ page }) => {
  await page.goto("/monitors/demo0");
  for (let i = 0; i < 10; i++) {
    await page.getByText("Редагувати").click();
    const name = page.getByLabel("Назва");
    await name.fill("Оновлена назва");
    await expect(name).toHaveValue("Оновлена назва");
    await page.goBack();
  }
});

test("Демопанель, темна тема, віджети й телефон", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page.locator(".row")).toHaveCount(6);
  await page.getByRole("button", { name: "Темна тема" }).click();
  await expect(page.locator("html")).toHaveClass("dark");
  await page.getByRole("button", { name: "Налаштувати панель" }).click();
  await page.getByRole("button", { name: "Прибрати" }).first().click();
  await expect(page.locator(".metrics")).toHaveCount(0);
  await page.getByRole("button", { name: "Зведення" }).click();
  await expect(page.locator(".metric")).toHaveCount(4);
  await page.setViewportSize({ width: 375, height: 812 });
  for (const url of [
    "/dashboard",
    "/monitors/demo0",
    "/incidents",
    "/status/pulse-demo",
  ]) {
    await page.goto(url);
    await expect(page.locator(".card").first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375);
  }
  await page.goto("/status/missing");
  await expect(page.getByText("Сторінку не знайдено")).toBeVisible();
});
test("Власник додає монітор, правило та сторінку, перевіряє доступ і видаляє сервіс", async ({
  page,
  browser,
}) => {
  const email = "pulse-" + Date.now() + "@example.com";
  const password = crypto.randomUUID();
  await page.goto("/register");
  await page.getByLabel("Електронна пошта").fill(email);
  await page.getByLabel("Пароль").fill(password);
  await page.locator("form button").click();
  await expect(page.getByText("Ще немає моніторів")).toBeVisible();
  await page.getByText("Додати монітор", { exact: true }).click();
  await page.getByLabel("Назва").fill("Сайт");
  await page.getByLabel("Адреса").fill("http://127.0.0.1");
  await page.getByText("Перевірити", { exact: true }).click();
  await expect(page.getByText(/Вкажіть публічну/)).toBeVisible();
  await page.getByLabel("Адреса").fill("https://example.com");
  await page.getByText("Перевірити", { exact: true }).click();
  await expect(page.locator("form .success,form .warning")).toBeVisible({
    timeout: 12000,
  });
  await page.getByText("Зберегти", { exact: true }).click();
  await expect(page.locator(".row")).toHaveCount(1, { timeout: 12000 });
  await page.goto("/settings/alerts");
  await page.getByText("Нове правило").click();
  await page.locator("form select").first().selectOption({ index: 1 });
  await page.getByText("Зберегти").click();
  await expect(page.locator(".item")).toContainText(email);
  await page.goto("/settings/status");
  await page.getByText("Нова сторінка").click();
  await page.getByLabel("Назва").fill("Сервіси");
  const slug = "test-" + Date.now();
  await page.getByLabel("Адреса сторінки").fill(slug);
  await page.getByLabel("Сайт").check();
  await page.getByText("Зберегти").click();
  await expect(page.locator(".item")).toContainText(slug);
  const anon = await browser.newPage();
  await anon.goto("/status/" + slug);
  await expect(anon.locator("h2")).toHaveText("Сайт");
  await expect(anon.locator("body")).not.toContainText("example.com");
  await anon.close();
  await page.goto("/monitors");
  await page.locator(".identity").click();
  await expect(page.locator(".event").first()).toBeVisible({ timeout: 12000 });
  await page.getByText("Редагувати").click();
  const name = page.getByLabel("Назва");
  await expect(name).toHaveValue("Сайт");
  await name.fill("Новий сайт");
  await expect(name).toHaveValue("Новий сайт");
  await page.getByText("Зберегти").click();
  await expect(page.locator(".identity")).toContainText("Новий сайт", {
    timeout: 12000,
  });
  await page.reload();
  await expect(page.locator(".identity")).toContainText("Новий сайт");
  await page.getByTitle("Вийти").click();
  await page.getByLabel("Електронна пошта").fill(email);
  await page.locator("input[type=password]").fill(password);
  await page.locator("form button").click();
  await expect(page.locator(".identity")).toContainText("Новий сайт");
  await page.locator(".actions button").click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Видалити").click();
  await expect(page.locator(".row")).toHaveCount(0);
});
