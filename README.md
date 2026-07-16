# AutoApply – Job Application Autofill

A Chrome extension that fills job applications in one click. Save your profile once, apply everywhere instantly.

Free, private, no AI required. All data stays on your device.

## Features

- **One-click auto-fill** on supported application pages
- **Smart field detection** for Greenhouse, Lever, Workday, Ashby, and more
- **Resume attachment** support
- **Custom Q&A** for common application questions
- **Privacy-first** — all data stored locally, zero server communication
- **Fill tracking** — see how many applications you've submitted

## Supported Platforms

| Platform | Status |
|----------|--------|
| Greenhouse | Supported |
| Lever | Supported |
| Workday | Supported |
| Ashby | Supported |
| iCIMS | Supported |
| SmartRecruiters | Supported |
| BambooHR | Supported |
| Generic forms | Best-effort |

## Development

```bash
# Install dependencies
npm install

# Build (watch mode)
npm run dev

# Production build
npm run build

# Package for Chrome Web Store
npm run package
```

## Loading in Chrome

1. Run `npm run build`
2. Open `chrome://extensions`
3. Enable "Developer mode"
4. Click "Load unpacked"
5. Select the `dist/` folder

## Project Structure

```
src/
├── background/       # Service worker (stats, messaging)
├── content/          # Content scripts injected into pages
│   ├── autofill/     # Fill engine
│   ├── detectors/    # Platform-specific ATS detectors
│   └── ui/           # Floating action button (Shadow DOM)
├── popup/            # Extension popup UI (React)
│   └── components/   # Onboarding, Dashboard, Profile, Settings
├── storage/          # Chrome storage API wrapper
├── styles/           # Global Tailwind styles
└── types/            # TypeScript type definitions
```

## How It Works

1. Content script detects when you're on a job application page
2. A floating button appears showing how many fields were detected
3. Click it to see all detected fields and review before filling
4. Profile data is mapped to form fields using platform-specific selectors + heuristic pattern matching
5. Values are set using native setters to work with React/Angular controlled components

## Privacy

All data is stored locally using `chrome.storage.local`. Nothing is ever sent to any server. See [Privacy Policy](store-assets/PRIVACY_POLICY.md).

## License

MIT
