# API Testing & Repository Lab Guide

## Running Locally
1. Ensure backend dependencies are installed in `.venv` (`pip install -e ".[dev]"`).
2. Run mocked backend unit & security suites cleanly without calling paid APIs:
   ```powershell
   .\.venv\Scripts\python.exe -m pytest tests/unit/test_providers_and_github.py tests/security/test_security_boundaries.py -v
   ```
3. Run frontend build and UI checks:
   ```powershell
   npm --prefix apps/web run typecheck
   npm --prefix apps/web run test
   npm --prefix apps/web run build
   ```
4. Launch integrated AETHER server & UI:
   ```powershell
   .\.venv\Scripts\python.exe -m backend.aether.main
   ```
   Open `http://127.0.0.1:8420`, sign in, and open **AI Providers**, **API Lab**, or **GitHub Lab** from the top bar.
