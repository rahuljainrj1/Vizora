# Task 08 · Integration QA and responsive regression testing

## Public responsive results

Chrome showed zero document overflow at all eight widths. The Share dialog stayed inside the viewport and Escape returned focus to its trigger. The confirmation fixture focused Cancel on open and restored focus to its trigger on Escape at every width.

| Width | Customer selection | Share dialog | Confirmation fixture |
| ---: | --- | --- | --- |
| 320px | [Selection](selection/selection-320.png) | [Share](selection/share-320.png) | [Confirmation](selection/confirmation-320.png) |
| 360px | [Selection](selection/selection-360.png) | [Share](selection/share-360.png) | [Confirmation](selection/confirmation-360.png) |
| 390px | [Selection](selection/selection-390.png) | [Share](selection/share-390.png) | [Confirmation](selection/confirmation-390.png) |
| 430px | [Selection](selection/selection-430.png) | [Share](selection/share-430.png) | [Confirmation](selection/confirmation-430.png) |
| 768px | [Selection](selection/selection-768.png) | [Share](selection/share-768.png) | [Confirmation](selection/confirmation-768.png) |
| 1024px | [Selection](selection/selection-1024.png) | [Share](selection/share-1024.png) | [Confirmation](selection/confirmation-1024.png) |
| 1280px | [Selection](selection/selection-1280.png) | [Share](selection/share-1280.png) | [Confirmation](selection/confirmation-1280.png) |
| 1440px | [Selection](selection/selection-1440.png) | [Share](selection/share-1440.png) | [Confirmation](selection/confirmation-1440.png) |

## Performance evidence

- Public selection at 390px with 80ms latency, 10 Mbps down and 2 Mbps up reached the document response in 6.57s, DOM ready in 11.54s and usable Share in 24.17s. The two observed product images had finished transferring by 14.04s. A subsequent Playwright sample reached usable Share in 12.73s, with a 5.97s document response and product images finished by 8.87s. Both are development-server samples under host contention. [Timing data](selection/timing-4g.json)
- The instrumented tablet run timed out before it found the canvas. The document began responding at 2.64s. The trace shows the Studio page JavaScript chunk took about 29s and there were no completed texture or HDR requests at the readiness check. A default-compiler retry timed out waiting for the test server. The evidence points to a wait before the renderer mounted. Canvas initialisation and GPU performance remain unverified. [Tablet trace](studio-tablet-retry/studio-performance-measure-bcdf7-g-orbit-on-tablet-emulation/trace.zip)

## Execution and remaining risks

| Area | Outcome |
| --- | --- |
| Unit tests | 16 catalogue tests and seven Design Studio tests passed. |
| Responsive and component browser checks | The consolidated public matrix and throttled route test both passed. Comparison, keyboard controls, confirmation and menu checks passed in the initial run. Cold 320px and 360px tests timed out in separate browser sessions, and direct checks plus the consolidated matrix passed at both widths. |
| Catalogue | The browser suite has a separate Next.js build directory and validates the database before app startup. Its authenticated workflows did not execute. |
| Estimates, customers and sessions | Test cases cover visit creation and archival, onboarding and logout, and an authenticated screenshot matrix. The application browser workflows did not execute because the disposable database was unavailable. |
| Authentication and permission | Separate accounts, tenant isolation, restricted actions, invitation acceptance, revoked shared links and logout state require a healthy test database. The public demo exercised sample selection only. |
| Design Studio | The tablet benchmark reached a developer-server timeout before canvas readiness. Production tablet loading, orbit and current authenticated persistence remain unverified. |
| Physical devices | Physical-device coverage remains outstanding. Touch targets and viewport sizing were checked through desktop Chrome emulation and screenshots. |

**P0** — No P0 failure was observed in the executed checks. Authenticated security and data flows remain open.

**P1** — The first disposable Supabase attempt hit a database port already reserved by another local project. The alternate-port stack did not reach database or Auth readiness during verification. Catalogue and Estimates therefore have no passing authenticated result. The tablet readiness failure also remains open.

**P2** — The cold public run showed test-host timeouts, including one while creating a browser page. The warmed viewport sweep succeeded. The existing Catalogue suite still includes a serial PDF workflow with shared fixture state. A dedicated customer editor, a session-metadata editor and password recovery were not found in the inspected UI. Customer details are entered when creating a session. Team invitation functionality exists and requires local Auth and mail verification.

Shared-route visual coverage on this run is limited to the public demo and the confirmation fixture. The authenticated dashboard, catalogue, editor, sessions, estimate, Design Studio and onboarding screenshot checks require the isolated database. Browser timing currently measures a development build. Targeted lint and TypeScript passed with isolated generated route types. The ordinary typecheck encountered a malformed pre-existing generated validator in the active development tree.

## Reproduce the local database runs

Prerequisites are Node.js, Docker Desktop or another local Docker engine, and Chrome. Catalogue extraction also uses the system tools documented in the repository README. Keep the ordinary development server running if needed. Catalogue and Estimates use ports 3357 and 3361 and their own Next.js build directories.

From the repository root, create a fresh Supabase project outside the working tree. Use a unique project identifier and free local ports when running more than one stack.

```sh
qa_dir="$(mktemp -d /tmp/vizora-qa.XXXXXX)"
npx --yes supabase@2.78.1 init --workdir "$qa_dir"
python3 - "$qa_dir" <<'PY'
from pathlib import Path
import re
import sys

root = Path(sys.argv[1])
config = root / "supabase" / "config.toml"
settings = config.read_text()
settings = re.sub(r'^project_id = ".*"$', f'project_id = "{root.name.replace(".", "-")}"', settings, flags=re.M)
settings = re.sub(r"5432([0-9])", r"5712\1", settings)
config.write_text(settings)
PY
mkdir -p "$qa_dir/supabase/migrations"
cp supabase/schema.sql "$qa_dir/supabase/migrations/20260527000000_base.sql"
cp supabase/migrations/*.sql "$qa_dir/supabase/migrations/"
npx --yes supabase@2.78.1 start --workdir "$qa_dir" \
  -x studio,postgres-meta,imgproxy,edge-runtime,logflare,vector,supavisor \
  > "$qa_dir/start.log" 2>&1
node scripts/run-local-browser-tests.mjs "$qa_dir" catalogue --output output/playwright/task-08/catalogue
node scripts/run-local-browser-tests.mjs "$qa_dir" estimates --output output/playwright/task-08/estimates
npx --yes supabase@2.78.1 stop --workdir "$qa_dir" --no-backup
```

The wrapper reads local keys directly from the CLI and supplies them to the corresponding test process. For manual configuration, set the `CATALOGUE_TEST_` or `ESTIMATE_TEST_` prefix on each of `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY`. Do not copy app credentials into these variables. Each suite checks the loopback endpoint, Auth and its migrated REST table before starting Next.js.

Supabase CLI setup follows the [local development guide](https://supabase.com/docs/guides/local-development/cli/getting-started). The pinned CLI generates the TOML configuration used above.

## Other commands

```sh
npm run test:catalogue
npm run test:studio:unit
npm run test:studio -- studio.e2e --output output/playwright/task-08/studio
npm run test:studio -- studio-performance --grep tablet --output output/playwright/task-08/studio-tablet-isolated
npx playwright test --config playwright.components.config.ts --output output/playwright/task-08/public
```

Screenshots and retained failure traces go into the selected Playwright output directory. Open a trace with `npx playwright show-trace <trace.zip>`. Tablet measurements include document and material resource timing. The public selection measurement uses 80ms network latency, 10 Mbps down, 2 Mbps up and a disabled browser cache. Development server compilation contributes to these measurements.
