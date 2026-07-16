# Privacy Policy for AutoApply – Job Application Autofill

**Last Updated: July 2026**

## Overview

AutoApply is a Chrome extension that helps users fill job applications automatically using locally stored profile data. We are committed to protecting your privacy.

## Data Collection

**We do NOT collect any data.** Specifically:

- We do not collect personal information
- We do not collect usage analytics
- We do not collect browsing history
- We do not use cookies or tracking
- We do not have any servers that receive your data

## Data Storage

All data is stored **exclusively on your local device** using Chrome's built-in storage API (`chrome.storage.local`). This includes:

- Your profile information (name, email, phone, etc.)
- Work experience and education history
- Resume file (stored as a local data URL)
- EEO/demographic responses
- Custom question answers
- Fill statistics

This data **never leaves your device** unless you explicitly choose to export it using the backup feature.

## Data Usage

Your stored profile data is used solely to:

1. Auto-fill job application forms on websites you visit
2. Display your profile within the extension popup
3. Track how many applications you've filled (local stats only)

## Permissions

The extension requests the following Chrome permissions:

- **storage**: To save your profile data locally on your device
- **activeTab**: To interact with job application forms on the current tab when you click the fill button
- **Host permissions** (greenhouse.io, lever.co, etc.): To inject the auto-fill content script on supported job application platforms

## Third-Party Services

We do not use any third-party services, analytics, APIs, or servers. The extension is fully self-contained and operates entirely offline after installation.

## Data Sharing

We do not share any data with anyone. There is no data to share because we don't collect it.

## Data Deletion

You can delete all stored data at any time:
1. Open the extension popup
2. Go to Settings
3. Click "Clear All Data"

Alternatively, uninstalling the extension removes all associated data.

## Children's Privacy

This extension is not directed at children under 13. We do not knowingly collect information from children.

## Changes to This Policy

If we update this privacy policy, we will update the "Last Updated" date above. Continued use of the extension after changes constitutes acceptance of the updated policy.

## Contact

For questions about this privacy policy, please open an issue on the project's GitHub repository.

## Open Source

This extension's source code is publicly available for inspection. You can verify our privacy claims by reviewing the code yourself.
