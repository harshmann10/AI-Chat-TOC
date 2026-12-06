# ChatGPT Outline for Firefox

A Firefox-only fork of [AI Chat TOC](https://github.com/harshmann10/AI-Chat-TOC) for navigating long ChatGPT conversations. Firefox content scripts and keyboard routing are scoped to `https://chatgpt.com`. The package requests the ChatGPT host permission and `storage` and exposes no web-accessible resources. The session, account, conversation, pagination, and shared-chat requests target ChatGPT's origin. The popup's sponsor link opens a tab on user click and requires no additional host permission.

The fork starts at **0.1.0** and uses an independent numeric `MAJOR.MINOR.PATCH` version in the Firefox manifest. Its stable Firefox add-on ID is `{bd5f6873-abc3-40de-b590-9daedf9aade7}`. The upstream baseline is [release v2.0.0](https://github.com/harshmann10/AI-Chat-TOC/releases/tag/v2.0.0) at [`e18513c40f72ffc5d743b65270d2300240ef8022`](https://github.com/harshmann10/AI-Chat-TOC/commit/e18513c40f72ffc5d743b65270d2300240ef8022).

## Build and temporarily load on Linux

With PowerShell 7 (`pwsh`) available, run from the repository root:

```bash
pwsh -NoProfile -File ./build.ps1
unzip -t firefox.zip
python3 scripts/check-firefox-package.py firefox.zip
```

In a separate Firefox test profile, open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select the unsigned `firefox.zip`. Firefox removes the temporary add-on when it restarts. [Mozilla’s temporary installation guide](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)

For a manual smoke test, open a ChatGPT conversation, confirm outline search and navigation to an older turn, then switch chats and confirm that the outline updates. Change a popup setting and test the shortcut on ChatGPT and on an unrelated site.

`build.ps1` produces the Firefox distribution. `dev.ps1` stages separate unpacked Firefox and upstream Chromium folders with the development harness. The Firefox folder uses the same origin restrictions as the release.

## Baseline checks

- Built the unmodified upstream tree and then the fork with PowerShell 7.4.13 on Linux. Both Firefox archives passed `unzip -t`. The upstream ZIP has 14 entries. The fork ZIP has 15, including the MIT license. The 13 shared runtime files are byte-identical across packages: eight JavaScript files, popup HTML, two CSS files, and two icons.
- Inspected the root Firefox MV2 manifest, verified every referenced file exists, and confirmed the archive omits dev tests and signing metadata. The production build emits only `firefox.zip`.
- All 17 source JavaScript files passed `node --check` with Node 26.5.0. Offline, the five existing browser harness strategies registered and C6 extracted a synthetic turn from a stub DOM. The upstream [plan](PLAN.md) records the full browser harness run as pending and notes a pre-existing no-op if navigation is clicked during the initial store reset. Live Firefox and authenticated strategies were outside this verification.
- [CI](.github/workflows/checks.yml) runs syntax, build and ZIP checks with read-only access on branch pushes and pull requests. This checkout has no tag-triggered, publishing, or signing workflow.

## License and attribution

The fork retains the upstream copyright notice and [MIT license](LICENSE), including in the ZIP. Upstream AI Chat TOC credits [chatgpt_toc by sk5268](https://github.com/sk5268/chatgpt_toc) as its foundation.
