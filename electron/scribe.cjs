const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { Readable } = require("node:stream");

/*
 * Reads photos of handwritten pages on this computer. The engine (llama.cpp)
 * and the model are downloaded when they are first wanted, and checked against
 * the checksums below. The engine runs as a program of its own, answers only
 * this computer and only to a password made up for each start, and is let go
 * when Scribe is closed or has had nothing to read for a while. Should the app
 * crash and leave it behind, it puts the model down by itself.
 */
const BUILD = "b13721";
const ENGINES = {
  "win32-x64": { file: "win-vulkan-x64.zip", size: 31191694, sum: "3f70ff3e095674ff18579206c09eaf1a19f662b59fdea535fca6d7a589bdc2f5" },
  "win32-arm64": { file: "win-cpu-arm64.zip", size: 15611283, sum: "16a0886ed9e4dfbff2ac236d766022a35cab255cb20c805239d1523c9157723e" },
  "darwin-arm64": { file: "macos-arm64.tar.gz", size: 17924526, sum: "0eda63d9a9d1753cde83c7441f32f4dab3d63b7834a1c58cfa5655a7eebfeb3b" },
  "linux-x64": { file: "ubuntu-vulkan-x64.tar.gz", size: 29524397, sum: "ccf4c5691d82352832cb7db4f019e2dac875ad92654ce5b706ad89db42bb3e01" },
};
const engineAt = (file) => `https://github.com/ggml-org/llama.cpp/releases/download/${BUILD}/llama-${BUILD}-bin-${file}`;

const MODELS = require("./scribeModels.cjs");
const IDLE = 2 * 60 * 1000;

const stopped = () => Object.assign(new Error("Stopped."), { name: "AbortError" });

