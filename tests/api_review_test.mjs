// #798: API reviewer and builder settings (output_config.effort, Opus SSE streaming + max_tokens, anthropic-version 2026-10-21).
// usage: node tests/api_review_test.mjs <repo>   prints {"passed":N,"of":M,"failed":[...]}
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = resolve(process.argv[2] || join(import.meta.dirname, '..'));
const reviewPath = join(repo, '.github/claude/review.mjs');
const buildPath = join(repo, '.github/claude/build.mjs');
const reviewMdPath = join(repo, '.github/claude/review.md');

const buildText = readFileSync(buildPath, 'utf8');
const reviewMdText = readFileSync(reviewMdPath, 'utf8');

const results = [];
const check = (label, ok, detail = '') => {
  results.push(ok ? null : detail ? `${label}: ${detail}` : label);
};

// 1. Syntax checks
for (const [name, file] of [['review.mjs', reviewPath], ['build.mjs', buildPath]]) {
  const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  check(`${name} passes node --check`, r.status === 0, (r.stderr || '').trim());
}

// 2. Import helpers from review.mjs
const { ANTHROPIC_VERSION, reviewRequest, readMessageStream, formatReviewBody } = await import(pathToFileURL(reviewPath).href);

check('review.mjs pins anthropic-version 2026-10-21', ANTHROPIC_VERSION === '2026-10-21', ANTHROPIC_VERSION);

const opusReq = reviewRequest({ model: 'claude-opus-5-6', system: 'sys', user: 'diff' });
check('Opus request sets effort high', opusReq.output_config?.effort === 'high', JSON.stringify(opusReq.output_config));
check('Opus request streams with max_tokens >= 32000', opusReq.stream === true && opusReq.max_tokens >= 32000, JSON.stringify({ stream: opusReq.stream, max_tokens: opusReq.max_tokens }));
check(
  'Opus request omits sampling params and disabled thinking',
  !('temperature' in opusReq) && !('top_p' in opusReq) && !('top_k' in opusReq) && !('thinking' in opusReq),
);

const sonnetReq = reviewRequest({ model: 'claude-sonnet-5-6', system: 'sys', user: 'diff' });
check('Sonnet request sets effort medium', sonnetReq.output_config?.effort === 'medium', JSON.stringify(sonnetReq.output_config));
check('Sonnet request sets max_tokens 20000 without stream', sonnetReq.max_tokens === 20000 && !sonnetReq.stream, JSON.stringify({ stream: sonnetReq.stream, max_tokens: sonnetReq.max_tokens }));
check(
  'Sonnet request omits sampling params',
  !('temperature' in sonnetReq) && !('top_p' in sonnetReq) && !('top_k' in sonnetReq),
);

// 3. build.mjs checks
check('build.mjs pins anthropic-version 2026-10-21', buildText.includes("'anthropic-version': '2026-10-21'"));
check('build.mjs sets effort by tier', /T1: 'low', T2: 'medium', T3: 'high'/.test(buildText) && /output_config:\s*\{\s*effort:\s*EFFORT\[tier\]\s*\}/.test(buildText));
check('build.mjs leaves room for thinking', /max_tokens:\s*32000\b/.test(buildText));
check('build.mjs does not send removed sampling parameters', !/\b(?:temperature|top_p|top_k)\s*:/.test(buildText));

// 4. review.md documents settings
check('review.md documents effort, streaming/max_tokens, and API version', reviewMdText.includes('2026-10-21') && reviewMdText.includes('32000') && reviewMdText.includes('medium'));

// 5. SSE stream parser tests (including split multi-byte UTF-8 chunks)
function toByteStream(text, chunkSize) {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunkSize) {
        controller.enqueue(bytes.slice(i, i + chunkSize));
      }
      controller.close();
    },
  });
}

const normalSse = [
  ': keep-alive',
  '',
  'event: message_start',
  'data: {"type":"message_start","message":{"id":"msg_1","type":"message","role":"assistant","content":[],"stop_reason":null,"usage":{"input_tokens":42100,"output_tokens":1}}}',
  '',
  'event: ping',
  'data: {"type":"ping"}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"Checking merge — edge case…"}}',
  '',
  'event: content_block_stop',
  'data: {"type":"content_block_stop","index":0}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":1,"content_block":{"type":"text","text":""}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"Tier: T3 Critical\\n\\n"}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"No findings."}}',
  '',
  'event: content_block_stop',
  'data: {"type":"content_block_stop","index":1}',
  '',
  'event: message_delta',
  'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":3456}}',
  '',
  'event: message_stop',
  'data: {"type":"message_stop"}',
  '',
].join('\n');

