// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { en } from '../src/locales/en';
import { vi } from '../src/locales/vi';
import { navigateTo } from './helpers';

async function switchLanguage(label: string) {
  const controls = await screen.findAllByRole('button', { name: label });
  const visible = controls.find((control) => control.getClientRects().length > 0);
  if (!visible) throw new Error('No visible language switch');
  await userEvent.click(visible);
}

test('public report and lookup errors follow language without a second submit', async () => {
  await page.viewport(1280, 900);
  await navigateTo('/public/report');
  const switchToVietnamese = screen.queryAllByRole('button', { name: en.nav.switchLang });
  if (switchToVietnamese.length) await switchLanguage(en.nav.switchLang);
  await screen.findByLabelText(vi.report.titleLabel);
  const form = document.querySelector('input#report-title')?.closest('form');
  const submit = form?.querySelector('button[type=submit]');
  if (!submit) throw new Error('Public report submit not found');
  await userEvent.click(submit);
  const lookup = await screen.findByPlaceholderText(vi.report.lookupPlaceholder);
  const lookupSubmit = lookup.closest('form')?.querySelector('button[type=submit]');
  if (!lookupSubmit) throw new Error('Public report lookup submit not found');
  await userEvent.click(lookupSubmit);
  const main = within(await screen.findByRole('main'));
  for (const message of [vi.report.errors.title, vi.report.errors.description, vi.report.errors.address, vi.report.lookupEmpty]) {
    expect(await main.findByText(message, { exact: true })).toBeTruthy();
  }

  await switchLanguage(vi.nav.switchLang);
  for (const message of [en.report.errors.title, en.report.errors.description, en.report.errors.address, en.report.lookupEmpty]) {
    expect(await main.findByText(message, { exact: true })).toBeTruthy();
  }
  expect(main.queryByText(vi.report.errors.title, { exact: true })).toBeNull();

  await switchLanguage(en.nav.switchLang);
  expect(await main.findByText(vi.report.errors.title, { exact: true })).toBeTruthy();
  expect(await main.findByText(vi.report.lookupEmpty, { exact: true })).toBeTruthy();
});
