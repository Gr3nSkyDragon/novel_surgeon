const net = require("node:net");
const os = require("node:os");

/*
 * Carries bytes between the phone app and the window that is waiting for it.
 * The page locks them (see src/model/link.ts); nothing here can read them.
 * Nothing listens until Apprentice is open, and it stops when that closes,
 * unless the writer has phones keep in step by themselves.
 *
 * Each conversation: a 16-byte greeting to the phone, one message from it, one
 * answer back. A message is its length in four bytes, then itself.
 */
const HELLO = 16;
const MOST = 256 * 1024 * 1024;
const QUIET = 15_000;
/** Phones that may wait their turn. */
const QUEUE = 4;

const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
/** Only machines on the same network, never the internet. */
const isNearby = (address = "") => {
  const ip = address.replace(/^::ffff:/, "");
  return net.isIPv4(ip) && (isPrivate(ip) || /^(127|169\.254)\./.test(ip));
};

/** This computer's addresses. Home networks are mostly 192.168; the others are often virtual machines. */
function homeAddresses(faces = os.networkInterfaces()) {
  const found = Object.values(faces).flatMap((list) => (list ?? []).filter((face) => face.family === "IPv4" && isPrivate(face.address)).map((face) => face.address));
  return [...new Set(found)].sort((a, b) => Number(b.startsWith("192.")) - Number(a.startsWith("192."))).slice(0, 6);
}

function frame(data) {
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  return Buffer.concat([size, data]);
}

/** The phone's message. Kept as it arrives, so a false size takes no memory. */
function readFrame(phone) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let got = 0;
    let size = -1;
    phone.on("data", (part) => {
      parts.push(part);
      got += part.length;
      if (size < 0 && got >= 4) size = Buffer.concat(parts).readUInt32BE(0);
      if (size > MOST) reject(new Error("too large"));
      else if (size >= 0 && got >= size + 4) resolve(Buffer.concat(parts).subarray(4, size + 4));
    });
    phone.on("close", () => reject(new Error("gone")));
  });
}

/** `passOn` gives a message to the page, which must call `answer` once for each. `onGone` says the phone hung up before that. */
function createLink({ passOn, onGone = () => {}, addresses = homeAddresses }) {
  let open = null;

  async function converse(line, phone) {
    if (phone.destroyed) return;
    phone.setTimeout(QUIET, () => phone.destroy());
    phone.write(line.hello);
    let message;
    try {
      message = await readFrame(phone);
    } catch {
      return phone.destroy();
    }
    if (line !== open) return;
    phone.setTimeout(0);
    phone.once("close", onGone);
    const answer = await new Promise((resolve) => {
      line.answer = resolve;
      passOn(message);
    });
    line.answer = null;
    phone.off("close", onGone);
    if (!answer) return phone.destroy();
    // Even if the phone has gone, its greeting is used up.
    line.hello = answer.hello;
    phone.setTimeout(QUIET, () => phone.destroy());
    phone.end(frame(answer.data));
  }

  function stop() {
    const line = open;
    open = null;
    if (!line) return Promise.resolve();
    line.answer?.(null);
    for (const phone of line.phones) phone.destroy();
    return new Promise((resolve) => line.server.close(resolve));
  }

  async function listen(port, hello) {
    await stop();
    if (hello?.length !== HELLO) throw new Error("That greeting was not valid.");
    const hosts = addresses();
    if (!hosts.length) throw new Error("This computer isn't on a home network. Connect it to the same network as the phone, by Wi-Fi or cable.");
    const line = { hello: Buffer.from(hello), phones: new Set(), answer: null, server: null };
    let turn = Promise.resolve();
    line.server = net.createServer((phone) => {
      phone.on("error", () => phone.destroy());
      if (line !== open || !isNearby(phone.remoteAddress) || line.phones.size >= QUEUE) return phone.destroy();
      line.phones.add(phone);
      phone.on("close", () => line.phones.delete(phone));
      // One at a time.
      turn = turn.then(() => converse(line, phone)).catch(() => phone.destroy());
    });
    const bind = (at) =>
      new Promise((resolve, reject) => {
        line.server.once("error", reject);
        line.server.listen(at, "0.0.0.0", () => (line.server.off("error", reject), resolve()));
      });
    open = line;
    try {
      // Another program may have the usual port. The code says which one it is.
      await bind(port).catch(() => bind(0));
    } catch (reason) {
      if (open === line) open = null;
      throw new Error(`Could not start listening: ${reason.message}`);
    }
    return { port: line.server.address().port, hosts, name: os.hostname().replace(/\.(local|lan|home)$/i, "") };
  }

  return {
    listen,
    stop,
    answer: (data, hello) => open?.answer?.({ data: Buffer.from(data), hello: Buffer.from(hello) }),
  };
}

module.exports = { createLink, homeAddresses, isNearby };