const normalOut = await readMessageStream(toByteStream(normalSse, 7));
check('SSE parser assembles thinking and text blocks across 7-byte UTF-8 chunks', !normalOut.error && normalOut.content.length === 2, JSON.stringify(normalOut.error));
check('SSE parser preserves UTF-8 em-dash and ellipsis in thinking', normalOut.content?.[0]?.thinking === 'Checking merge — edge case…', normalOut.content?.[0]?.thinking);
check('SSE parser preserves text content', normalOut.content?.[1]?.text === 'Tier: T3 Critical\n\nNo findings.', normalOut.content?.[1]?.text);
check('SSE parser keeps input_tokens from message_start and output_tokens from message_delta', normalOut.usage?.input_tokens === 42100 && normalOut.usage?.output_tokens === 3456, JSON.stringify(normalOut.usage));
check('SSE parser sets stop_reason end_turn', normalOut.stop_reason === 'end_turn', normalOut.stop_reason);

const SHA = 'c'.repeat(40);
const normalFmt = formatReviewBody({ model: 'claude-opus-5-5', sha: SHA, out: normalOut });
check('formatReviewBody formats clean Opus reply with token footer', !normalFmt.cut && normalFmt.body.startsWith(`Claude review (API, claude-opus-5-5) of ${SHA}\n\n`) && normalFmt.body.includes('42100 tokens in, 3456 out.'));

const cutoffSse = [
  'event: message_start',
  'data: {"type":"message_start","message":{"usage":{"input_tokens":50000,"output_tokens":0}}}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"1234567890"}}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":1,"content_block":{"type":"redacted_thinking","data":"abcdef"}}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":2,"content_block":{"type":"text","text":""}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":2,"delta":{"type":"text_delta","text":"Tier: T3"}}',
  '',
  'event: message_delta',
  'data: {"type":"message_delta","delta":{"stop_reason":"max_tokens"},"usage":{"output_tokens":32000}}',
  '',
  'event: message_stop',
  'data: {"type":"message_stop"}',
  '',
].join('\r\n');

const cutoffOut = await readMessageStream(toByteStream(cutoffSse, 13));
const cutoffFmt = formatReviewBody({ model: 'claude-opus-5-5', sha: SHA, out: cutoffOut });
check(
  'max_tokens SSE stream preserves cut-off marker and Spent on breakdown',
  cutoffFmt.cut &&
    cutoffFmt.body.includes('**Reading cut off at the length cap: findings incomplete. Not a passed gate.**') &&
    cutoffFmt.body.includes('(Spent on: thinking 10 chars, redacted_thinking 6 chars, text 8 chars.)'),
  cutoffFmt.body,
);

const refusedSse = [
  'event: content_block_start',
  'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":"Tier: T3 No findings"}}',
  '',
  'event: message_delta',
  'data: {"type":"message_delta","delta":{"stop_reason":"refusal","stop_details":{"type":"refusal","category":"cryptanalysis"}}}',
  '',
  'event: message_stop',
  'data: {"type":"message_stop"}',
  '',
  '',
].join('\n');
const refusedFmt = formatReviewBody({ model: 'claude-opus-5-5', sha: SHA, out: await readMessageStream(toByteStream(refusedSse, 17)) });
check(
  'a refused reply is posted as could not run, with its category and none of its text',
  refusedFmt.cut && refusedFmt.body.split('\n')[0].includes('could not run') && refusedFmt.body.includes('cryptanalysis') && !refusedFmt.body.includes('No findings'),
  refusedFmt.body,
);
const emptyFmt = formatReviewBody({ model: 'claude-opus-5-5', sha: SHA, out: { content: [{ type: 'thinking', thinking: 'x' }], stop_reason: 'end_turn' } });
check('an empty finished reply is posted as could not run', emptyFmt.cut && /could not run: the reply was empty/.test(emptyFmt.body), emptyFmt.body);

const errSse = [
  'event: message_start',
  'data: {"type":"message_start","message":{"usage":{"input_tokens":100}}}',
  '',
  'event: error',
  'data: {"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}',
  '',
].join('\n');
const errOut = await readMessageStream(toByteStream(errSse, 11));
check('SSE error event returns error object', errOut.error?.type === 'overloaded_error' && errOut.error?.message === 'Overloaded', JSON.stringify(errOut));

const truncatedSse = [
  'event: message_start',
  'data: {"type":"message_start","message":{"usage":{"input_tokens":100}}}',
  '',
  'event: content_block_start',
  'data: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}',
  '',
  'event: content_block_delta',
  'data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"No findings."}}',
  '',
].join('\n');
const truncOut = await readMessageStream(toByteStream(truncatedSse, 19));
check('truncated SSE stream without message_stop fails closed', truncOut.error?.type === 'stream_incomplete', JSON.stringify(truncOut));

const emptyOut = await readMessageStream(null);
check('null stream returns stream_empty error', emptyOut.error?.type === 'stream_empty', JSON.stringify(emptyOut));

const failed = results.filter(Boolean);
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
process.exit(failed.length ? 1 : 0);
