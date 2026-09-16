**FULL PROJECT AUDIT — QUIZ APP / WORDARENA**

Ngày audit: **09/08/2026**  
Repository: `D:\projectVibeCode\QuizApp`  
Nhánh/commit được audit: `chore/audit-reconciliation-and-upgrade` / `2d74d45`  
Vai trò đánh giá: Software Architect, Senior Backend Engineer, Senior Frontend Engineer, DevOps/Security Engineer, Product & UI/UX Reviewer  
Trạng thái working tree trước audit: **sạch** (`git status --short` không có output)

# 1. Executive Summary

Quiz App, được định vị trong giao diện là **WordArena**, là một modular monolith local-first có phạm vi sản phẩm lớn hơn một prototype thông thường: quản lý bộ từ vựng, quiz hai chiều, wrong-bank, lịch sử, analytics, spaced repetition, AI explanation/deck generation, import/export, Google OAuth và đồng bộ cloud. Backend Spring Boot tách theo domain tương đối rõ; frontend là static HTML/CSS/JavaScript; dữ liệu local được ưu tiên và cloud sync được bật khi có session.

Kết luận cấp senior: dự án hiện là **MVP đã được harden, portfolio-ready và có khả năng chạy beta có kiểm soát; chưa production-ready**. Cơ sở của kết luận này không phải số lượng chức năng, mà là tổ hợp bằng chứng sau:

- 98 backend tests và 29 frontend Playwright tests đều PASS trong lần audit này; backend package và frontend static build cũng PASS.
- Cơ chế sync đã có contract version, `wordUid`, revision conflict, tombstone, user lock, ownership checks và regression tests; tiến bộ quiz được server tự tính lại thay vì tin dữ liệu client.
- Security baseline tốt cho quy mô hiện tại: OAuth2 session, exact-origin CORS, CSRF cookie/header flow, ownership scoping, production DB guard, Flyway và `ddl-auto=validate`.
- Tuy nhiên, release gate có hai lỗ hổng bằng chứng trực tiếp: control backup/rollback chỉ kiểm tra sự tồn tại của file evidence nên vẫn PASS dù evidence ghi `PARTIAL PASS`; workflow “production env” dùng fixture cố định, không xác minh cấu hình deployment thực tế.
- Sync vẫn gửi/nhận snapshot lớn, chưa có giới hạn request body trước deserialization, chưa phân trang/delta sync và nhiều đường đọc toàn bộ dữ liệu; đây là rủi ro bộ nhớ/latency rõ khi dữ liệu tăng.
- Production verification chưa đóng: audit hiện tại không chạy được Docker PostgreSQL, không có Google OAuth thật, không restore backup dump thật, không smoke authenticated flow trên staging/production.
- Frontend có chất lượng sản phẩm tốt nhưng kiến trúc global-script và các file rất lớn làm tăng regression risk; kiểm tra UI thực tế xác nhận một số thiếu sót về focus, tab semantics và bố cục mobile chật.

Ba rủi ro lớn nhất:

1. **False GO trong release decision** do release gate không kiểm chứng chất lượng evidence và không đọc cấu hình production thực tế.
2. **Bộ nhớ/latency tăng mạnh ở sync và analytics** do full snapshot, payload lớn, tombstone không có retention, full scans và một số truy vấn theo từng item.
3. **Khôi phục dữ liệu và production operation chưa được chứng minh end-to-end**, trong khi thiết bị stale có thể bị chặn push mà chưa có UX giải quyết rõ ràng.

Điểm tổng thể: **7,2/10**. Giá trị portfolio cao; độ sẵn sàng production thấp hơn chất lượng implementation vì còn thiếu bằng chứng vận hành và các control release hiện có thể tạo cảm giác an toàn giả.

# 2. Audit Scope and Limitations

## 2.1 Phạm vi đã kiểm tra

Audit bao phủ:

- toàn bộ source backend dưới `backend/src/main/java` và test dưới `backend/src/test/java`;
- static frontend dưới `frontend/`, gồm HTML, CSS, JavaScript, asset references và luồng UI chính;
- schema tham chiếu, Flyway migrations và entity/repository liên quan;
- Maven, npm/Playwright, Dockerfile, Render/Vercel/Supabase/Google OAuth documentation;
- GitHub Actions, release-gate scripts, smoke scripts và evidence hiện có;
- tài liệu chính trong `README.md`, `docs/` và `AGENTS.md`;
- security, authentication/authorization, data ownership, sync, error handling, logging, accessibility, responsive, maintainability và cost/operations.

Các thư mục/generated output bị loại khỏi nội dung audit: `.git`, `node_modules`, `backend/target`, `target`, `test-results`, `release-gate-artifacts`, binary/generated files và IDE metadata. Thư mục `archive/` chỉ được nhận diện là legacy snapshot, không dùng làm cơ sở kết luận về implementation hiện tại.

## 2.2 Nguyên tắc và bảo vệ dữ liệu

- `git status --short` được chạy trước audit và working tree sạch.
- Không đọc nội dung `.env`, credential store, secret, token hoặc mật khẩu. Audit chỉ kiểm tra tên biến từ example/config/documentation và cách source tham chiếu chúng.
- Không sửa source, config, schema, migration hoặc tài liệu có sẵn; không commit, push, xóa hay đổi tên file.
- Không tạo credential giả để gọi dịch vụ ngoài.
- Mọi kết luận production cần runtime thực đều được phân biệt với test/build tĩnh.

## 2.3 Giới hạn xác minh

| Hạng mục | Trạng thái | Giới hạn |
| --- | --- | --- |
| Backend unit/integration trên H2 | ĐÃ XÁC MINH | 98 tests PASS; không đại diện đầy đủ cho PostgreSQL production |
| Frontend Chromium | ĐÃ XÁC MINH | 29 Playwright tests PASS trên static server |
| UI desktop/mobile | ĐÃ XÁC MINH MỘT PHẦN | Kiểm tra trực quan local ở viewport mặc định và 390×844; backend cloud không chạy |
| PostgreSQL/Flyway hiện tại | BLOCKED | Docker engine trả lỗi permission; chỉ có test H2 và evidence lịch sử trong repo |
| Google OAuth thật | CHƯA XÁC MINH | Không sử dụng OAuth credential/session ngoài |
| Supabase/Render/Vercel production | CHƯA XÁC MINH | Không truy cập deployment hoặc secret thực |
| Backup dump restore | CHƯA XÁC MINH | Evidence hiện có ghi rõ không có dump và chỉ `PARTIAL PASS` |
| AI provider thật | CHƯA XÁC MINH | Không dùng `OPENAI_API_KEY`; fallback và client code được review/test |
| Source-integrity gate local | BLOCKED | Node child process không spawn được Git trong sandbox; lệnh Git trực tiếp vẫn chạy |
| Lint/type check frontend | BLOCKED/THIẾU | `package.json` không định nghĩa lint hoặc typecheck |

Không có nội dung nào trong báo cáo diễn giải “test pass” thành “production pass”.

# 3. Technology and Repository Map

## 3.1 Technology inventory

| Lớp | Công nghệ/phiên bản | Bằng chứng | Nhận xét |
| --- | --- | --- | --- |
| Backend language | Java 17 target | `backend/pom.xml`; Maven compiler output | Audit chạy trên Java runtime 25 nhưng compile release 17 |
| Backend framework | Spring Boot 3.5.14 | `backend/pom.xml` | Security, Web, Data JPA, Validation, Actuator, OAuth2 Client |
| ORM/database migration | Hibernate/JPA, Flyway | `backend/pom.xml`, `backend/src/main/resources/db/migration/` | Production đặt `ddl-auto=validate` |
| Local/test DB | H2 | `backend/src/main/resources/application.properties` | Startup nhanh; có khác biệt dialect so với PostgreSQL |
| Production DB | PostgreSQL/Supabase | `application-prod.yml`, `docs/DEPLOYMENT.md` | Pooler URL/env-driven; chưa xác minh live trong audit này |
| Frontend | HTML5, CSS3, vanilla JavaScript | `frontend/index.html`, `frontend/js/` | Không bundler/framework runtime |
| Frontend test | Playwright 1.60.0, Chromium | `package.json`, `playwright.config.mjs` | 29 tests PASS |
| Authentication | Spring Security OAuth2 Google + `JSESSIONID` | `SecurityConfig.java`, `CurrentUserService.java` | Session cookie cross-site production cần Secure/SameSite=None |
| AI | OpenAI Responses API tùy chọn + rule-based fallback | `backend/src/main/java/com/quizapp/ai/` | Key chỉ ở backend; model/config qua environment |
| Deployment | Docker/Render backend, Vercel static frontend, Supabase PostgreSQL | `backend/Dockerfile`, `docs/deploy.md` | Production evidence chưa hoàn tất |
| CI/CD | GitHub Actions | `.github/workflows/ci.yml`, `production-release-gate.yml` | Có CI và release gate riêng |

## 3.2 Repository tree mức kiến trúc

```text
QuizApp/
├─ .github/workflows/
│  ├─ ci.yml
│  └─ production-release-gate.yml
├─ backend/
│  ├─ pom.xml
│  ├─ Dockerfile
│  └─ src/
│     ├─ main/java/com/quizapp/
│     │  ├─ auth/       # /api/me, profile, CSRF
│     │  ├─ config/     # Security, CORS, OAuth, request IDs, metrics
│     │  ├─ user/       # AppUser, repository, current-user mapping
│     │  ├─ vocab/      # CRUD, sync, quiz history, progress, achievements
│     │  ├─ review/     # spaced repetition queue/answers
│     │  ├─ analytics/  # overview, trends, weak words, tag metrics
│     │  ├─ ai/         # explanation/deck generation, rate limit, fallback
│     │  ├─ health/     # public health and summary
│     │  └─ shared/     # error envelope/global exception handling
│     ├─ main/resources/
│     │  ├─ application*.yml/properties
│     │  └─ db/migration/V1__...V4__...
│     └─ test/java/com/quizapp/
├─ frontend/
│  ├─ index.html, login.html
│  ├─ css/
│  ├─ js/
│  │  ├─ config.js, storage.js, app.js
│  │  ├─ vocab.js, quiz.js, review-today.js
│  │  ├─ analytics-dashboard.js, learning-studio.js
│  │  └─ ai-explain.js, ai-deck-generator.js, ...
│  └─ images/, sounds/
├─ database/schema.sql
├─ docs/
├─ scripts/production-release-gate/
├─ tests/smoke.spec.js
├─ package.json
└─ playwright.config.mjs
```

## 3.3 Domain/module responsibilities

| Module | Trách nhiệm chính | Boundary hiện tại |
| --- | --- | --- |
| `auth`/`user` | Session identity, profile, mapping Google subject/email sang `AppUser`, admin gate | Đúng tầng; `CurrentUserService` là điểm trung tâm ownership identity |
| `vocab` | Vocabulary CRUD, sync snapshot/revision/tombstone, quiz result, wrong bank, achievements | Phạm vi lớn; `VocabularyService` và `SyncService` còn nhiều trách nhiệm |
| `review` | SRS queue và cập nhật lịch review | Tách domain tốt; queue hiện xử lý in-memory |
| `analytics` | Tổng hợp overview/trend/weak/tag/review pressure | Tách API tốt; query/computation chưa tối ưu data lớn |
| `ai` | Prompt/client/fallback/rate limiting cho giải thích và deck | Key backend-only; failure graceful |
| `config`/`health`/`shared` | Security, CORS, CSRF, request metrics, health, error envelope | Cross-cutting tương đối rõ |
| Frontend core | Auth guard, local/cloud state, navigation, sync, import/export | `app.js` đang là coordinator quá lớn |
| Frontend feature scripts | Vocabulary, quiz, review, analytics, learning studio, AI | Tách theo feature nhưng dùng global mutable state/load order |

