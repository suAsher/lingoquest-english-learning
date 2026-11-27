# Real pronunciation assessment

The user requires hear → speak → automatic acoustic feedback → targeted retry for both personal scripts and normal vocabulary. Recording playback and transcript matching do not satisfy this. User delegates design and selected free allowance first on 2026-11-11.

## Decision and boundary

Implement Azure Speech pronunciation assessment using an operator-configured **F0** resource only. No paid resource creation, S0 upgrade, paid prosody add-on, or calls to public demo endpoints. Global Azure advertises five audio hours monthly for F0; set an additional persisted site budget of four hours monthly, per-user daily request limits, and single upstream concurrency. An actual resource and server-only key are required. The app cannot prove an environment variable describes the real Azure SKU: the deployment operator must verify F0 in Azure before enabling. Shared external use can exhaust the resource earlier; Azure rejection is surfaced without switching tiers.

Current live app has no speech provider credentials. Implementation and simulated tests can be completed independently; real pronunciation acceptance and enabling the live feature remain blocked until an actual F0 resource is configured. Never describe mocked scores as real assessment or this dependency as already delivered.

## Learning flow

- A dedicated “跟读校验” surface for the selected word or short sentence, shared by scripts, vocabulary collection, and review cards.
- Listen normally/slowly, explicitly consent to sending the recording and target text to Azure, click start, then finish and automatically assess. A 30-second limit is enforced by capture and server WAV validation.
- Show actual provider scores, omissions/insertions/unclear words, and returned phoneme information. Let the learner listen to and retry a difficult word, then return to the sentence. No hand-typed input can generate an acoustic result.
- Silence, failed recognition, unavailable provider, missing scores, or invalid results are “无法判断／请重录”, never artificial zero or success. Scores guide practice; they are not absolute correctness or exam grades. Proper names and abbreviations can be unreliable.
- Results live in this practice session only, separate from client-writable script self-check history and vocabulary memory ratings. No auto-completion or invented mastery.

## Contract

Shared TypeScript shapes: `src/pronunciation/types.ts`.

- Authenticated GET `/api/me/pronunciation/capabilities`: enabled/reason, Azure provider, en-US, maxSeconds30, maxReferenceChars500, maxWords60, consent version.
- Authenticated POST `/api/me/pronunciation/assess`: stable UUID requestId, exact target text, word/sentence kind, base64 mono PCM WAV16k16bit, explicit consent version. Existing CSRF, same-origin, X-Account-Id, and account-generation checks apply.
- Result: request ID, exact target, recognized text, actual nullable provider scores, bounded words/errors/phonemes, assessed or unrecognized status. No raw upstream payload or key returned.
- Only this route gets an increased JSON body limit (base64 of at most30seconds audio, ≤1.4MB request). Other endpoint limits stay unchanged.

## Audio and lifecycle

Use a separate assessment recorder so ordinary “录音回听” remains local. Decode browser-generated recordings locally, resample to16kHz mono, emit canonical PCM16 WAV. Stop tracks and revoke playback resources on replacement/unmount.

Only an active, user-started assessment may submit its completed recording. Page hide, account change, navigation, suspension, or cancellation invalidates generation and aborts capture/encoding/network. Late permission grants, onstop, conversions, and responses must not upload or display against another target. Pause demonstrated speech before opening the microphone. Explicit normal finish or max-time finish may assess; background interruptions must not submit.

## Server and cost controls