function createScribe({ folder, fetch, tell = () => {}, platform = process.platform, arch = process.arch, models = MODELS, idle = IDLE }) {
  const engine = ENGINES[`${platform}-${arch}`];
  const engineHome = path.join(folder, `engine-${BUILD}`);
  const program = platform === "win32" ? "llama-server.exe" : "llama-server";
  /** The engine that is running, and the one job being done. */
  let running = null;
  let job = null;
  let rest = null;

  const fileOf = (file) => path.join(folder, "models", file.name);
  const sizeOf = (file) => {
    try {
      return fs.statSync(file).size;
    } catch {
      return 0;
    }
  };
  const hasModel = (model) => model.files.every((file) => sizeOf(fileOf(file)) === file.size);
  const programAt = () => {
    try {
      return fs.readFileSync(path.join(engineHome, "ready"), "utf8");
    } catch {
      return null;
    }
  };

  function status() {
    return {
      able: !!engine,
      memory: os.totalmem(),
      busy: !!job,
      models: Object.entries(models).map(([id, model]) => ({ id, ready: hasModel(model) && !!programAt(), size: model.files.reduce((sum, file) => sum + file.size, 0), memory: model.memory })),
    };
  }

  /** One thing at a time, with a way to stop it. */
  async function only(act) {
    if (job) throw new Error("Scribe is still busy with something else.");
    const mine = new AbortController();
    job = mine;
    clearTimeout(rest);
    try {
      return await act(mine.signal);
    } catch (reason) {
      throw mine.signal.aborted ? stopped() : reason;
    } finally {
      job = null;
      if (running) rest = setTimeout(letGo, idle);
    }
  }

  /** Goes on from where an earlier try stopped, and only keeps a file that is what it should be. */
  async function get({ url, size, sum }, target, signal, onBytes) {
    if (sizeOf(target) === size) return onBytes(size);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const part = `${target}.part`;
    let have = sizeOf(part);
    if (have > size) {
      fs.rmSync(part);
      have = 0;
    }
    if (have < size) {
      const reply = await fetch(url, { signal, headers: have ? { Range: `bytes=${have}-` } : {} });
      if (!reply.ok || !reply.body) throw new Error("The download didn't start. Check the internet connection and try again.");
      if (have && reply.status !== 206) have = 0;
      onBytes(have);
      const out = fs.createWriteStream(part, { flags: have ? "a" : "w" });
      const failed = new Promise((_, reject) => out.once("error", reject));
      failed.catch(() => {});
      try {
        for await (const bytes of Readable.fromWeb(reply.body)) {
          if (signal.aborted) throw stopped();
          have += bytes.length;
          if (!out.write(bytes)) await Promise.race([new Promise((done) => out.once("drain", done)), failed]);
          onBytes(have);
        }
      } finally {
        await Promise.race([new Promise((done) => out.end(done)), failed.catch(() => {})]);
      }
    }
    onBytes(size, true);
    const hash = crypto.createHash("sha256");
    for await (const bytes of fs.createReadStream(part)) {
      if (signal.aborted) throw stopped();
      hash.update(bytes);
    }
    if (hash.digest("hex") !== sum) {
      if (sizeOf(part) >= size) fs.rmSync(part);
      throw new Error("The download was cut short. Try again to go on from there.");
    }
    fs.renameSync(part, target);
  }

  function unpack(archive, into) {
    fs.mkdirSync(into, { recursive: true });
    // Windows has had tar since 2018, and it opens zips too. By its full path, so no other tar is found first.
    const tar = platform === "win32" ? path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe") : "tar";
    return new Promise((resolve, reject) => {
      const unpacking = spawn(tar, ["-xf", archive, "-C", into], { windowsHide: true, stdio: "ignore" });
      unpacking.once("error", () => reject(new Error("Couldn't unpack the page reader.")));
      unpacking.once("exit", (code) => (code === 0 ? resolve() : reject(new Error("Couldn't unpack the page reader."))));
    });
  }

  async function getEngine(signal, onBytes) {
    if (programAt()) return;
    const archive = path.join(engineHome, engine.file);
    await get({ url: engineAt(engine.file), ...engine }, archive, signal, onBytes);
    await unpack(archive, engineHome);
    const found = fs.readdirSync(engineHome, { recursive: true }).find((name) => path.basename(String(name)) === program);
    if (!found) throw new Error("Couldn't unpack the page reader.");
    fs.writeFileSync(path.join(engineHome, "ready"), String(found));
    fs.rmSync(archive);
  }

  function download(id) {
    return only(async (signal) => {
      const model = models[id];
      if (!engine || !model) throw new Error("This computer can't read pages.");
      const parts = [...(programAt() ? [] : [{ size: engine.size, run: (onBytes) => getEngine(signal, onBytes) }]), ...model.files.map((file) => ({ size: file.size, run: (onBytes) => get(file, fileOf(file), signal, onBytes) }))];
      const total = parts.reduce((sum, part) => sum + part.size, 0);
      fs.mkdirSync(folder, { recursive: true });
      const space = await fs.promises.statfs(folder).then(({ bavail, bsize }) => bavail * bsize, () => Infinity);
      const here = model.files.reduce((sum, file) => sum + sizeOf(fileOf(file)) + sizeOf(`${fileOf(file)}.part`), 0);
      if (space < total - here + 500_000_000) throw new Error("Not enough room on this computer.");
      let before = 0;
      let last = 0;
      for (const part of parts) {
        await part.run((bytes, checking = false) => {
          if (Date.now() - last < 200 && !checking) return;
          last = Date.now();
          tell({ done: before + bytes, total, checking });
        });
        before += part.size;
      }
    });
  }

  const freePort = () =>
    new Promise((resolve, reject) => {
      const probe = net.createServer();
      probe.once("error", reject);
      probe.listen(0, "127.0.0.1", () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
      });
    });

  function ask(server, method, where, body, signal) {
    return new Promise((resolve, reject) => {
      const request = http.request({ host: "127.0.0.1", port: server.port, method, path: where, signal, headers: { Authorization: `Bearer ${server.key}`, "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) } }, (reply) => {
        const parts = [];
        reply.on("data", (part) => parts.push(part));
        reply.once("error", reject);
        reply.once("end", () => resolve({ code: reply.statusCode, body: Buffer.concat(parts).toString("utf8") }));
      });
      request.once("error", reject);
      request.end(body);
    });
  }

  function letGo() {
    clearTimeout(rest);
    // Asked nicely, it would finish the page first.
    running?.child.kill("SIGKILL");
    running = null;
  }

  async function start(id, signal) {
    if (running?.id === id) return running;
    letGo();
    const model = models[id];
    const [reader, eyes] = model.files.map(fileOf);
    const at = path.join(engineHome, programAt());
    const server = { id, port: await freePort(), key: crypto.randomBytes(24).toString("hex"), ended: null, said: "", child: null };
    // Closed while the port was being found: nothing would ever stop it after this.
    if (signal.aborted) throw stopped();
    // The graphics card is used when there is one, as far as its memory goes.
    server.child = spawn(at, ["-m", reader, "--mmproj", eyes, "--host", "127.0.0.1", "--port", String(server.port), "-c", String(model.context), "-np", "1", "--no-ui", "--offline", "--sleep-idle-seconds", String(Math.ceil(idle / 1000) + 60)], {
      cwd: path.dirname(at),
      env: { ...process.env, LLAMA_API_KEY: server.key },
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });
    server.child.stderr.on("data", (text) => (server.said = (server.said + text).slice(-4000)));
    server.child.once("error", () => (server.ended = -1));
    server.child.once("exit", (code) => {
      server.ended = code ?? -1;
      if (running === server) running = null;
    });
    running = server;
    const until = Date.now() + 10 * 60 * 1000;
    while (Date.now() < until) {
      if (signal.aborted) {
        letGo();
        throw stopped();
      }
      if (server.ended !== null) {
        // Windows' own code for a missing library.
        if (server.ended === 3221225781) throw new Error("The page reader needs the Microsoft Visual C++ Redistributable. Install it from Microsoft, then try again.");
        console.error(server.said);
        throw new Error("The page reader couldn't start. Close other apps and try again.");
      }
      if (await ask(server, "GET", "/health", "", signal).then(({ code }) => code === 200, () => false)) return server;
      await new Promise((done) => setTimeout(done, 200));
    }
    letGo();
    throw new Error("The page reader took too long to start.");
  }

  function read(id, jpeg) {
    return only(async (signal) => {
      const model = models[id];
      if (!engine || !model || !hasModel(model) || !programAt()) throw new Error("Download the page reader first.");
      const server = await start(id, signal);
      const body = JSON.stringify({
        messages: [{ role: "user", content: [{ type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpeg.toString("base64")}` } }, { type: "text", text: model.ask }] }],
        temperature: 0,
        max_tokens: 3000,
        chat_template_kwargs: { enable_thinking: false },
      });
      const answer = await ask(server, "POST", "/v1/chat/completions", body, signal).catch((reason) => {
        // Hanging up doesn't always stop it.
        letGo();
        throw reason.name === "AbortError" ? reason : new Error("The page reader stopped. Close other apps and try again.");
      });
      if (answer.code !== 200) throw new Error("Couldn't read that page. Try again.");
      return JSON.parse(answer.body).choices[0].message.content;
    });
  }

  return {
    status,
    download,
    read,
    stop: () => job?.abort(),
    /** Scribe was closed: nothing more to read for now. */
    rest() {
      if (!job) letGo();
    },
    remove(id) {
      if (job) throw new Error("Scribe is still busy with something else.");
      if (running?.id === id) letGo();
      for (const file of models[id]?.files ?? []) for (const at of [fileOf(file), `${fileOf(file)}.part`]) fs.rmSync(at, { force: true, maxRetries: 5, retryDelay: 200 });
    },
    /** The app is closing. */
    close() {
      job?.abort();
      letGo();
    },
  };
}

module.exports = { createScribe };