## 3.4 External services

- Google OAuth 2.0: authentication và identity subject/email.
- PostgreSQL/Supabase: production persistence.
- Render: backend container/runtime.
- Vercel: static frontend origin.
- OpenAI Responses API: tùy chọn cho wrong-answer explanation và deck generation.
- GitHub Actions: CI/release gate.
- Browser Speech APIs: text-to-speech/speech-related UX nếu browser hỗ trợ.

# 4. Architecture and Data Flow

## 4.1 Kiến trúc tổng thể

Kiến trúc phù hợp với nhóm nhỏ: **static SPA-like frontend + Spring Boot modular monolith + relational database**. Frontend không phải SPA framework nhưng dùng một app shell và chuyển page bằng JavaScript. Backend API không version prefix; tất cả domain routes nằm dưới `/api`.

```text
Browser UI
  ├─ localStorage theo account/guest
  ├─ feature scripts (vocab/quiz/review/analytics/studio)
  └─ config.js requestJson(credentials + CSRF)
           │
           ▼
Spring Security / CORS / CSRF / Session
           │
           ▼
Controller → Service → Repository → JPA/Flyway → H2 hoặc PostgreSQL
           │
           ├─ Google OAuth (login only)
           └─ OpenAI API (optional, backend only)
```

Ưu điểm chính là operational simplicity: không có broker/cache/microservice phải vận hành. Hạn chế chính là frontend dependency bằng global state và sync snapshot lớn.

## 4.2 Data flow UI → API → database → UI

Ví dụ tạo từ:

1. Form trong `frontend/index.html` được xử lý bởi `frontend/js/vocab.js`.
2. Dữ liệu được normalize và lưu local để local-first tiếp tục hoạt động.
3. Khi authenticated, `frontend/js/app.js:746-759` gọi direct vocabulary API thông qua helper ở `frontend/js/config.js` với `credentials: include` và CSRF cho unsafe request.
4. `VocabularyController.create()` tại `backend/src/main/java/com/quizapp/vocab/VocabularyController.java:35-37` nhận `@Valid WordRequest`.
5. `VocabularyService` kiểm tra duplicate/ownership, ghi entity qua repository và trả `WordDto`.
6. Client merge response về local state, render lại và có thể chạy snapshot sync để reconcile.

Quiz result:

1. `frontend/js/quiz.js` tạo answer list.
2. `/api/quiz-results` nhận tối đa 500 answer (`QuizResultRequest.java:35-36`).
3. `VocabularyService.recordQuizResult()` tại `VocabularyService.java:145-218` tra từ thuộc user, tự xác định correctness/progress và ghi history/wrong-bank/achievements.
4. Snapshot/progress mới quay về UI. Đây là điểm mạnh bảo mật: client không thể tự khai tăng XP/mastery chỉ bằng trường server-managed.

## 4.3 Authentication and authorization flow

1. `login.html` điều hướng tới `/oauth2/authorization/google` trên backend.
2. Google callback về `/login/oauth2/code/google`; Spring Security lưu authentication trong session `JSESSIONID`.
3. OAuth success handler redirect về frontend URL đã cấu hình.
4. Frontend gọi `/api/me` với cookie; route này công khai và trả `{authenticated:false}` nếu không có session (`AuthController.java:26-33`).
5. Các route domain yêu cầu authentication theo `SecurityConfig.java:111-145`.
6. `CurrentUserService` resolve user theo Google subject, fallback email cho migration identity và tạo account khi cần.
7. Service/repository luôn nhận `AppUser` hiện tại hoặc `userId`, hạn chế IDOR/cross-user read/write; admin sample import gọi `requireAdmin` riêng.
8. Unsafe request cần CSRF token cookie/header; logout là POST `/logout` (`SecurityConfig.java:146-153`).

Rủi ro còn lại: CSP phải cho phép inline script/style vì HTML dùng nhiều inline handler; public metrics tăng attack surface; end-to-end OAuth production chưa được xác minh trong audit này.

## 4.4 Sync flow và conflict semantics

### Pull

- `/api/snapshot` gọi `SyncService.snapshot()`; server trả revision, toàn bộ live vocabulary, tombstones, wrong-bank/progress/achievement và 10 quiz history gần nhất (`SyncService.java:135-163`).
- Client áp tombstone trước, merge theo `wordUid`, có nhánh nhận diện legacy English key (`frontend/js/app.js:475-544`).
- Snapshot được lưu local theo account; guest data có migration riêng trong `frontend/js/storage.js`.

### Push

- Client gửi `contractVersion`, `expectedRevision`, toàn bộ vocabulary, pending deletions và vẫn gửi trường legacy `wrongWords` (`frontend/js/app.js:654-680`).
- Server lock user, so expected revision, deduplicate UID, áp deletion/tombstone trước, upsert live words, tăng revision một lần nếu state đổi (`SyncService.java:75-112`).
- Contract/revision mismatch trả lỗi chuyên biệt; 409 làm client pull rồi retry một lần (`frontend/js/app.js:683-689`).

### Delete handling

- Delete dùng stable `wordUid`; server tạo tombstone kể cả nhánh delete trực tiếp và giữ `legacyWordId` khi có.
- Client có pending-delete queue với retry 0 giây, 30 giây, 5 phút và 1 giờ; item còn lỗi được giữ lại và status cảnh báo (`frontend/js/app.js:304-351`).
- Đây là thiết kế tốt hơn “last write wins” đơn giản vì tránh từ đã xóa sống lại trên thiết bị khác.

### Conflict resolution

- Revision là optimistic concurrency boundary ở cấp user.
- Merge từng field ưu tiên object mới hơn theo timestamp, giữ field trống từ bản còn lại; legacy key được nâng lên stable UID.
- Server-managed progress không lấy từ payload client.
- Không có UI conflict diff cho hai thay đổi cạnh tranh cùng field; lựa chọn cuối cùng vẫn phụ thuộc timestamp/merge rule.

### Retry/failure recovery

- Direct delete có queue/backoff.
- Sync conflict có pull + một retry.
- Khi lần sync thành công cuối đã quá 7 ngày và cloud mới hơn, stale guard chặn push để bảo vệ cloud (`frontend/js/app.js:271-288`). Đây là fail-safe đúng hướng nhưng hiện không có flow giúp người dùng export, review diff, chọn local/cloud rồi resume.
- Local-first giữ app usable khi backend không có; trong UI audit với backend tắt, dữ liệu local vẫn hiển thị nhưng status liên tục báo cloud unavailable.

### Nguy cơ mất/ghi đè dữ liệu

- Snapshot/full merge và tombstone giảm nguy cơ resurrection.
- Stale guard giảm nguy cơ thiết bị cũ ghi đè cloud nhưng có thể làm thay đổi local bị “kẹt” không sync.
- `localStorage` không phải backup bền vững; xóa site data, browser profile hoặc quota failure có thể làm mất local-only data.
- Tombstone không có retention/compaction và snapshot không có pagination/delta; footprint tăng theo lịch sử xóa.

# 5. Current Product Capabilities

Trạng thái dưới đây được đối chiếu UI, controller/service, persistence và test; không chỉ chép README.

| Chức năng | Trạng thái | Bằng chứng chính | Ghi chú |
| --- | --- | --- | --- |
| Vocabulary CRUD local | ĐÃ XÁC MINH | `vocab.js`, `storage.js`, Playwright tests | Add/edit/delete/filter/render được chạy qua Chromium |
| Vocabulary CRUD cloud | CÓ CODE NHƯNG CHƯA CHẠY THỬ production | `VocabularyController.java:30-57`, service tests | Backend test PASS; không có OAuth/live DB |
| Account-scoped local storage | ĐÃ XÁC MINH qua code/test | `storage.js:98-175`, frontend tests | Dùng normalized account key; guest migration có giới hạn |
| Google login/session/logout | CÓ CODE NHƯNG CHƯA CHẠY THỬ | `SecurityConfig.java`, `login.js`, security tests | OAuth thật CHƯA XÁC MINH |
| Profile update | CÓ CODE NHƯNG CHƯA CHẠY THỬ end-to-end | `AuthController.java:35-55`, profile UI | Validation/sanitize có test backend |
| Full sync/revision/tombstone | ĐÃ XÁC MINH ở test | `SyncService.java`, `SyncService*Tests`, frontend sync tests | Không xác minh multi-device production |
| Pending delete retry | ĐÃ XÁC MINH qua test/code | `app.js:304-351`, Playwright stale/delete tests | Backoff tồn tại; không có background service worker |
| Quiz hai chiều/random | ĐÃ XÁC MINH | `quiz.js`, `smoke.spec.js` | Auto speak phụ thuộc browser API |
| Server-authoritative quiz result | ĐÃ XÁC MINH | `VocabularyService.java:145-218`, service/security tests | Có giới hạn 500 answers |
| Wrong-bank/favorite/focus practice | ĐÃ XÁC MINH MỘT PHẦN | `quiz.js`, `vocab.js`, `/api/wrong-words` | Cloud wrong bank server-generated; client vẫn gửi field legacy không dùng |
| Quiz history/progress/achievements | ĐÃ XÁC MINH ở test | `/api/quiz-history`, `/progress`, `/achievements`; studio UI | UI local được quan sát; cloud live chưa chạy |
| Spaced repetition review | ĐÃ XÁC MINH ở test | `ReviewController.java:29-46`, `SpacedRepetitionService` | Queue scale chưa tối ưu |
| Analytics dashboard | ĐÃ XÁC MINH MỘT PHẦN | 5 analytics endpoints, `analytics-dashboard.js` | Logic backend test; UI live cloud không chạy |
| AI wrong-answer explanation | CÓ CODE NHƯNG CHƯA CHẠY PROVIDER | `AiExplanationController`, client/fallback tests | Rule-based fallback giữ chức năng khi thiếu key |
| AI deck generation | CÓ CODE NHƯNG CHƯA CHẠY PROVIDER | `AiDeckGeneratorController`, `OpenAiDeckGeneratorClient` | JSON schema/rate limit có code; provider thật chưa gọi |
| Import/export JSON | ĐÃ XÁC MINH MỘT PHẦN | `app.js:1590-1750`, UI buttons | Export khả dụng; import replace/merge dựa confirm dialog |
| CSV bulk import | CÓ CODE, UI CÓ | `learning-studio.js`, Studio shortcut | `docs/product.md` vẫn để CSV trong roadmap, bị lỗi thời |
| Starter samples | ĐÃ XÁC MINH local; admin cloud có code | `app.js`, `/api/admin/sample-words` | Cloud endpoint cần admin role |
| Health/metrics/request IDs | ĐÃ XÁC MINH ở backend tests | `HealthController`, metrics/filter tests | External monitoring/alert chưa chứng minh |
| Backup/restore | MỘT PHẦN | docs và gate scripts | Không có backup artifact restore; evidence ghi `PARTIAL PASS` |

Không tìm thấy implementation hoàn chỉnh cho: conflict-resolution UI có diff/choice; delta sync/pagination; automated real backup restore; complete API specification; external alerting. Đây là thiếu hụt kỹ thuật/vận hành, không phải tính năng quảng bá sai trong UI.

# 6. Code Structure and Complexity Findings

## 6.1 Source size signals

Số dòng lấy trực tiếp bằng `Get-Content`; đây là tín hiệu review, không phải kết luận tự động.

