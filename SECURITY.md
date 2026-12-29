# Security policy

## Reporting a vulnerability

Use the repository's **Security** tab and select **Report a vulnerability** if GitHub offers that option. If private reporting is unavailable, ask for a private contact channel in a public issue. Keep that request generic. Leave out the affected component, reproduction steps, screenshots, URLs and logs until a private channel is established.

In the private report, include the affected commit or version, operating system, runtime versions, expected behavior and potential impact. Use a minimal synthetic example. Never include real credentials, pairing links, private conversations or unpublished evaluation data, even in a private report.

If a credential was exposed, revoke or rotate it with its provider promptly. Avoid quoting it in a report, commit or pull request.

## Scope

Identify whether your finding concerns the standalone demo, the local dashboard, a data import or a provider integration. Include whether the behavior also occurs on the current `main` branch if you can check safely. Only test on systems and data you are authorized to use.

For ordinary bugs that have no security or privacy implications, use the [bug report template](.github/ISSUE_TEMPLATE/bug_report.md).
