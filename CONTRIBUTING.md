# Contributing to AI Discovery Workbench

Small, reproducible examples are especially useful. A case where an ordinary rule beats a proposed improvement is as valuable as a new solution.

Please follow the [code of conduct](CODE_OF_CONDUCT.md) when contributing.

## Setup

Fork the repository on GitHub. Clone your fork, enter its directory and create a branch from the latest `main`. For example, run `git switch -c fix/schedule-tie` from the repository root.

Use Python 3.12 and Node.js 24 with npm. Check the tools and build the offline example before editing.

```sh
python --version
node --version
npm --version
python -B demo.py --no-open
python -B verify.py
```

The quick checks use the bundled fixtures and require no provider credentials. The optional [dashboard workflow](workbench/README.md) has separate setup instructions. Keep live calls out of automated tests.

## Choose the right source

- For a verifier change, add a small example in [workbench/tests](workbench/tests) that exposes the problem. Include a boundary case such as a tie, missing evidence or an infeasible plan.
- For an interface change, edit the source HTML or JavaScript under `workbench/`. Use `python -B demo.py --refresh --no-open` to regenerate `demo.html`. Open it in a browser and check the changed interaction at phone and desktop widths.
- For an experiment, state the control, inputs and pass criteria. Keep development examples separate from new test data. Record failed attempts, exclusions and changes to the method. Preserve the original result when correcting a study.

## Code style and tests

Follow the surrounding code. Use descriptive function names, pass test data explicitly and keep decision logic separate from rendering. Preserve the exact bytes of pinned study files, including line endings. If an input hash changes, identify why before updating any recorded result.

From the root, install the development tools from the lockfile and run the checks.

```sh
npm ci --ignore-scripts
npm run lint
npm run format:check
npm test
```

`npm test` runs the same quick verification as `python -B verify.py`. Also run the tests for the component you changed. For example, to exercise the rule solver directly, run `node --test workbench/tests/rule_set.cjs`. The [README](README.md) covers the wider test suites.

## Submit a pull request

1. Explain the problem and the user-visible change. Link the related issue if there is one.
2. Stage the intended files individually. Review `git diff --cached --stat` and `git diff --cached`, including generated content. Keep local settings, personal conversations, unpublished data, private evaluation cases and credentials out of the patch.
3. Document sources, permissions and transformations for new datasets in [ATTRIBUTION.md](ATTRIBUTION.md). Use synthetic examples in reports and screenshots.
4. Push your branch to your fork and open a pull request against `main`. List the commands you ran, results, skipped checks and remaining limitations. For a change to scoring, show the old and new results on the same inputs.

For a suspected vulnerability or exposed credential, follow the [security policy](SECURITY.md).