| File/class/component | Số dòng gần đúng | Trách nhiệm hiện tại | Vấn đề | Có cần tách? | Cách tách phù hợp |
| --- | ---: | --- | --- | --- | --- |
| `frontend/css/modern.css` | 4.428 | Theme, layout, components, pages, responsive overrides | Nhiều concern và override; khó biết rule thắng | Có, dần dần | Tách token/layout/component/page; giữ load order tương thích |
| `frontend/js/app.js` | 1.833 | Auth, sync, navigation, profile, import/export, dashboard, bootstrap | Coordinator + state + I/O + UI, regression radius cao | Có | `sync-client`, `session`, `backup-import`, `navigation`, app bootstrap |
| `frontend/css/design-system.css` | 1.576 | Design-system style | Không được link từ HTML hiện tại | Có thể loại sau xác minh | Trước tiên lập CSS usage test; không xóa trong audit |
| `frontend/js/learning-studio.js` | 1.460 | Modal, profile, history, badge, focus, deck, AI deck, CSV | God feature module | Có | Mỗi tab một module + modal shell/focus manager |
| `frontend/index.html` | 1.212 | Toàn bộ app shell và templates | DOM lớn, inline handlers, CSP bị buộc nới | Có, có kiểm soát | Template/partial build step hoặc DOM factory theo feature |
| `tests/smoke.spec.js` | 1.050 | 29 e2e/regression scenarios | Một file test lớn, fixture state chồng chéo | Có | Theo domain: auth/sync/vocab/quiz/a11y/release UX |
| `frontend/js/vocab.js` | 897 | CRUD, filter, render table/edit/detail | Render và business state trộn | Có | view-model/filter + row renderer + edit form |
| `frontend/js/quiz.js` | 681 | Question, speech, answer, score, review | Long functions, nhiều DOM mutation | Có | quiz state machine + renderers + persistence adapter |
| `frontend/js/review-today.js` | 642 | Queue, render, submit, status | Queue/service/UI trộn | Nên | API/local adapter + queue renderer |
| `SyncService.java` | 463 | Snapshot, push, validation, tombstone, merge | Transaction tốt nhưng nhiều algorithm/queries | Nên | Sync command service + snapshot query + merge policy |
| `VocabularyService.java` | 457 | CRUD, quiz record, starter import, delegation | Nhiều use case không cùng thay đổi | Nên | CRUD service + quiz recording + starter catalog |
| `LearningAnalyticsService.java` | 325 | Năm loại analytics | Repeated load/scan | Nên khi scale | Query projections/aggregates theo endpoint |
| `OpenAiDeckGeneratorClient.java` | 305 | Prompt/schema/HTTP/parse/error | Dài nhưng cohesive hơn các file trên | Chưa cần gấp | Chỉ tách schema/parser khi thay đổi độc lập |
| `SecurityConfig.java` | 291 | Security chain, headers, OAuth, CORS, CSRF | Dài nhưng là composition root | Không ưu tiên | Chỉ tách properties/handlers nếu test giữ nguyên |

## 6.2 Long method/function signals

Brace-based scan được dùng như tín hiệu gần đúng; JavaScript dynamic syntax có thể làm số dòng lệch nhẹ.

| Function/method | Dòng gần đúng | Nhận xét |
| --- | ---: | --- |
| `vocab.js::renderDisplayRow` | 134 | Tạo toàn bộ row, status, menu và action binding; khó unit test |
| `review-today.js::renderQueue` | 97 | Empty/loading/queue/card/event handling cùng một hàm |
| `quiz.js::loadQuestion` | 94 | Chọn câu, mode, answer options, speech và DOM state |
| `learning-studio.js::generateAiDeck` | 88 | Validation, network, response mapping, status và render |
| `vocab.js::renderEditRow` | 82 | Form markup + validation + persistence trong row |
| `app.js::initProfileEditor` | 77 | Modal lifecycle, form, state, request và feedback |
| `VocabularyService.recordQuizResult` | 74 | Verify answers, stats, wrong bank, XP, history, achievement |
| `quiz.js::renderReviewList` | 73 | Review state và DOM generation |
| `quiz.js::finishQuiz` | 69 | Score, local/cloud persistence, UI transitions |
| `app.js::syncCloudNow` | 61 | Payload, revision conflict, retry, status, merge |
| `LearningAnalyticsService.overview` | 58 | Nhiều aggregate và gọi các hàm lại load data |

## 6.3 Structural assessment

- **God component/service:** `app.js` và `learning-studio.js` là hai hotspot rõ nhất. Chúng không chỉ dài mà còn có nhiều lý do thay đổi độc lập.
- **Business logic sai tầng:** một phần merge/conflict policy nằm trong frontend `app.js`; server có policy riêng. Hai phía phải tiến hóa đồng bộ theo contract nhưng chưa có shared conformance fixtures.
- **Tight coupling:** frontend phụ thuộc load order của 17 script globals cuối `index.html`; tên global như `vocab`, `wrongWords`, `showAppPage`, `toast` tạo implicit dependency.
- **Duplicate/unused style:** `design-system.css` và `login-modern.css` không được link trong HTML hiện tại; `modern.css` chứa nhiều rule/override trùng ý. Chưa xóa vì cần CSS coverage/visual regression trước.
- **Dead code:** chỉ kết luận “dường như không được sử dụng” cho hai CSS trên; chưa đủ bằng chứng để gọi toàn bộ file dead vì có thể được tham chiếu ngoài HTML hiện tại.
- **Circular dependency:** không phát hiện circular dependency Java rõ ràng; frontend global scripts làm dependency graph khó chứng minh tĩnh. Trạng thái: CHƯA XÁC MINH hoàn toàn.
- **Khó unit test:** DOM renderer lớn, global state và trực tiếp gọi browser APIs; backend testable hơn nhờ constructor injection.
- **Regression hotspots:** sync/import, quiz finish/record, learning studio modal, CSS override chain và app bootstrap.

Một số file dài vẫn hợp lý: `SecurityConfig` là composition root có test security; `OpenAiDeckGeneratorClient` tập trung vào một integration boundary. Không nên tách chúng chỉ vì vượt 300 dòng.

# 7. Documentation Audit

## 7.1 Documentation register

| Tài liệu/nội dung | Phân loại | Bằng chứng và nhận xét |
| --- | --- | --- |
| `README.md` product status | ĐÚNG | Nêu conditional readiness, không tự nhận production-ready; khớp audit |
| `docs/ARCHITECTURE.md` | ĐÚNG/THIẾU | Luồng chính đúng; cần thêm stale-device recovery và cost model của full snapshot |
| `docs/API.md` | THIẾU | Mô tả CSRF/sync/CRUD nhưng thiếu schema/status đầy đủ cho analytics, review, AI, health/profile; chưa có OpenAPI |
| `docs/TESTING.md` migration | LỖI THỜI | `docs/TESTING.md:102` ghi V1→V3 trong khi migrations/evidence đã tới V4 |
| `docs/TESTING.md` historical baseline | ĐÚNG nhưng dễ hiểu nhầm | Phần đầu phân biệt historical; thông tin build script undefined đã lỗi thời nếu đọc rời ngữ cảnh |
| `docs/product.md` roadmap | LỖI THỜI | `docs/product.md:56` còn để CSV import/export trong roadmap dù Studio có CSV UI/code |
| `docs/product.md` data model | THIẾU | Chưa phản ánh stable UID, tombstone, enriched fields, AI deck và review/analytics hiện tại |
| `docs/backend-postgres.md` auth statement | MÂU THUẪN | `:75` nói mọi app API trừ OAuth cần auth; thực tế `/api/health`, `/api/csrf`, `/api/me`, một số actuator endpoint công khai |
| `docs/deploy.md` | ĐÚNG phần lớn | Chi tiết env, OAuth, health, metrics, V4; có cả hướng dẫn lịch sử và hiện tại nên khó tra cứu đường triển khai duy nhất |
| `docs/DEPLOYMENT.md` | ĐÚNG/THIẾU BẰNG CHỨNG | Runbook/rollback trigger tốt; chưa có bằng chứng restore backup thật |
| `docs/restore-rehearsal-evidence.md` | ĐÚNG và minh bạch | `:13-23`, `:54-63` ghi rõ không có dump, không health smoke, `PARTIAL PASS` |
| `docs/PRODUCTION_RELEASE_GATE.md` | ĐÚNG về intent | Intent tốt nhưng script implementation không enforce chất lượng evidence |
| `database/schema.sql` | ĐÚNG như reference | Không phải migration source of truth; Flyway mới là nguồn production |
| Environment variables | THIẾU nhẹ | Các biến chính có trong deploy/examples; chưa có một generated matrix duy nhất gồm owner/default/sensitivity/required-by-profile |
| Backup/restore/rollback | MỘT PHẦN | Runbook có; rehearsal không restore backup artifact |
| Troubleshooting | ĐÚNG phần lớn | `docs/deploy.md`, `DEPLOYMENT.md` có health/OAuth/CORS/Flyway diagnostics |

## 7.2 Những phần chỉ rõ trong code nhưng chưa được tài liệu hóa đủ

- Exact response/error contracts cho analytics/review/AI và conflict/upgrade responses.
- Ý nghĩa đầy đủ của stale-device threshold 7 ngày và cách người dùng khôi phục local changes.
- `wrongWords` trong sync request là legacy/ignored server-side nhưng client vẫn gửi.
- Ownership/query guarantees theo endpoint.
- Giới hạn payload trước deserialization và capacity envelope thực tế.
- Focus/keyboard behavior của modal/tab system.

## 7.3 Setup local

Hướng dẫn đủ để người có Java/Node chạy H2 backend và static frontend, nhưng chưa hoàn toàn “one path”: tài liệu vừa chứa H2 quick start, PostgreSQL, Docker, Render direct settings và lịch sử incident. Nên có một quick-start canonical, còn các biến thể chuyển sang runbook riêng.

# 8. Backend Assessment

## 8.1 Layering và separation of concerns

Controllers mỏng, chủ yếu resolve current user, validate DTO và gọi service. Entity không bị trả trực tiếp; DTO được dùng cho profile, vocabulary, sync, review và analytics. Constructor injection và repository boundaries giúp test tốt.

Điểm cần cải thiện là service concentration: `VocabularyService` quản cả CRUD, quiz recording, sample import và delegation; `SyncService` quản snapshot, validation, tombstone, conflict, merge. Việc tách nên theo use case, không theo “mỗi class dưới N dòng”.

## 8.2 Validation và error semantics

- `WordRequest` có size bounds cho text fields; quiz request giới hạn 500 answers; sync list giới hạn 5.000 và nested `@Valid` cho vocabulary/deletion (`SyncRequest.java:13-24`).
- `GlobalExceptionHandler` trả envelope cho validation, access denied, conflict, AI rate limit và generic 500.
- Validation log đang dùng prefix `[AUTH]` cho nhiều lỗi request không liên quan auth (`GlobalExceptionHandler.java:30-64`), làm triage log kém chính xác.
- List limit không thay thế request body byte cap: JSON phải được đọc/deserialized đủ trước khi bean validation chặn. Đây là gap quan trọng với hosting 512 MB.

## 8.3 Transaction, concurrency và idempotency

- Sync transaction lock user và so revision trước mutation; revision chỉ tăng khi state đổi.
- Review answer lock user và query word theo ownership.
- Unique constraints `(user_id, eng)` và `(user_id, word_uid)` bảo vệ duplicate ở DB (`VocabularyWord.java:23-26`).
- Tombstone/direct delete có idempotent paths và tests.
- Quiz submission chưa có idempotency key: client/network retry có thể tạo lịch sử/XP lặp nếu cùng request được chấp nhận hai lần. Chưa thấy failure reproduction trong audit, nên đây là rủi ro trung bình cần test trước khi nâng severity.

## 8.4 Authentication/authorization

- Session OAuth phù hợp browser app; không có JWT complexity không cần thiết.
- Route protection và ownership scoping nhìn chung đúng.
- Admin privilege chỉ dùng cho sample import.
- CORS dùng explicit origin list và credentials; không wildcard production.
- CSRF dùng cookie repository/header, có regression tests cho missing/invalid/valid token.
- CSP vẫn có `'unsafe-inline'` ở script/style (`SecurityConfig.java:77-78`) do kiến trúc HTML/CSS hiện tại.

