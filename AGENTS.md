# AGENTS.md

## Cursor Cloud specific instructions

### Current repository state

As of this setup, the repository is effectively empty: it contains only `README.md`
(two lines: `alemu` / `cv`) with no application code, no package manager manifests,
no dependencies, no tests, and no build system. There is nothing to build, run,
lint, or test yet.

The README text (`cv`) suggests the intended project is a CV/résumé, but no
implementation exists. Do not assume a stack until real code and manifests are added.

### Available toolchains in the Cloud VM

- Node `v22.14.0`, npm `10.9.7`
- Python `3.12.3`, pip `24.0`
- Go `1.22.2`
- Cargo `1.83.0`

### Update script behavior

The configured update script is guarded and is a no-op while the repo has no
manifests. It installs dependencies automatically once the corresponding file is
committed:

- `package.json` present → `npm install`
- `requirements.txt` present → `pip install -r requirements.txt`

When you add a real project (e.g. a static/Node CV site or a Python app), update
this section with the actual dev server / lint / test / build commands (or point to
the README / `package.json` scripts / Makefile where they are documented), and
extend the update script if a different package manager or ecosystem is used.
