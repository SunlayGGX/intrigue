// Stands in for llama-server in tests: the same doors, with answers known beforehand.
import http from 'node:http';
const arg = (n) => process.argv[process.argv.indexOf(n) + 1], WRONG = { tehn: ['then', 'spelling'], goed: ['went', 'grammar'], choisies: ['choisis', 'grammar'], slowly: ['slow', 'vocabulary'] }; // the last one is no mistake: the second reading says so
http.createServer(async (q, r) => {
  if (q.url === '/health') return r.writeHead(200).end('{"status":"ok"}');
  if (q.headers.authorization !== `Bearer ${process.env.LLAMA_API_KEY}`) return r.writeHead(401).end();
  let body = ''; for await (const b of q) body += b; const x = JSON.parse(body), system = x.messages[0].content, last = x.messages.at(-1).content;
  if (process.env.FAKE_LOG) (await import('node:fs')).appendFileSync(process.env.FAKE_LOG, `${body}\n`);
  if (last.includes('die now')) process.exit(3);
  const text = /<paragraph>\n([\s\S]*)\n<\/paragraph>/.exec(last)?.[1], glossary = /## Glossary of the team\n- ([^\n]*)/.exec(system)?.[1];
  const answer = x.response_format?.json_schema.schema.properties.title ? JSON.stringify({ title: 'The hissing radio.', line: 'Noor hears a voice.' })
    : x.response_format && !text ? JSON.stringify({ verdicts: [...last.matchAll(/^(\d+)\. [^]*?\(“(.*?)” to/gm)].map(([, n, w]) => ({ number: Number(n), why: 'x', mistake: w !== 'slowly' })) })
    : x.response_format ? JSON.stringify({ mistakes: Object.entries(WRONG).filter(([w]) => text.includes(w)).map(([quote, [fix, kind]]) => ({ quote, fix, kind, why: `“${quote}” is not right here.` })) })
    : system.startsWith('You are a dictionary') ? (/^zorgle/i.test(last) ? '?' : '[noun] A word that no dictionary has yet.\n[verb] To act like it.')
      : `She looks at the lever because she knows the voice. ${glossary ? `The team says: ${glossary}` : 'Nothing in the glossary.'} Asked ${x.messages.filter((m) => m.role === 'user').length} times.`;
  r.writeHead(200, { 'content-type': 'text/event-stream' }); q.socket.on('close', () => { if (process.env.FAKE_LOG && !r.writableEnded) import('node:fs').then((fs) => fs.appendFileSync(process.env.FAKE_LOG, '"stopped"\n')); });
  for (const w of answer.match(/\s*\S+/g)) { if (r.destroyed) return; r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: w } }] })}\n\n`); await new Promise((ok) => setTimeout(ok, Number(process.env.FAKE_SLOW ?? 4))); }
  r.end('data: [DONE]\n\n');
}).listen(Number(arg('--port')), '127.0.0.1');