## 8.5 Query, pagination và scalability

- `SpacedRepetitionService.queue()` load danh sách rồi sort/limit in-memory (`:47-54`).
- Analytics tạo nhiều aggregate từ full word/history lists; `overview` gọi các nhánh có thể đọc/lặp dữ liệu lại.
- `VocabularyService.recordQuizResult()` xử lý từng answer và lookup theo English; tối đa 500 items có thể sinh nhiều round-trip.
- Snapshot trả full live words và tombstones; tombstone không có compaction policy.
- Không có pagination cho vocabulary/history/analytics lists ở API hiện tại.

Ở quy mô cá nhân/vài nghìn từ, đây chưa phải sự cố. Trigger refactor nên dựa trên p95 latency, heap và row count, không dựa trên “có thể scale”.

## 8.6 Date/time

Persistence dùng `Instant` ở nhiều chỗ, là lựa chọn tốt. Analytics convert bằng `ZoneId.systemDefault()` (`LearningAnalyticsService.java:284`), nên “ngày” có thể khác giữa local, Render UTC và người dùng Asia/Saigon. Cần định nghĩa product timezone hoặc truyền timezone user.

## 8.7 Logging/observability

- Có request ID filter, request metrics, health/summary counters và structured-ish prefixes.
- Sync log count/revision, không log payload raw; AI code không đưa key vào frontend.
- Public `/actuator/metrics/**` được permit (`SecurityConfig.java:123-124`), tài liệu cũng ghi đây là policy cần chủ ý.
- Chưa thấy external alert config/SLO owner/evidence rằng OOM, 5xx hoặc sync conflict threshold thực sự đánh thức người duy trì.

## 8.8 API compatibility

Sync có contract version và client-upgrade response, tốt hơn API “silent drift”. Phần API còn lại chưa version. Với một frontend duy nhất deploy cùng nhịp, chưa cần `/v1`; cần contract tests và backwards-compatible DTO discipline trước.

# 9. Frontend and UI/UX Assessment

## 9.1 Kiểm tra UI thực tế

Audit chạy static frontend trên local server bằng browser ở desktop mặc định và mobile 390×844.

Kết quả quan sát:

- Dashboard desktop có hierarchy rõ, số liệu, CTA và focus card dễ đọc; dark theme nhất quán.
- Mobile không có document-level horizontal overflow; vocabulary table rộng 680 px nằm trong parent `overflow-x:auto`, không đẩy toàn trang.
- UI vẫn dùng được khi backend tắt và local data vẫn hiển thị.
- Không có console error/warn quan sát được trong lượt browser audit.
- Full-page screenshot của browser với layout có vùng scroll cố định bị lặp/blank; viewport screenshot bình thường. Đây được coi là limitation của capture, không kết luận là app render lặp.

## 9.2 Information architecture/navigation

Sáu workspace page và nhóm Tools cho thấy phạm vi sản phẩm. Desktop sidebar dễ hiểu; mobile chuyển toàn bộ thành lưới button trên đầu trang. Ở 390 px, nhiều control cùng hiện khiến first viewport bị chiếm đáng kể và text như cloud status bị cắt/chật.

Nút profile có accessible name “Vocabulary”, trùng với navigation button “Vocabulary”; screen-reader/voice-control khó phân biệt. Current page chỉ có CSS active state, không có `aria-current` trong DOM audit.

## 9.3 Loading/empty/error/offline

- Empty-state và CTA tồn tại trong dashboard/vocab/review/AI.
- Cloud unavailable hiển thị retry status; local-first vẫn hoạt động.
- Trong môi trường backend không chạy, status “Cloud session is temporarily unavailable. Retrying…” chiếm diện tích lớn và có thể làm user guest tưởng dữ liệu lỗi.
- Stale sync có copy bảo vệ dữ liệu nhưng thiếu recovery wizard/diff/export-first action.
- Import JSON dùng native confirm với “OK = Replace / Cancel = Merge”; đây là quyết định dữ liệu quan trọng nhưng affordance dễ nhầm và không ép backup trước replace.

## 9.4 Accessibility

Điểm tốt:

- `lang`, viewport, nhiều label, `aria-live`, dialog roles, keyboard Escape và `prefers-reduced-motion` có mặt.
- Visible form selects được browser audit kiểm tra đều có label/aria association.
- Focus-visible styles tồn tại.

Vấn đề xác minh được:

- Learning Studio overlay mở nhưng focus vẫn ở nút opener, không chuyển vào dialog.
- Container có `role="tablist"` nhưng bảy button con không có `role="tab"`, `aria-selected` hoặc association với tabpanel.
- Không thấy focus trap dùng chung cho profile/preview/studio/challenge; Escape của Studio hoạt động và focus vẫn ở opener, nhưng keyboard traversal trong modal chưa được quản lý chuẩn.
- Current navigation không có `aria-current`; profile trigger và Vocabulary nav trùng accessible name.

## 9.5 UI issue scenarios

| Màn hình/component | Kịch bản tái hiện | Tác động | Đề xuất | Cần designer? |
| --- | --- | --- | --- | --- |
| Learning Studio modal | Mở Studio → Open Learning Studio → kiểm tra active element | Keyboard/screen-reader không vào nội dung modal | Focus first heading/close, trap Tab, restore focus, `aria-describedby` | Frontend tự xử lý; designer không bắt buộc |
| Studio tabs | Inspect `role=tablist` children | Screen reader không nhận tab state | `role=tab`, `aria-selected`, roving tabindex, `tabpanel` linkage | Frontend tự xử lý |
| Mobile header/nav | 390×844, backend offline | First viewport chật, status dài bị clip | Collapsible Tools, status wrap/truncate có details, sticky compact nav | Designer hữu ích nhưng không bắt buộc |
| Profile trigger | So sánh hai button tên “Vocabulary” | Voice/screen reader ambiguous | Accessible name “Open profile for …” | Frontend tự xử lý |
| Import replace | Import JSON, chọn OK/Cancel | Người dùng có thể hiểu nhầm replace/merge | Custom dialog với hai button rõ, summary và “Export backup first” | Designer hữu ích |
| Stale sync | Cloud mới hơn, last sync >7 ngày | Local changes bị kẹt và user không biết cách cứu | Recovery screen: export, compare, use cloud, merge, support details | Designer + frontend/backend phối hợp |

## 9.6 Performance

Không có framework bundle lớn; static assets và vanilla JS giúp first-load đơn giản. Đổi lại, `index.html` tải 17 scripts và CSS lớn; app render nhiều DOM row trực tiếp, không virtualization. Vocabulary table với hàng nghìn items và full local snapshot sẽ chậm. Chưa có measured Web Vitals/Lighthouse trong audit, nên mọi con số performance cụ thể là CHƯA XÁC MINH.

# 10. Database, Security and Data Safety

## 10.1 Database/migrations

- V1–V4 Flyway migrations tồn tại; V2 thêm sync revision, V3 stable word UID/tombstone, V4 legacy word ID index/mapping.
- Production profile dùng Flyway và Hibernate validate; production safety guard có test để tránh H2/DDL unsafe.
- Entity unique constraints bảo vệ duplicate per-user.
- `database/schema.sql` là reference/manual aid, không nên apply thay Flyway.
- Audit hiện tại không chạy actual PostgreSQL do Docker permission, nên dialect/index/migration runtime hiện tại là CHƯA XÁC MINH.

## 10.2 Security assessment

| Control | Đánh giá | Bằng chứng/giới hạn |
| --- | --- | --- |
| Authentication | Tốt cho browser app | OAuth2 session; live Google chưa test |
| Authorization/ownership | Tốt | Current user passed into service/repository; cross-user tests |
| CSRF | Tốt | Cookie/header flow và negative/positive tests |
| CORS | Tốt nếu env đúng | Explicit origins; production env thực chưa được gate kiểm tra |
| Input validation | Khá | Field/list bounds; thiếu pre-deserialization body byte cap |
| Secret handling | Khá | Key/env backend-only; secret scan PASS; không đọc `.env` |
| CSP/security headers | Trung bình-khá | Headers có; `'unsafe-inline'` làm giảm XSS defense-in-depth |
| Rate limiting | Phù hợp một instance | In-memory per feature; không shared giữa replicas, nhưng chưa cần distributed limiter |
| SQL injection | Tốt | JPA/repositories, không thấy raw SQL ghép input trong source chính |
| Sensitive logging | Khá | Không thấy payload/key log; cần tiếp tục redaction tests |
| Metrics exposure | Cần quyết định | Public metric names/series; health không lộ detail |

## 10.3 Data safety

Điểm mạnh: tombstone, revision, transaction, user lock, server-authoritative progress, import/export và docs rollback. Gap: backup restore chưa chứng minh; localStorage không durable; stale recovery thiếu; tombstone growth; no body byte cap; no idempotency key cho quiz submission.

Không có bằng chứng trực tiếp về data breach hoặc current data loss. Các issue S3/S4 bên dưới chấm theo hậu quả khả dĩ và bằng chứng control thiếu, không tuyên bố đã xảy ra sự cố.

# 11. Testing, CI/CD and Deployment

## 11.1 Commands run trong audit

| Lệnh | Kết quả | Thời gian gần đúng | Phạm vi/giới hạn |
| --- | --- | ---: | --- |
| `backend\mvnw.cmd test` | PASS | 34,6 giây | 98 tests, 0 fail/error/skip; H2, Java runtime 25/release 17 |
| `npm run test:frontend` | PASS | 31,1 giây | 29 Chromium Playwright tests |
| `npm run build:frontend` | PASS | 7,3 giây | Static asset/parse validation; không phải bundler production runtime |
| Node `--check` cho 17 file `frontend/js/*.js` | PASS | 7,9 giây | Syntax check toàn bộ frontend JS |
| `backend\mvnw.cmd clean package -DskipTests` | PASS | 13,4 giây | Tạo jar; tests được chạy riêng trước đó |
| `npm run gate:secret-scan` | PASS | <1 giây | Không hiển thị secret; scanner scope theo script |
| `npm run gate:source-integrity` | BLOCKED | <1 giây | Node không spawn Git trong sandbox; Git direct vẫn hoạt động |
| `npm run gate:backup-rollback` | PASS nhưng control sai | <1 giây | Tái hiện false-positive: evidence vẫn `PARTIAL PASS` |
| `docker version` | BLOCKED | <1 giây | Permission denied tới Docker Desktop engine |
| Lint | BLOCKED/THIẾU | — | Không có script/config lint |
| Type check | BLOCKED/THIẾU | — | Vanilla JS, không có TypeScript/JSDoc typecheck pipeline |
| UI browser desktop/mobile | PASS MỘT PHẦN | khoảng 10 phút | Static local; backend cloud/OAuth không chạy |

## 11.2 Test quality

98 backend tests và 29 e2e tests là điểm mạnh thực sự. Coverage quan trọng gồm CSRF, auth, ownership, sync revision/tombstone, forged progress, production DB guard, AI fallback/rate limits, static UI flows và stale-device behavior.

Gap:

- Không có coverage report/threshold trong workflow.
- Không có lint/typecheck.
- `tests/smoke.spec.js` quá lớn và local browser state có thể khó cô lập khi mở app ngoài runner.
- Chưa có test performance/capacity cho sync payload và thousands-of-words.
- Không có current PostgreSQL test trong lượt local audit; CI workflow có PostgreSQL service nhưng production evidence không tương đương CI.
- Không có authenticated staging smoke với Google session vì secret/e2e constraints.

## 11.3 CI/CD integrity

CI base dùng Java 17, Node 22 và PostgreSQL 16, phù hợp production intent. Release workflow tách controls và artifact report là thiết kế tốt. Hai implementation gap nghiêm trọng:

