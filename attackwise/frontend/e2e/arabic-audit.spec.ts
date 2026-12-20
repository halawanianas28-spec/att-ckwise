import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

/**
 * Arabic translation audit. Serves the real Enterprise ATT&CK bundle and D3FEND mapping, switches the UI to Arabic,
 * walks every screen and collects visible text (plus placeholders, aria-labels, titles and <option>s) that is still
 * English. Fails when any untranslated text remains. Full findings: test-results/arabic-audit.json
 */

// Latin text that is correct in Arabic mode: identifiers, brand/product names, units and formula symbols.
const ALLOWED: RegExp[] = [
  /\bT\d{4}(\.\d{3})?\b/g, /\bTA\d{4}\b/g, /\bM\d{4}\b/g, /d3f:[\w-]+/g,
  /ATT&CKWISE/g, /\bWISE\b/g, /Enterprise ATT&CK/g, /ATT&CK®?/g, /MITRE/g, /D3FEND™?/g, /\/etc\/(passwd|shadow)/g, /\.bash(rc|_profile)/g,
  /\bv\d+(\.\d+)*\b/g, /\.docx\b/g, /\.json\b/g, /\bWord\b/g, /\bEN\b/g,
  /⁦[^⁩]*⁩/g, /\b(max|mean|sum)\(D\)/g, /\bmax\(0,/g, /\b[ADCw]\b/g,
];

// Technology / product names that stay in English inside Arabic text.
const PRODUCT_WORDS = new Set(
  (
    'Windows Linux macOS Mac Unix Office Outlook PowerShell IaaS SaaS PRE Network Devices Containers ESXi Identity Provider Google Workspace Azure AD Entra ID ' +
    'Active Directory Registry SSL TLS SSH RDP VNC SMB DNS DHCP ARP SAML OAuth API APIs IPS EDR MFA DLP WMI UAC COM DCOM DDE IDE CRM CDN NAT NTFS NTDS LSA LSASS ' +
    'SAM TCC XPC XDG XSL BITS USB TFTP SNMP MIB SQL IIS PAM PE APC VDSO DLL DLLs Dylib Bootkit ROMMONkit Kerberoasting Golden Ticket Silver Pass the Hash ' +
    'Prompt Injection Proxy Traffic Signaling Execution Guardrails Debuggers Serverless Rogue DC Defacement Sandbox Firmware Email Bombing Native Adversary-in-the-Middle ' +
    'Steganography Packing Process Hollowing Doppelgänging Mutex Snapshot Evil Twin Webhook CAPTCHA Unicode HTML SVG LNK JavaScript AppleScript Python Lua Visual Basic ' +
    'AutoHotKey AutoIT Cron At Launchctl Systemctl Systemd Launch Agent Daemon Trap Emond Udev Login Hook Active Setup Application Shimming Mark-of-the-Web Gatekeeper ' +
    'Setuid Setgid Sudo Plist Electron ClickOnce MSBuild JamPlus Rundll32 Regsvr32 Regsvcs Regasm Mshta Msiexec Odbcconf InstallUtil CMSTP Mavinject Verclsid MMC ' +
    'PubPrn SyncAppvPublishingServer AppDomainManager KernelCallbackTable COR_PROFILER ListPlanting AppCert AppInit Netsh Helper Winlogon Ptrace Proc Securityd Keychain ' +
    'SharePoint Confluence vSphere Bind Mounts Resource Forking VBA Stomping Office Test Port Knocking Fast Flux Domain Fronting Dead Drop Resolver Wi-Fi AS-REP Roasting ' +
    'DCSync Ccache Web Shell Shell Token Hijacking Bluetooth Ransomware Firewall Secure Boot TPM DEP ASLR Credential Guard Protected Light OAuth bashrc bash_profile ' +
    'Inbound Internet Mail VPS Packing Server Run WHOIS IP SEO Hypervisor SIP C2 Kerberos Pinning SSD IPC RPC MTA PKI JSON PDF Microsoft URL ' +
    'Compiler Plist Shim Fork iOS Android RTU PLC IED Rundll32 Regsvr32 CMSTP'
  ).split(/\s+/),
);

interface Finding { screen: string; kind: 'english' | 'mixed'; text: string; where: string }

async function collect(page: Page, screen: string, findings: Finding[]) {
  const raw: { text: string; where: string }[] = await page.evaluate(() => {
    const out: { text: string; where: string }[] = [];
    const visible = (el: Element) => {
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && (el as HTMLElement).getClientRects().length > 0;
    };
    const path = (el: Element) => {
      const parts: string[] = [];
      for (let e: Element | null = el; e && parts.length < 3; e = e.parentElement) parts.unshift(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : ''));
      return parts.join(' > ');
    };
    const root = document.querySelector('.attackwise') || document.body;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement!;
      const text = (n.textContent || '').trim();
      if (!text || !visible(el)) continue;
      // The small English subtitle under Arabic technique names is intentional (shows the official name).
      if (el.matches('.technique-select small[dir=ltr]')) continue;
      // Text explicitly marked as the original English source (e.g. MITRE technique descriptions).
      if (el.closest('[lang=en]')) continue;
      // The formula box shows maths symbols (A, D, max, min…), not words.
      if (el.closest('.formula-expression')) continue;
      out.push({ text, where: path(el) });
    }
    for (const el of root.querySelectorAll('[placeholder],[aria-label],[title]')) {
      if (!visible(el)) continue;
      for (const a of ['placeholder', 'aria-label', 'title']) {
        const v = el.getAttribute(a);
        if (v) out.push({ text: v, where: path(el) + ' @' + a });
      }
    }
    for (const opt of root.querySelectorAll('select option')) {
      if (visible(opt.parentElement!)) out.push({ text: (opt.textContent || '').trim(), where: path(opt) });
    }
    return out;
  });

  const planNames = ['خطة التدقيق', 'خطة فارغة'];
  for (const { text, where } of raw) {
    let rest = text;
    for (const name of planNames) rest = rest.split(name).join(' ');
    for (const re of ALLOWED) rest = rest.replace(re, ' ');
    const words = rest.match(/[A-Za-z][A-Za-z0-9'’-]*/g) || [];
    const unknown = words.filter((w) => !PRODUCT_WORDS.has(w));
    if (!unknown.length) continue;
    const hasArabic = /[؀-ۿ]/.test(text);
    findings.push({ screen, kind: hasArabic ? 'mixed' : 'english', text: text.slice(0, 200), where });
  }
}

async function serveRealData(page: Page) {
  const root = '../backend/storage/app/attack/';
  const index = await readFile(root + 'index.json', 'utf8');
  const bundle = await readFile(root + 'bundles/enterprise-attack/20.1.json', 'utf8');
  const d3fend = await readFile('public/d3fend/attack-d3fend.json', 'utf8');
  await page.route('**/api/v1/attack/index', (r) => r.fulfill({ contentType: 'application/json', body: `{"data":${index}}` }));
  await page.route('**/api/v1/attack/bundles/enterprise-attack/*', (r) => r.fulfill({ contentType: 'application/json', body: bundle }));
  await page.route('**/api/v1/d3fend/mapping', (r) => r.fulfill({ contentType: 'application/json', body: d3fend }));
}

test('every screen is fully translated to Arabic', async ({ page }) => {
  const findings: Finding[] = [];
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('audit-init')) {
      localStorage.clear();
      localStorage.setItem('attackwise-language', 'ar');
      sessionStorage.setItem('audit-init', '1');
    }
  });
  await serveRealData(page);

  // Home + validation error
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await collect(page, 'home', findings);
  await page.locator('.wise-create button[type=submit]').click();
  await collect(page, 'home: empty name error', findings);

  // Attack matrix: load every technique and expand every sub-technique list
  await page.fill('#plan-name', 'خطة التدقيق');
  await page.locator('.wise-create button[type=submit]').click();
  await page.locator('.technique-card').first().waitFor({ timeout: 60_000 });
  for (let i = 0; i < 50; i++) {
    const more = page.locator('.load-more');
    if (!(await more.count())) break;
    await more.first().click();
  }
  await page.evaluate(() => document.querySelectorAll<HTMLButtonElement>('.card-options button[aria-expanded=false]').forEach((b) => b.click()));
  await page.locator('.subtechniques').first().waitFor();
  await collect(page, 'attack matrix (all tactics, expanded)', findings);

  const pills = page.locator('.tactic-pills button');
  for (let i = 1; i < (await pills.count()); i++) {
    await pills.nth(i).click();
    await collect(page, 'attack matrix filtered: ' + (await pills.nth(i).innerText()), findings);
  }
  await pills.first().click();
  await page.locator('.header-search input').fill('zzzz-no-match');
  await collect(page, 'attack matrix: empty search', findings);
  await page.locator('.header-search input').fill('');

  // Select techniques and score one (opens the scoring drawer)
  for (const id of ['T1566', 'T1059', 'T1078']) {
    await page.locator('.technique-card', { hasText: id }).first().locator('.technique-select').click();
    if (await page.locator('.score-drawer').count()) {
      await collect(page, 'score drawer (attack ' + id + ')', findings);
      await page.fill('#scenario-score', '7');
      await page.locator('.score-drawer button[type=submit]').click();
    }
  }
  await collect(page, 'attack matrix with selections', findings);

  // Defense step
  await page.locator('.floating-bottom button.primary').click();
  await page.locator('.defense-page').waitFor();
  await collect(page, 'defense: all mitigations', findings);
  for (const f of ['Official', 'D3FEND', 'Custom', 'Selected']) {
    await page.locator('.defense-filters select').selectOption(f);
    await collect(page, 'defense filter: ' + f, findings);
  }
  await page.locator('.defense-filters select').selectOption('All');
  for (const btn of await page.locator('.attack-list button').all()) {
    await btn.click();
    await collect(page, 'defense for attack: ' + (await btn.innerText()).split('\n')[0], findings);
  }
  await page.locator('.choose-defense').first().click();
  if (await page.locator('.score-drawer').count()) {
    await collect(page, 'score drawer (defense)', findings);
    await page.fill('#scenario-score', '5');
    await page.locator('.score-drawer button[type=submit]').click();
  }
  await page.locator('.details-heading button').click();
  await page.locator('.custom-editor button.primary').click();
  await collect(page, 'custom defense form + error', findings);
  await page.fill('#custom-name', 'دفاع مخصص للتدقيق');
  await page.locator('.custom-attacks input').first().check();
  await page.locator('.custom-editor button.primary').click();
  await page.locator('.defense-filters select').selectOption('Custom');
  await collect(page, 'defense: custom defense card', findings);

  // Report
  await page.locator('.reference-nav button').nth(2).click();
  await page.locator('.report-page').waitFor();
  const formulas = await page.locator('.formula-bar select option').evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  for (const formula of formulas) {
    await page.locator('.formula-bar select').selectOption(formula);
    await collect(page, 'report (' + formula + ')', findings);
  }
  const row = page.locator('.chart-row').first();
  if (await row.count()) {
    await row.hover();
    await collect(page, 'report: chart tooltip', findings);
  }
  await collect(page, 'report: expanded defenses', findings);

  // Empty report + workspace tools
  await page.locator('.workspace-tools button').first().click();
  await page.fill('#plan-name', 'خطة فارغة');
  await page.locator('.wise-create button[type=submit]').click();
  await page.locator('.technique-card').first().waitFor();
  await page.locator('.reference-nav button').nth(2).click();
  await collect(page, 'report: empty state', findings);

  // English mode must still show English (sanity check of the toggle)
  await page.locator('.reference-header-actions > button[aria-label]').first().click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  // Report
  const unique = (kind: Finding['kind']) => {
    const map = new Map<string, Finding & { screens: string[] }>();
    for (const f of findings.filter((x) => x.kind === kind)) {
      const key = f.text;
      if (!map.has(key)) map.set(key, { ...f, screens: [] });
      const e = map.get(key)!;
      if (!e.screens.includes(f.screen)) e.screens.push(f.screen);
    }
    return [...map.values()];
  };
  const english = unique('english');
  const mixed = unique('mixed');
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/arabic-audit.json', JSON.stringify({ english, mixed }, null, 2));
  console.log(`\nUntranslated (English only): ${english.length}`);
  for (const f of english.slice(0, 80)) console.log(`  [${f.screens[0]}] ${f.where} :: ${f.text}`);
  console.log(`\nMixed Arabic + unknown English words: ${mixed.length}`);
  for (const f of mixed.slice(0, 80)) console.log(`  [${f.screens[0]}] ${f.where} :: ${f.text}`);

  expect(english, 'English text still visible in Arabic mode').toEqual([]);
  expect(mixed, 'Arabic text with untranslated English words').toEqual([]);
});