- Fixed Azure HTTPS resource hostname derived from a validated resource name; no caller-provided URL. Credentials never reach VITE/config endpoints or logs.
- Official short-audio REST endpoint with en-US, detailed, HundredMark, Phoneme, Comprehensive, EnableMiscue. Prosody remains disabled. Maximum30seconds for pronunciation (ordinary speech REST's60second limit is not used).
- Validate canonical WAV bytes, declared lengths, PCM channels/rate/bits, duration, finite sample bounds and a conservative silence check. Bound base64 before decoding.
- Reserve persisted budget before the outbound call. Keep spent reservations on upstream failures for conservative accounting. Duplicate request IDs never call the provider twice within the90-day idempotency window; no automatic network retry.
- Persist only minimal usage metadata/fingerprints, not audio, target text, transcript, scores, or raw errors. Separate site totals from per-user records so account deletion cannot replenish the site allowance. Add soft-delete cleanup and bounded retention.
- Bound upstream timeout/response size; safe provider error messages; no automatic switch to another paid provider.

## Verification

TDD unit/integration tests for codecs, validation, auth/CSRF/identity, unavailable provider, quotas/concurrency/idempotency, response mapping, no-speech/missing fields, upstream failures, and lifecycle cancellation. Browser tests use explicitly simulated provider replies and synthetic microphone for workflow only. Final real acceptance must compare intelligible expected audio, different words, and silence against the configured service; do not infer pronunciation accuracy from synthetic browser flows.

## Sources checked 2026-11-11

- https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/rest-speech-to-text-short
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/how-to-pronunciation-assessment
- https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-services-quotas-and-limits

Tencent's old basic product is retiring; the current product has paid packages and possible automatic postpaid usage. It is not selected under the user's current free-first preference.

## Implementation and validation status

Candidate source/frontend/API version0.16.0, not deployed. Existing production remains frontend0.15.5/API0.15.2. The user confirmed they do not currently have/know a Microsoft account or Azure subscription. The remaining dependency is a real F0 resource, server-only credentials, real acoustic validation, and then deployment.

- Implemented dedicated capture/PCM conversion, provider adapter, authenticated quota-controlled API, current-session feedback and retry, script/collection/review entrypoints. Ordinary recording remains local. No new dependencies or paid calls.
- Frontend151files/1,367tests pass; complete coverage includes the new pronunciation modules and review entrypoint: statements96.19%,branches91.43%,functions97.28%,lines97.61%.
- Backend100tests pass; fullAPI coverage statements/lines98.07%,branches94.31%,functions99.37%. Newassessmentmodules statements99.40%,branches97.39%,functions100%.
- Browser17/17pass40.5seconds with real Chrome synthetic microphone capture/decoding/resampling and explicitly mocked assessment replies. Existing13personal-script/recoverycases plus4newassessmentcases pass. No real Azure call occurred.
- Independent security/correctness review: no remaining P1/P2; targeted backend15/15 andfrontend136/136pass. Fixed hyphenated target validation, inserted-word coaching, phoneme length consistency, and stopped/hung-recording/decoder cleanup. Added5secondonstop and15secondconversion watchdogs.
- Candidate artifacts are prepared; package creation does not establish acoustic readiness. `release/LingoQuest-PWA-0.16.0.zip`:55,408,916bytes, SHA256`a27277289feb25a793552fd5f1758da74e50086c9b10a1c71a817fc5b6c7208b`. API candidate `/private/tmp/lingoquest-api-0.16.0.tar.gz`:265,691bytes/46files, SHA256`b4cb6a01cb6b4b1e5f6bd71c207b84467bff33573ddcece0db3750c796d5d8bd`. Front cache identifier`28814c6ac108f841`,1,651offlinefiles.

Setup handoff: `docs/pronunciation.md`; safe blank template `server/pronunciation.env.example`. Do not put resource keys in chat or public build files. Actual Azure resource hostname and SKU must be verified, not guessed from its display name.

## 2026-11-11 最终方案调整：本站模型

用户明确要求无需自行开通云账号，并授权完成上线。Azure没有可用账户/资源，故改为复用腾讯云CPU：faster-whisper base.en INT8独立转写 + 固定摘要的Wav2Vec2-LV60 INT8音素识别 + eSpeak英语参考。两路识别都不输入参考答案；之后才进行对照。保留Azure适配器默认不调用，不自动切换收费方案。

产品输出是声音匹配／疑似差异／无法判断，不把ASR置信度、文本编辑距离或未校准的音素概率包装成百分制发音成绩。短词以声学证据为主，辅助转写可能误听；自然连读、口音和词典推测的已知变体只作不确定提示。逐句、单词重练、收藏及复习入口共用同一流程。

上线门槛：所有边界与生命周期测试通过；真实模型正确词至少能匹配，明确错词不得误匹配；静音与噪声拒判；公开真人样本用于发现参考音差异；实测双模型约1GiB峰值RSS、短音频约1–2秒处理，不挤占原应用。部署使用非特权独立进程、1800MiB硬上限、单并发、45秒硬截止、固定本机接口。API保持账号、CSRF和用量保护，不保存录音或文本。实际发布记录、回滚点和公网验收以部署说明为准。