1. `backup-rollback-readiness.mjs:27-50` chỉ yêu cầu file evidence tồn tại hoặc boolean env. File hiện tại ghi không có backup artifact, không health smoke và `PARTIAL PASS` (`restore-rehearsal-evidence.md:13-23`) nhưng command vẫn PASS.
2. `.github/workflows/production-release-gate.yml:57-80` inject một safe fixture cố định. Nó chứng minh validator nhận input tốt, không chứng minh Render/Supabase/Vercel đang dùng các giá trị đó.

Do đó, report tổng hợp của gate có thể mang nhãn GO dựa trên evidence không đủ hoặc không gắn với deployment target.

## 11.4 Deployment readiness

Dockerfile, health checks, env validation, Flyway guard và rollback docs cho thấy production engineering intent tốt. Trạng thái đúng hiện tại là **conditional beta/staging candidate**. Production-ready đòi hỏi tối thiểu: gate evidence integrity, real staging environment snapshot validation, actual backup restore + app health, authenticated OAuth smoke, body/capacity guard và monitoring/alert owner.

# 12. Verified Strengths

| Nhóm | Điểm mạnh | Bằng chứng | Lợi ích | Giới hạn |
| --- | --- | --- | --- | --- |
| Kiến trúc | Modular monolith phù hợp nhóm nhỏ | Packages theo domain; một deployable | Đơn giản vận hành, transaction dễ | Frontend globals và service hotspots còn lớn |
| Backend | Controller mỏng, DTO/entity tách | Controllers + DTOs + constructor injection | Testable, giảm accidental entity exposure | Service concentration vẫn cao |
| Data sync | Revision + UID + tombstone + lock | `SyncService`, V2–V4, tests | Giảm conflict/resurrection/cross-user mutation | Full snapshot và recovery UX chưa tốt |
| Security | CSRF/CORS/session/ownership có negative tests | `SecurityConfig`, security tests | Defense thực, không chỉ config trên giấy | CSP inline và live OAuth chưa đóng |
| Data integrity | Server tự xác minh quiz progress | `VocabularyService.recordQuizResult`, forged payload tests | Chống client tăng XP/mastery | Retry idempotency chưa có |
| AI | Key backend-only, timeout, schema, fallback, limiter | `ai` package/config/tests | App vẫn dùng được khi provider lỗi/không key | Provider thật và cost monitoring chưa test |
| Database | Flyway + validate + prod DB guard | migrations, `application-prod.yml`, tests | Tránh schema drift/DDL ngẫu nhiên | Restore backup thật chưa chứng minh |
| Frontend | Local-first và graceful cloud failure | `storage.js`, `app.js`, UI audit | Học offline/local vẫn tiếp tục | localStorage không durable backup |
| Product/UX | Workflow học phong phú và hierarchy rõ | Dashboard/vocab/review/analytics/studio | Giá trị demo/portfolio cao | Mobile nav và modal a11y còn gap |
| Test | 98 backend + 29 frontend PASS | Audit commands | Regression confidence tốt | Không coverage threshold/perf test |
| Documentation | Docs thẳng thắn về limitations | README, audit/release/restore docs | Tránh overclaim | Một số mục stale/contradict |
| DevOps | CI, release gate controls, health/metrics | workflows/scripts/controllers | Có framework để harden tiếp | Hai gate control đang false-positive |

# 13. Ranked Issue Register

## 13.1 Scoring conventions

- Severity: S0 không đáng kể → S5 critical.
- Difficulty: D1 dưới ~2 giờ; D2 nửa–1 ngày; D3 1–3 ngày; D4 3–7 ngày; D5 trên một tuần/cross-system.
- Priority: P0 ngay; P1 đợt gần nhất; P2 roadmap; P3 khi có thời gian; P4 chưa đáng làm.
- Cost là effort kỹ thuật gần đúng cho một engineer quen codebase, chưa gồm thời gian chờ external provider.

## 13.2 Main ranked table

Sắp theo Priority, Severity giảm dần, Difficulty tăng dần.

| ID | Priority | Severity | Difficulty | Confidence | Likelihood | Khu vực | Tiêu đề |
| --- | --- | --- | --- | --- | --- | --- | --- |
| AUD-001 | P0 | S4 | D2 | Cao | Cao | Release/Data safety | Backup gate PASS chỉ vì evidence file tồn tại |
| AUD-002 | P0 | S4 | D2 | Cao | Cao | CI/CD/Config | “Production env” gate chỉ test fixture cố định |
| AUD-003 | P1 | S4 | D3 | Cao | Trung bình | Sync/Availability | Không có request body byte cap trước deserialization |
| AUD-006 | P1 | S3 | D3 | Cao | Cao | Operations | Production verification chain chưa hoàn tất |
| AUD-004 | P1 | S3 | D3 | Cao | Trung bình | Sync/UX | Stale device bị chặn push nhưng không có recovery flow |
| AUD-005 | P1 | S3 | D4 | Cao | Trung bình | Performance/Data | Full snapshot, full scans, N+1 và tombstone growth |
| AUD-007 | P1 | S2 | D2 | Cao | Trung bình | Observability/Security | Metrics public nhưng alert/SLO ownership chưa chứng minh |
| AUD-013 | P2 | S3 | D3 | Trung bình | Trung bình | Local data | localStorage/import replace chưa có safety workflow đủ mạnh |
| AUD-009 | P2 | S2 | D2 | Cao | Cao | Accessibility | Modal focus và tab semantics không chuẩn |
| AUD-010 | P2 | S2 | D2 | Cao | Cao | Mobile UX | Navigation/status chật ở 390 px |
| AUD-012 | P2 | S2 | D2 | Cao | Cao | Documentation/API | API/docs drift và coverage thiếu |
| AUD-011 | P2 | S2 | D3 | Cao | Trung bình | Frontend security | CSP cần `'unsafe-inline'` do inline handlers/styles |
| AUD-008 | P2 | S2 | D4 | Cao | Cao | Maintainability | Frontend global monolith và CSS override chain |
| AUD-014 | P3 | S1 | D2 | Cao | Trung bình | Date/time | Analytics dùng system timezone thay vì user/product timezone |
| AUD-015 | P3 | S1 | D2 | Cao | Cao | Quality tooling | Không có lint/typecheck/coverage threshold |
| AUD-016 | P4 | S0 | D1 | Cao | Cao | Cleanup | CSS không được link cần xác minh rồi dọn |

## 13.3 Detailed issue records and senior remediation

### AUD-001 — Backup gate PASS chỉ vì evidence file tồn tại

- **Khu vực/bằng chứng:** `scripts/production-release-gate/backup-rollback-readiness.mjs:27-50`; `docs/restore-rehearsal-evidence.md:13-23,54-63`. Audit chạy `npm run gate:backup-rollback` và nhận PASS trong khi evidence ghi `PARTIAL PASS`, không backup artifact, không health smoke.
- **Nguyên nhân gốc:** control kiểm tra existence/keywords thay vì schema và assertion trạng thái.
- **Tác động hiện tại/rủi ro tương lai:** release report có thể false GO; khi cần restore thật mới phát hiện backup không dùng được.
- **Khả năng/severity/difficulty/cost:** Cao / S4 / D2 / 0,5–1 ngày.
- **Phương án tối ưu:** evidence có schema machine-readable hoặc front matter bắt buộc: `result=PASS`, backup reference/checksum, restore target, row/schema checks, app health, operator/date; gate fail closed nếu thiếu.
- **Vì sao/phương án khác/trade-off:** Parse schema tốt hơn dò keyword. Manual boolean chỉ nên dùng emergency override có approver/expiry; không nên chấp nhận file tồn tại. Tăng chút maintenance của evidence.
- **Files/modules ảnh hưởng:** script gate, evidence template, release workflow/docs; không cần schema/API.
- **Tests:** fixtures PASS/PARTIAL/FAIL/missing/malformed; verify report không GO khi partial.
- **Rollout/rollback:** merge riêng, chạy gate trên fixtures và staging; rollback script commit nếu parser sai nhưng vẫn giữ release manual BLOCK.
- **Definition of done:** evidence hiện tại làm gate BLOCKED; một rehearsal đầy đủ mới PASS; report artifact liên kết đúng evidence hash/run.

### AUD-002 — “Production env” gate chỉ test fixture cố định

- **Khu vực/bằng chứng:** `.github/workflows/production-release-gate.yml:57-80` đặt toàn bộ safe fixture trong job; unsafe fixture ở `:82+` chỉ test negative validator.
- **Nguyên nhân gốc:** nhầm giữa test logic của validator và xác minh deployment configuration.
- **Tác động/rủi ro:** CORS/cookie/Flyway/profile thực trên Render có thể sai nhưng gate vẫn PASS.
- **Khả năng/severity/difficulty/cost:** Cao / S4 / D2 / 0,5–1 ngày, phụ thuộc connector/CLI của host.
- **Phương án tối ưu:** giữ unit fixture job, thêm control riêng lấy **redacted key/value assertions** từ deployment target hoặc signed environment manifest generated during deploy; không in secret.
- **Alternatives/trade-off:** Manual attestation nhanh hơn nhưng yếu; copy secrets vào GitHub là không chấp nhận. Read-only host API tăng setup token scope nhưng cho evidence thật.
- **Files/modules:** workflow, validator/report script, deployment runbook; không schema/API.
- **Tests:** fixture unit tests + mock host response + redaction snapshot + negative missing/mismatch cases.
- **Rollout/rollback:** zunächst non-blocking report một release, rồi chuyển required; rollback về manual BLOCK chứ không về safe-fixture-as-proof.
- **Definition of done:** gate phân biệt `validator-self-test` và `deployed-env-verification`; GO chứa deployment ID/timestamp và redacted assertions.

### AUD-003 — Không có request body byte cap trước deserialization

- **Khu vực/bằng chứng:** `SyncRequest.java:13-24` có list limits 5.000 và nested validation, nhưng config/filter không đặt JSON body byte cap; client gửi full vocab/wrongWords (`app.js:675-679`).
- **Nguyên nhân gốc:** validation ở object layer được coi như capacity guard.
- **Tác động/rủi ro:** request lớn vẫn được buffer/parse trước khi rejected; memory spike/OOM/slow GC trên instance nhỏ. Không khẳng định đây là nguyên nhân duy nhất của OOM lịch sử.
- **Khả năng/severity/difficulty/cost:** Trung bình / S4 / D3 / 1–3 ngày.
- **Phương án tối ưu:** gateway/container/content-length cap + streaming/counting request wrapper cho JSON sync; trả 413 envelope; giảm sync batch/field budget.
- **Alternatives/trade-off:** Chỉ hạ list 5.000 là chưa đủ; chỉ tăng RAM che vấn đề. Cap cần chọn từ measured p95/p99 và legitimate max export size.
- **Files/modules:** backend config/filter/error handler, sync DTO/controller, frontend oversize UX, deployment config; không nhất thiết đổi schema, có thể bổ sung API behavior 413.
- **Tests:** content-length và chunked oversize; boundary pass; 413 JSON; heap/load test 1k/5k words.
- **Rollout/rollback:** log-only threshold → staging enforce → production; rollback nâng cap bằng env, không bỏ guard.
- **Definition of done:** oversize bị chặn trước full deserialization, memory bounded và client hướng dẫn export/reduce payload.

### AUD-004 — Stale device không có recovery flow

