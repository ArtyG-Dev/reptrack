/* Settings is five collapsible sections (the usability pass, B1). A test that
 * uses a control in one opens its section first, the way a person would. */
export async function openSection(page, key) {
  await page.waitForSelector(`#settings-${key}-trigger`);
  const trigger = page.locator(`#settings-${key}-trigger`);
  if (await trigger.getAttribute('aria-expanded') !== 'true') {
    await trigger.click();
    await page.waitForSelector(`#settings-${key}-panel:not([hidden])`);
  }
}
