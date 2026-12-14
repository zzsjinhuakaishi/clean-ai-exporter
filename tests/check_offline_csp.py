"""Load extension pages with their actual CSP using offline Chromium and Playwright."""
import asyncio
import json
import os
from pathlib import Path
from urllib.parse import unquote, urlsplit
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = 'http://localhost:8787/'  # Intercepted before any network request.

async def main():
    blocked, errors = [], []

    async def local(route):
        url = route.request.url
        path = (ROOT / unquote(urlsplit(url).path).lstrip('/')).resolve()
        if url.startswith(BASE) and path.is_relative_to(ROOT) and path.is_file():
            mime = 'text/javascript' if path.suffix in {'.js', '.mjs'} else None
            await route.fulfill(path=path, content_type=mime)
        else:
            blocked.append(url)
            await route.abort()

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=os.getenv('CLEAN_AI_CHROMIUM'))
        try:
            context = await browser.new_context(service_workers='block')
            await context.route('**/*', local)
            page = await context.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            await page.goto(BASE + 'tests/offline.html')
            await page.locator('#test-summary.test-pass, #test-summary.test-fail').wait_for(timeout=90000)
            report = await page.evaluate('CleanAITestResults')
            report['blocked'] = blocked
            report['errors'] = errors
            print(json.dumps(report, ensure_ascii=False, indent=2))
            if errors or blocked or report['passed'] != report['total']:
                raise SystemExit(1)
        finally:
            await browser.close()

if __name__ == '__main__':
    asyncio.run(main())