- **Khu vực/bằng chứng:** stale guard `frontend/js/app.js:271-288`; UI audit thấy cloud status; tests xác nhận stale device không push.
- **Nguyên nhân gốc:** safety control được thêm trước conflict-resolution product flow.
- **Tác động/rủi ro:** tránh overwrite cloud nhưng local changes có thể bị kẹt; user retry không giải quyết và có thể tưởng dữ liệu mất.
- **Khả năng/severity/difficulty/cost:** Trung bình / S3 / D3 / 2–3 ngày.
- **Phương án tối ưu:** recovery panel với export local trước, counts/diff summary, lựa chọn “Use cloud”, “Merge safely”, “Keep local as new changes”, support diagnostics.
- **Alternatives/trade-off:** Auto-merge im lặng đơn giản nhưng che conflict; luôn local-wins nguy hiểm. UI tăng complexity nhưng bảo toàn intent.
- **Files/modules:** `app.js`/sync module, modal UI/CSS, có thể endpoint compare/dry-run; schema không cần, API dry-run tùy chọn.
- **Tests:** >7 ngày/cloud newer; mỗi choice; cancel; offline; tombstone precedence; no silent loss.
- **Rollout/rollback:** feature flag recovery UI; fallback vẫn block push và export.
- **Definition of done:** user có đường thoát có thể kiểm chứng, audit log/status rõ, không path nào overwrite mà không xác nhận.

### AUD-005 — Full snapshot/full scans/N+1/tombstone growth

- **Khu vực/bằng chứng:** `SyncService.java:135-163`; `SpacedRepetitionService.java:47-54`; `LearningAnalyticsService.java`; quiz per-answer flow `VocabularyService.java:145-218`; tombstone repository không có retention.
- **Nguyên nhân gốc:** tối ưu cho simplicity và data nhỏ, chưa có capacity envelope.
- **Tác động/rủi ro:** heap, DB round-trips, response size và DOM render tăng tuyến tính; latency cliff khi vài nghìn–chục nghìn rows.
- **Khả năng/severity/difficulty/cost:** Trung bình / S3 / D4 / 4–7 ngày cho batch đầu; delta sync hoàn chỉnh có thể D5.
- **Phương án tối ưu:** đo trước; bulk query answer words; DB-side review limit; analytics projections; pagination; tombstone retention chỉ sau khi có per-device sync watermark/delta design.
- **Alternatives/trade-off:** Redis/Elasticsearch/microservice không hợp lý hiện tại. SQL aggregates phức tạp hơn nhưng rẻ vận hành.
- **Files/modules:** repositories/services/controllers, frontend paging/sync; delta có thể đổi API và thêm schema watermark.
- **Tests:** query count, 10k fixture performance, pagination consistency, tombstone/resurrection property tests.
- **Rollout/rollback:** từng query optimization độc lập; backward-compatible pagination; delta dual-read trước cutover.
- **Definition of done:** capacity target và p95/heap/query-count đạt ngưỡng đã định; không đổi semantics sync.

### AUD-006 — Production verification chain chưa hoàn tất

- **Khu vực/bằng chứng:** restore evidence `PARTIAL PASS`; audit Docker BLOCKED; OAuth/host live không được dùng; docs tự ghi conditional readiness.
- **Nguyên nhân gốc:** thiếu accessible staging + sanitized backup + ownership cho rehearsal.
- **Tác động/rủi ro:** build/test xanh nhưng deployment, cookie, OAuth, pooler, migration hoặc restore vẫn có thể fail.
- **Khả năng/severity/difficulty/cost:** Cao / S3 / D3 / 1–3 ngày cộng thời gian provisioning.
- **Phương án tối ưu:** một staging disposable tương đương prod, real dump restore, Flyway validate, app health, OAuth test account, CRUD/sync/delete smoke, evidence signed theo release.
- **Alternatives/trade-off:** Local Docker chỉ chứng minh dialect; production smoke trực tiếp rủi ro. Staging tốn ít cloud cost nhưng giảm uncertainty lớn.
- **Files/modules:** workflow/runbook/evidence, không cần source/schema trừ khi test phát hiện lỗi.
- **Tests:** release checklist và automated smoke; manual OAuth evidence có expiration.
- **Rollout/rollback:** staging-only; không chạm production; nếu fail thì BLOCK release.
- **Definition of done:** one complete rehearsal PASS, restore RTO/RPO recorded, authenticated flow và health after restore PASS.

### AUD-007 — Metrics public nhưng alert/SLO ownership chưa chứng minh

- **Khu vực/bằng chứng:** `SecurityConfig.java:123-124`; `docs/DEPLOYMENT.md:59-85`; không thấy alert config/evidence trong repo.
- **Nguyên nhân gốc:** exposure để dễ quan sát nhưng monitoring pipeline chưa gắn vào.
- **Tác động/rủi ro:** metric names/labels public tăng attack surface; đồng thời sự cố vẫn có thể không ai nhận alert.
- **Khả năng/severity/difficulty/cost:** Trung bình / S2 / D2 / 0,5–1 ngày cho policy/auth + alerts cơ bản.
- **Phương án tối ưu:** chỉ public liveness tối thiểu; bảo vệ metrics bằng host/network/token; cấu hình alerts 5xx, restart/OOM, DB pool, sync conflicts với owner.
- **Alternatives/trade-off:** Giữ public metric names có thể chấp nhận cho hobby app nếu labels không nhạy; cần ghi decision và rate limit.
- **Files/modules:** SecurityConfig/env/docs/monitor host; không API/schema.
- **Tests:** anonymous metrics expected 401/403 nếu bảo vệ; health vẫn 200; alert synthetic test.
- **Rollout/rollback:** verify scraper access trước khóa; rollback temporary allowlist, không mở toàn internet lâu dài.
- **Definition of done:** documented policy, no sensitive labels, alert route/owner tested.

### AUD-008 — Frontend global monolith và CSS override chain

- **Khu vực/bằng chứng:** `app.js` 1.833, `learning-studio.js` 1.460, `modern.css` 4.428, 17 script tags trong `index.html`.
- **Nguyên nhân gốc:** feature growth trên static global architecture.
- **Tác động/rủi ro:** implicit coupling, khó unit test, CSS regression, thay một flow ảnh hưởng nhiều page.
- **Khả năng/severity/difficulty/cost:** Cao / S2 / D4 / 5–7 ngày theo nhiều commit; không big-bang.
- **Phương án tối ưu:** module hóa dần bằng ES modules hoặc namespaced feature modules; extract sync/session/import trước; CSS layers/token/component/page; giữ public facade cho tests.
- **Alternatives/trade-off:** Rewrite React tạo scope/risk lớn; bundler nhẹ có lợi nhưng không bắt buộc. Incremental extraction chậm hơn nhưng rollback dễ.
- **Files/modules:** frontend JS/CSS/HTML/tests; không backend/schema/API.
- **Tests:** existing 29 e2e, module unit tests, screenshot/DOM contracts cho critical pages.
- **Rollout/rollback:** một responsibility/commit; compatibility adapter; không đổi UX cùng lúc.
- **Definition of done:** dependency graph explicit, hotspot nhỏ hơn, no global mutable cross-feature write ngoài store/facade.

### AUD-009 — Modal focus và tab semantics không chuẩn

- **Khu vực/bằng chứng:** browser audit: Studio opens `display:grid` nhưng active element vẫn `#studioBtn`; `role=tablist` có 7 button không `role=tab`/`aria-selected`.
- **Nguyên nhân gốc:** visual modal/tabs không dùng reusable accessibility behavior.
- **Tác động/rủi ro:** keyboard/screen-reader khó dùng; focus có thể đi vào background.
- **Khả năng/severity/difficulty/cost:** Cao / S2 / D2 / 0,5–1 ngày.
- **Phương án tối ưu:** shared dialog focus manager, initial focus, trap, Escape, restore; ARIA tab pattern + arrow keys/roving tabindex.
- **Alternatives/trade-off:** Native `<dialog>` giảm code nhưng cần migration/style/test; thư viện ngoài không cần thiết.
- **Files/modules:** learning-studio/profile/preview/challenge JS, HTML/CSS, Playwright.
- **Tests:** keyboard-only, focus containment/restore, tab ARIA state, reduced motion.
- **Rollout/rollback:** sửa từng modal; fallback close button/Escape giữ nguyên.
- **Definition of done:** axe/manual keyboard flow pass, focus không vào background, selected tab announced.

### AUD-010 — Navigation/status chật ở mobile 390 px

- **Khu vực/bằng chứng:** browser viewport 390×844; no page overflow nhưng top nav chiếm nhiều dòng, label/status bị chật/cắt; vocabulary table scroll riêng hoạt động.
- **Nguyên nhân gốc:** desktop sidebar actions đều được đưa vào mobile grid; long cloud copy ở header.
- **Tác động/rủi ro:** content chính xuống dưới, action khó scan, trạng thái lỗi gây cảm giác app hỏng.
- **Khả năng/severity/difficulty/cost:** Cao / S2 / D2 / 0,5–1 ngày.
- **Phương án tối ưu:** primary nav compact 4–6 items, Tools trong disclosure; status wrap + details; guest/offline copy ngắn.
- **Alternatives/trade-off:** Bottom nav đẹp nhưng cần IA/design nhiều hơn; horizontal nav khó keyboard/discoverability.
- **Files/modules:** `index.html`, modern responsive CSS, navigation/status JS.
- **Tests:** 320/390/768/desktop screenshots, long localized text, zoom 200%, keyboard.
- **Rollout/rollback:** CSS/markup commit riêng; preserve data/action ids.
- **Definition of done:** không clip, primary content xuất hiện sớm hơn, all tools reachable, no document overflow.

### AUD-011 — CSP phụ thuộc unsafe-inline

- **Khu vực/bằng chứng:** `SecurityConfig.java:77-78`; nhiều `onclick=`/inline style patterns trong `frontend/index.html`.
- **Nguyên nhân gốc:** legacy static markup/event wiring.
- **Tác động/rủi ro:** giảm XSS defense-in-depth nếu có injection ở tương lai.
- **Khả năng/severity/difficulty/cost:** Trung bình / S2 / D3 / 2–3 ngày.
- **Phương án tối ưu:** chuyển inline handlers sang delegated event listeners/data attributes; loại inline styles hoặc dùng nonce/hash nếu thật sự cần; siết CSP theo report-only trước.
- **Alternatives/trade-off:** Nonce cho static Vercel phức tạp; hash maintenance cao. External JS event wiring phù hợp hơn.
- **Files/modules:** HTML/JS/CSS, SecurityConfig, tests; không schema/API.
- **Tests:** CSP report-only, critical flows, no inline violation, XSS fixture safe rendering.
- **Rollout/rollback:** report-only → remove script unsafe-inline → style phase sau; rollback từng directive.
- **Definition of done:** production CSP không cần `script-src 'unsafe-inline'`; violations monitored.

### AUD-012 — API/docs drift và coverage thiếu

- **Khu vực/bằng chứng:** controller routes cho analytics/review/AI/health/profile nhiều hơn `docs/API.md`; `docs/TESTING.md:102` V1→V3; `docs/product.md:56` CSV roadmap; `backend-postgres.md:75` auth statement sai.
- **Nguyên nhân gốc:** docs thủ công không có owner/check.
- **Tác động/rủi ro:** setup/integration/release review dùng thông tin sai; người duy trì mất thời gian.
- **Khả năng/severity/difficulty/cost:** Cao / S2 / D2 / 0,5–1 ngày.
- **Phương án tối ưu:** cập nhật docs canonical; route/env/migration inventory generated/check trong CI; OpenAPI có thể làm sau nếu consumer tăng.
- **Alternatives/trade-off:** Full docs site chưa cần. Generated inventory ít đẹp nhưng chống drift tốt.
- **Files/modules:** docs + small check script/workflow; không runtime API/schema.
- **Tests:** CI compare migration latest/routes/env keys; link check.
- **Rollout/rollback:** docs-only commits; no runtime risk.
- **Definition of done:** không còn contradiction nêu trên; mỗi endpoint có auth/request/response/status owner.

