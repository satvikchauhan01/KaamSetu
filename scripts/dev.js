// Runs the API and (once it exists) the React client together, with prefixed output.
// Uses only Node built-ins so the root package.json stays dependency-free (R1.4).
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const targets = [{ name: 'server', color: 36 }];
if (fs.existsSync('client/package.json')) targets.push({ name: 'client', color: 35 });

// A PORT set for this whole process (preview tools often set it for the web client)
// must not leak into the API, which takes its port from server/.env instead.
const envFor = (name) => {
  const env = { ...process.env };
  if (name === 'server') delete env.PORT;
  return env;
};

const children = targets.map(({ name, color }) => {
  const child = spawn('npm', ['run', 'dev', '-w', name], { shell: true, env: envFor(name) });
  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  const pipe = (stream, out) => stream.on('data', (chunk) => {
    for (const line of chunk.toString().split(/\r?\n/)) if (line) out.write(prefix + line + '\n');
  });
  pipe(child.stdout, process.stdout);
  pipe(child.stderr, process.stderr);
  child.on('exit', (code) => process.stdout.write(`${prefix}exited with code ${code}\n`));
  return child;
});

process.on('SIGINT', () => {
  children.forEach((c) => c.kill('SIGINT'));
  process.exit(0);
});
