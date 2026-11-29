# Contributing to `antigravity-token-heatmap`

Thank you for helping improve the Antigravity Token Heatmap Cockpit! Please follow the project's modular engineering workflow so the repository remains clean, predictable, and verifiable.

## Prerequisites

- **Python** `>= 3.10` (`mcp>=1.2.0`, `pytest>=8.0` for local testing)
- **Node.js** `>= 18` (`esbuild` via `npm install --prefix frontend`)

## Development Workflow

1. **Edit Backend Modules (`scripts/heatmap/`)**
   - Respect module boundaries documented in [`AGENTS.md`](AGENTS.md).
   - Never rely on real user transcripts in unit tests; write synthetic JSONL/JSON fixtures in `tests/` using `tmp_path` and `monkeypatch`.

2. **Edit Frontend Modules (`frontend/src/` & `frontend/styles/`)**
   - Add CSS to the appropriate stylesheet in `frontend/styles/{tokens,layout,modules,modals}.css`.
   - Rebuild the single-file bundle:
     ```bash
     cd frontend
     npm install
     npm run build
     ```
   - Ensure `ui/app.html` stays tracked and synchronized with frontend source changes.

3. **Run Local Verification**
   ```bash
   python -m py_compile scripts/mcp_server.py scripts/heatmap/*.py
   pytest -v
   ```
   A reference GitHub Actions workflow is included at [`docs/ci.example.yml`](docs/ci.example.yml) (copy to `.github/workflows/ci.yml` with a token holding the `workflow` OAuth scope).

4. **Pull Request Checklist**
   - [ ] All code compiles and `pytest -v` passes with 0 failures / 0 skips
   - [ ] `npm run build --prefix frontend` rebuilt `ui/app.html` cleanly with 0 warnings
   - [ ] No dead classes, unused exports, or untracked build artifacts committed
   - [ ] `CHANGELOG.md` and manifest versions updated if releasing a version bump