### AUD-013 — Local data/import safety workflow chưa đủ mạnh

- **Khu vực/bằng chứng:** `storage.js` dùng localStorage; import replace/merge dùng native confirm `app.js:1725-1748`; export có sẵn.
- **Nguyên nhân gốc:** local-first simplicity, chưa có persistence health/transactional import UX.
- **Tác động/rủi ro:** site-data clear/quota/browser loss; user chọn nhầm replace; local-only changes không có cloud backup.
- **Khả năng/severity/difficulty/cost:** Trung bình / S3 / D3 / 1–3 ngày.
- **Phương án tối ưu:** pre-import automatic downloadable backup prompt, parse/validate preview, explicit Replace/Merge/Cancel buttons, atomic in-memory transform then one persistence commit, quota error surfaced.
- **Alternatives/trade-off:** IndexedDB bền hơn quota/transaction nhưng migration lớn; chưa cần nếu dataset nhỏ. File System Access API không portable.
- **Files/modules:** storage/import UI/tests; không backend/schema nếu giữ localStorage.
- **Tests:** malformed/large/duplicate/quota simulation; cancel/no-change; backup generated before replace.
- **Rollout/rollback:** new dialog behind same import entry; preserve legacy JSON format.
- **Definition of done:** no destructive import without explicit labeled choice and recovery artifact; save failure visible.

### AUD-014 — Analytics dùng system timezone

- **Khu vực/bằng chứng:** `LearningAnalyticsService.java:284` dùng `ZoneId.systemDefault()`.
- **Nguyên nhân gốc:** timezone product chưa được định nghĩa.
- **Tác động/rủi ro:** “today/streak/trend” khác giữa local và Render UTC hoặc user zone.
- **Khả năng/severity/difficulty/cost:** Trung bình / S1 / D2 / 0,5–1 ngày.
- **Phương án tối ưu:** chọn timezone user/profile hoặc request header validated; mặc định UTC rõ ràng; dùng `Clock`/`ZoneId` injected.
- **Alternatives/trade-off:** Cố định Asia/Ho_Chi_Minh đơn giản nhưng sai với user khác.
- **Files/modules:** analytics/review/profile DTO/config/tests; schema chỉ cần nếu lưu timezone per-user.
- **Tests:** boundary 23:30/00:30, DST zones, Render UTC.
- **Rollout/rollback:** default giữ behavior document trước; migration nullable nếu lưu profile.
- **Definition of done:** cùng instant cho kết quả theo timezone đã chọn, docs/UI ghi rõ.

### AUD-015 — Không có lint/typecheck/coverage threshold

- **Khu vực/bằng chứng:** `npm run` chỉ có build/gates/Playwright; không ESLint/JSDoc typecheck; workflow không enforce coverage threshold.
- **Nguyên nhân gốc:** project ưu tiên runtime tests.
- **Tác động/rủi ro:** lỗi global/name/type và style drift lọt tới e2e; coverage giảm im lặng.
- **Khả năng/severity/difficulty/cost:** Cao / S1 / D2 / 0,5–1 ngày cho lint cơ bản; type migration dài hơn.
- **Phương án tối ưu:** ESLint no-undef/no-unused/eqeqeq với baseline; Java JaCoCo report không đặt threshold quá cao ngay; JSDoc `checkJs` chỉ cho extracted modules.
- **Alternatives/trade-off:** Full TypeScript rewrite không đáng; strict lint big-bang tạo noise.
- **Files/modules:** package/config/workflows; dependency update cần review riêng.
- **Tests:** lint command deterministic; CI; baseline ratchet.
- **Rollout/rollback:** warning report trước, rồi required cho changed files.
- **Definition of done:** changed JS lint required; coverage visibility và threshold không giảm dưới baseline.

### AUD-016 — CSS không được link cần xác minh rồi dọn

- **Khu vực/bằng chứng:** không tìm thấy `design-system.css` hoặc `login-modern.css` trong HTML stylesheet links; lần lượt khoảng 1.576 dòng và file login riêng.
- **Nguyên nhân gốc:** theme iterations để lại asset.
- **Tác động/rủi ro:** repo noise, reviewer nhầm source of truth; không ảnh hưởng runtime nếu thật sự không load.
- **Khả năng/severity/difficulty/cost:** Cao / S0 / D1 / <2 giờ sau coverage check.
- **Phương án tối ưu:** search build/docs/runtime injection, compare CSS selectors, visual tests; chỉ sau đó xóa hoặc archive theo explicit change request.
- **Alternatives/trade-off:** Giữ file gần như không tốn runtime nhưng tăng maintenance confusion.
- **Files/modules:** CSS/HTML/docs; không schema/API.
- **Tests:** asset reference scan + UI screenshots.
- **Rollout/rollback:** commit riêng, restore file nếu consumer ngoài repo xuất hiện.
- **Definition of done:** source-of-truth stylesheet documented; no unreferenced duplicate asset.

## 13.4 Issue table từ dễ đến khó

| Difficulty | Issues theo thứ tự ưu tiên | Tổng effort gần đúng | Ghi chú |
| --- | --- | ---: | --- |
| D1 | AUD-016 | <2 giờ | Chỉ làm sau CSS usage verification; P4 |
| D2 | AUD-001, AUD-002, AUD-007, AUD-009, AUD-010, AUD-012, AUD-014, AUD-015 | 4–7 ngày tổng | Tách thành commit nhỏ, ưu tiên hai release controls |
| D3 | AUD-003, AUD-006, AUD-004, AUD-013, AUD-011 | 7–13 ngày tổng | Có cross-layer/runtime verification |
| D4 | AUD-005, AUD-008 | 9–14 ngày cho batch đầu | Không big-bang; đo và tách từng use case |
| D5 | Delta sync/device watermark đầy đủ (mở rộng AUD-005) | >1 tuần | Chỉ khi capacity trigger xảy ra |

# 14. Remediation Plan from D1 to D5

## 14.1 Quick wins — release truthfulness

- **Mục tiêu:** không cho gate tạo false GO.
- **Issues:** AUD-001, AUD-002, AUD-012.
- **Thứ tự:** backup evidence parser → tách validator self-test/deployed-env evidence → cập nhật docs.
- **Thay đổi:** structured evidence, fail-closed, deployment ID/timestamp, redacted assertions.
- **Test bắt buộc:** fixture matrix PASS/PARTIAL/FAIL; report aggregation; no secret output.
- **Regression risk:** gate block nhiều hơn dự kiến; đây là fail-safe chấp nhận được.
- **Ước lượng:** 1,5–3 ngày.
- **Điều kiện dừng:** nếu không có read-only host API, dừng ở manual signed attestation và giữ gate BLOCKED.
- **Commit:** mỗi control một commit riêng.
- **Staging:** bắt buộc trước khi đặt required check.

## 14.2 Stability — bounded requests và persistence feedback

- **Mục tiêu:** tránh memory spike và silent local failure.
- **Issues:** AUD-003, AUD-013.
- **Thứ tự:** đo payload → 413 body cap → client UX → import transactional preview/quota feedback.
- **Test:** chunked/content-length boundary, 1k/5k word load, malformed/quota/import replace.
- **Risk:** legitimate large deck bị chặn; cap phải configurable và UI có export/reduce path.
- **Ước lượng:** 3–6 ngày.
- **Điều kiện dừng:** không enforce production nếu chưa có observed payload distribution.
- **Commit:** backend cap, frontend handling, import UX tách riêng.
- **Staging:** bắt buộc với heap/latency observation.

## 14.3 Security/data safety — recovery and operational proof

- **Mục tiêu:** chứng minh recoverability và giải quyết stale state an toàn.
- **Issues:** AUD-006, AUD-004, AUD-007, AUD-011.
- **Thứ tự:** staging restore/OAuth evidence → monitoring owner → stale recovery → CSP report-only/handler cleanup.
- **Test:** real dump restore, health/auth CRUD/sync/delete, alerts, recovery choices, CSP violations.
- **Risk:** external account/host dependencies; CSP có thể làm hỏng inline flow nếu siết sớm.
- **Ước lượng:** 5–10 ngày cộng provisioning.
- **Điều kiện dừng:** không chạm production data; CSP chỉ enforce khi report-only sạch.
- **Commit:** runbook/evidence, monitoring, UX, CSP riêng.
- **Staging:** bắt buộc.

## 14.4 Maintainability — incremental extraction

- **Mục tiêu:** giảm regression radius mà không rewrite.
- **Issues:** AUD-008, AUD-015, AUD-016.
- **Thứ tự:** lint changed-files → extract sync/session/import modules → split Studio tabs → CSS source map/cleanup.
- **Test:** 29 e2e giữ xanh; unit tests mới cho pure merge/state functions; visual checkpoints.
- **Risk:** global load-order break; dùng compatibility facade.
- **Ước lượng:** 1–3 tuần theo batch nhỏ.
- **Điều kiện dừng:** nếu một extraction đồng thời đổi UX/data contract, tách scope trước.
- **Commit:** bắt buộc commit riêng theo responsibility.
- **Staging:** cần cho sync/import; CSS có thể preview branch.

## 14.5 UI/UX and accessibility

- **Mục tiêu:** keyboard/screen-reader/mobile usable.
- **Issues:** AUD-009, AUD-010 và phần UX của AUD-004/AUD-013.
- **Thứ tự:** focus manager/tabs → mobile compact nav/status → import dialog → stale recovery.
- **Test:** keyboard-only, ARIA snapshot, 320/390/768/desktop, zoom 200%, long text, reduced motion.
- **Risk:** CSS/DOM selectors trong tests; giữ stable data attributes.
- **Ước lượng:** 3–6 ngày không tính stale recovery backend.
- **Điều kiện dừng:** không redesign toàn bộ visual identity.
- **Commit:** a11y behavior và responsive layout riêng.
- **Staging:** preview/QA mobile cần thiết.

## 14.6 Performance/scalability

- **Mục tiêu:** đạt capacity target đo được.
- **Issues:** AUD-005, AUD-003.
- **Thứ tự:** instrumentation/query count → bulk quiz query → DB review limit → analytics projections → vocabulary pagination → cân nhắc delta sync.
- **Test:** 10k words, query counts, p95, heap, pagination consistency, sync property tests.
- **Risk:** semantics analytics/sync thay đổi; golden fixtures và dual path.
- **Ước lượng:** 1–3 tuần tùy trigger.
- **Điều kiện dừng:** nếu p95/heap ở realistic max đã đạt SLO, hoãn delta sync.
- **Commit:** từng query/use case độc lập.
- **Staging:** bắt buộc với PostgreSQL tương đương production.

## 14.7 Long-term architecture

Kiến trúc hợp lý cho một người duy trì vẫn là **modular monolith Spring Boot + static/modular frontend + PostgreSQL**. D5 chỉ nên là delta sync/device watermark nếu một trong các trigger xảy ra: >10.000 words/user, snapshot >2–5 MB, sync p95 >1 giây, heap thường xuyên >70%, tombstone >live rows, hoặc mobile sync failure rate >1%. Không cần microservices/Kubernetes/event bus.

# 15. Maintenance Strategy

## 15.1 Sau mỗi thay đổi

**Bắt buộc:** scope nhỏ; `git diff`; backend tests nếu backend/config; frontend syntax/e2e liên quan nếu JS/UI; không log secret; cập nhật docs cùng contract; kiểm tra migration backward/forward; commit riêng.  
**Nên làm:** thêm regression test cho bug; kiểm tra mobile nếu chạm layout; xem query count nếu chạm data path.  
**Chưa cần:** full production rehearsal cho docs-only/CSS-only change.

## 15.2 Hàng tuần

**Bắt buộc:** xem failed CI/release gates, 5xx/restart/OOM, database/storage quota và backup job status.  
**Nên làm:** triage dependency/security alerts, review sync conflict/413/AI rate-limit counters, dọn flaky tests.  
**Chưa cần:** capacity planning phức tạp nếu traffic gần như không đổi.

## 15.3 Hàng tháng

**Bắt buộc:** xác minh ít nhất một backup mới có checksum/listing; kiểm tra secrets không nằm trong source/log; review production env redacted assertions.  
**Nên làm:** restore rehearsal theo lịch (ít nhất quarterly nếu hobby beta), dependency batch nhỏ, docs drift check, technical-debt top 5.  
**Chưa cần:** rotate mọi secret hàng tháng nếu provider/incident policy không yêu cầu; thay vào đó rotate theo 90–180 ngày hoặc sự cố.

## 15.4 Trước mỗi release

1. Chạy backend tests, frontend tests, build, secret/source integrity.
2. Validate deployment env thực, không dùng fixture làm evidence.
3. Flyway validate/migrate trên staging clone; backup trước migration.
4. Health, OAuth login/logout, CSRF, CRUD, sync, delete/tombstone, review, AI fallback smoke.
5. Kiểm tra error rate, DB pool, heap sau deploy; rollback trigger có owner.
6. Lưu evidence có release SHA/deployment ID/timestamp và kết quả PASS rõ.

## 15.5 Dependency update

- Theo batch nhỏ hàng tháng/quý; đọc release notes; Maven/Playwright riêng commit.
- Security patch critical xử lý sớm; framework major chỉ khi current version hết support hoặc có lợi ích cụ thể.
- Không update dependency cùng schema migration/large refactor.

## 15.6 Database migration/backup/restore

- Flyway là source of truth; migration append-only sau khi đã deploy.
- Backup verified trước migration; record checksum/size/time.
- Rehearsal restore vào non-prod, chạy Flyway validate + app health + representative queries.
- Database rollback ưu tiên forward-fix; app rollback chỉ khi schema backward-compatible.

## 15.7 Secret rotation

- Rotate ngay khi lộ/nghi lộ, người rời nhóm hoặc scope thay đổi.
- OAuth, DB, OpenAI và CI token có owner/expiry/scope tối thiểu.
- Không in raw env trong artifacts; evidence chỉ redacted assertion.

## 15.8 Test strategy

- Unit/service tests cho merge policy, quiz authority, analytics edge.
- Integration PostgreSQL cho migration/queries.
- Playwright cho critical user journeys và a11y keyboard.
- Capacity tests theo trigger, không chạy nặng trên mọi commit.
- Coverage là trend/guardrail, không là mục tiêu phần trăm hình thức.

# 16. Cost-Effective Upgrade Roadmap

| Nâng cấp | Giá trị mang lại | Dev effort | Ops effort | Chi phí tiền | Rủi ro | Khuyến nghị |
| --- | --- | --- | --- | --- | --- | --- |
| Fix backup evidence gate | Loại false GO/data recovery illusion | Thấp | Thấp | 0 | Thấp | Làm ngay |
| Validate deployed env redacted | Bắt lỗi CORS/cookie/Flyway thực | Thấp-vừa | Vừa | 0–thấp | Token/integration | Làm ngay |
| Sync request byte cap | Giảm OOM/DoS | Vừa | Thấp | 0 | Chặn deck lớn | Làm ngay sau đo payload |
| Staging restore + OAuth smoke | Chứng minh production path | Vừa | Vừa | Thấp | External setup | Làm ngay trước production claim |
| Modal/tab accessibility | Mở rộng usability, compliance cơ bản | Thấp | 0 | 0 | Thấp | Làm ngay |
| Mobile compact navigation | Cải thiện first viewport | Thấp | 0 | 0 | CSS regression | Làm sau quick controls |
| Split frontend modules | Maintainability/regression | Cao | 0 | 0 | Refactor risk | Làm sau, từng phần |
| SQL aggregate/pagination | Giảm latency/heap | Vừa-cao | Thấp | 0 | Contract change | Chỉ khi p95/row trigger |
| Delta sync/device watermark | Giảm snapshot/tombstone cost | Rất cao | Vừa | 0–thấp | Data correctness | Chỉ khi >10k words hoặc snapshot >2–5 MB |
| IndexedDB migration | Transaction/quota tốt hơn localStorage | Cao | 0 | 0 | Migration/data | Chỉ khi quota/save failures thực |
| Distributed rate limiter/Redis | Multi-instance consistency | Cao | Cao | Có | Ops complexity | Chỉ khi >1 replica hoặc abuse thực |
| OpenAPI generation | Contract clarity/client generation | Vừa | Thấp | 0 | Annotation upkeep | Làm sau; ưu tiên route inventory trước |
| Error monitoring service | Faster incident response | Thấp-vừa | Thấp | 0–có | Privacy/noise | Làm khi có public beta users |

Trigger đề xuất:

- **User/data:** >1.000 active users, >10.000 words/user, DB >5 GB hoặc tombstone/live ratio >1.
- **Latency:** p95 sync/analytics >1 giây trong 3 ngày; p95 API >500 ms cho CRUD.
- **Reliability:** 5xx >1%, sync conflict/failure >1%, >1 OOM/restart/tháng.
- **Operations:** >3 deploy/tuần hoặc >2 maintainers mới cần tăng automation/ownership sophistication.
- **Compliance:** dữ liệu trường học/trẻ em hoặc enterprise requirement là trigger cho formal privacy/security review, không phải số feature.

# 17. Things That Should Not Be Done Yet

- Không tách microservices: không có independent scaling/team boundary đủ mạnh; sẽ tăng auth, deployment, tracing và transaction cost.
- Không dùng Kubernetes: một backend container chưa cần cluster orchestration.
- Không thêm Redis chỉ để “production-like”: in-memory limiter phù hợp một instance; thêm khi có multi-replica/abuse evidence.
- Không rewrite React/Vue/Angular toàn frontend: vấn đề chính có thể giải bằng module extraction và accessibility fixes; rewrite làm tăng regression.
- Không xây event-driven architecture cho quiz/sync: transaction DB hiện dễ hiểu hơn.
- Không thêm Elasticsearch cho vocabulary search: local filtering/SQL đủ ở quy mô hiện tại.
- Không tự xây ML recommendation: analytics/SRS rule-based chưa đạt capacity/feedback loop cần thiết.
- Không thêm native mobile app trước khi responsive/accessibility/web reliability được hoàn thiện.
- Không tạo full multi-region/active-active database: conflict/ops cost lớn hơn giá trị.
- Không xóa CSS/file legacy chỉ dựa trên search tên; cần asset coverage và explicit cleanup task.
- Không tối ưu mọi file >300 dòng máy móc; ưu tiên hotspot có nhiều lý do thay đổi.
- Không tuyên bố production-ready chỉ vì CI xanh hoặc release report ghi GO.

# 18. Final Senior Assessment

## 18.1 Maturity classification

**Prototype?** Không. Hệ thống đã vượt prototype nhờ persistence, auth, sync correctness, tests, deployment/runbook và error handling.  
**MVP?** Có, ở mức MVP đã harden.  
**Portfolio-ready?** Có, mạnh. Dự án cho thấy full-stack, data sync, security, testing và operational thinking.  
**Production-capable?** Có điều kiện cho beta nhỏ sau khi P0/P1 controls được đóng.  
**Production-ready?** Chưa.

Bằng chứng chính: 98 backend + 29 frontend tests PASS; build/package PASS; architecture/security/data integrity có chiều sâu. Ngược lại, gate evidence false-positive được tái hiện, deployed env không được xác minh, backup restore/OAuth staging chưa complete và sync capacity chưa bounded.

## 18.2 Ba rủi ro lớn nhất

1. Release gate báo GO không trung thực với evidence thực.
2. Sync/full-data paths gây memory/latency cliff và potential availability incident.
3. Recovery/production chain chưa được chứng minh, đặc biệt backup restore và stale-device resolution.

## 18.3 Năm việc đáng làm nhất tiếp theo

1. Sửa AUD-001 để evidence `PARTIAL PASS` làm gate BLOCKED.
2. Tách self-test fixture khỏi deployed-env verification (AUD-002).
3. Đo và enforce sync request byte cap/413 (AUD-003).
4. Chạy full staging rehearsal: real dump restore, health, OAuth, CRUD/sync/delete (AUD-006).
5. Hoàn thiện stale recovery + modal/tab accessibility (AUD-004, AUD-009).

## 18.4 Nếu chỉ có một tuần

- Ngày 1: AUD-001.
- Ngày 2: AUD-002 + docs contradiction nhanh.
- Ngày 3–4: payload measurement, request body cap, 413 tests/client copy.
- Ngày 5: modal focus/tab semantics + mobile status/nav quick fix.
- Ngày 6–7: staging restore/OAuth smoke và evidence; nếu external staging chưa sẵn sàng, dùng thời gian đó hoàn thiện runbook nhưng **không** chuyển gate sang PASS.

## 18.5 Nếu có một tháng

Tuần 1 như trên. Tuần 2 làm stale recovery/import safety. Tuần 3 đo/optimize bulk quiz query, review queue và analytics; quyết định pagination dựa dữ liệu. Tuần 4 extract sync/session/import khỏi `app.js`, thêm lint changed-files và visual/a11y regression, hoàn tất staging release rehearsal.

## 18.6 Kiến trúc cho một người duy trì

Giữ modular monolith Spring Boot, PostgreSQL/Flyway, một static frontend được module hóa dần và một CI pipeline fail-closed. Một deployment backend, một database, không broker/cache trừ khi metric bắt buộc. Đây là điểm cân bằng tốt nhất giữa correctness, học tập, cloud cost và on-call burden.

## 18.7 Scorecard

| Hạng mục | Điểm /10 | Lý do ngắn |
| --- | ---: | --- |
| Product completeness | 8,0 | Nhiều workflow học đã nối UI/backend; một số production UX còn thiếu |
| Architecture | 7,4 | Modular monolith phù hợp; frontend globals/full sync hạn chế |
| Code quality | 6,8 | Validation/DTO/test tốt; hotspot rất lớn |
| Backend | 7,8 | Security/data integrity/service tests mạnh; query/capacity gaps |
| Frontend/UI | 6,8 | Visual/product tốt; a11y/mobile/global architecture còn nợ |
| Security | 7,3 | CSRF/CORS/ownership tốt; CSP/metrics/deployed env gaps |
| Data safety | 6,6 | Tombstone/revision tốt; restore/stale/local durability chưa đóng |
| Test quality | 8,1 | 127 tests tổng PASS; thiếu current prod-like/perf/coverage gate |
| Documentation | 7,0 | Rộng và trung thực; có drift/contradiction |
| Deployment/operations | 5,9 | Runbook/gates có nhưng evidence controls chưa đáng tin hoàn toàn |
| Maintainability | 6,5 | Domain backend rõ; frontend/CSS/test file lớn |
| Portfolio value | 8,7 | Thể hiện nhiều kỹ năng và trade-off thực tế |
| **Tổng thể có trọng số** | **7,2** | Portfolio-ready, hardened MVP; chưa production-ready |

## 18.8 Final decision

**Khuyến nghị hiện tại:** cho phép tiếp tục local/demo/portfolio và beta staging; **không gắn nhãn production-ready và không dựa vào release GO hiện tại** cho đến khi AUD-001, AUD-002, AUD-003 và AUD-006 có evidence PASS thực. Sau đó xử lý stale recovery/accessibility trước khi mở rộng người dùng.

Những nâng cấp “trông xịn” nhưng tạo scope creep hiện tại là microservices, Kubernetes, Redis, event bus, frontend rewrite, native app, Elasticsearch và multi-region. Giá trị lớn nhất trong tháng tới đến từ **truthful release controls, bounded sync, proven restore/OAuth, recovery UX và incremental maintainability**, không đến từ thêm công nghệ.
