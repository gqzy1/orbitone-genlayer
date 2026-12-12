import drift from "./state-drift.json";
import session from "./browser.json";
import {
  resetReplay,
  replayBand,
  pair,
  host,
  hosts,
  nearest,
  menu,
  recall,
  switchSystem,
} from "./instrument.js";
import net from "./network.json";
import wide from "./state-pass.json";
import narrow from "./state-miss.json";
import catalog from "./catalog.json";
const $ = (id) => document.getElementById(id),
  q = (s) => document.querySelector(s);
const address = net.address,
  explorer = "https://explorer-studio.genlayer.com/",
  short = (x) => x.slice(0, 6) + "…" + x.slice(-4);
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const link = (href, label) =>
  '<a href="' +
  esc(href) +
  '" target="_blank" rel="noopener">' +
  esc(label) +
  " ↗︎</a>";
const txLink = (h) => link(explorer + "tx/" + h, short(h));
const valid = (who, id) =>
  /^0x[a-f0-9]{40}$/i.test(who) && /^[a-zA-Z0-9]{1,32}$/.test(id);
const providers = new Map(),
  panel = $("panel"),
  dialog = $("connect");
let user,
  provider,
  local,
  lib,
  reader,
  chain,
  busy = false;
const historyKey = "orbitone:" + address;
let recent = [];
try {
  recent = JSON.parse(localStorage.getItem(historyKey) || "[]").filter(
    (t) =>
      valid(t.who, t.id) &&
      valid(t.signer, t.id) &&
      /^0x[a-fA-F0-9]{64}$/.test(t.hash) &&
      ["resolve", "inscribe"].includes(t.fn),
  );
} catch {}
function remember() {
  try {
    localStorage.setItem(historyKey, JSON.stringify(recent.slice(0, 40)));
  } catch {}
}
function open(section, html) {
  $("notice").hidden = true;
  $("section").textContent = section;
  $("content").innerHTML = html;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}
function modal(html) {
  $("modal").innerHTML = html;
  dialog.showModal();
}
$("close").onclick = () => panel.close();
$("offWallet").onclick = () => dialog.close();
function notice(text, hash) {
  const n = $("notice");
  (dialog.open ? dialog : panel.open ? panel : document.body).append(n);
  n.textContent = text;
  n.hidden = false;
  if (hash) n.insertAdjacentHTML("beforeend", " " + txLink(hash));
}
for (const el of [panel, dialog])
  el.addEventListener("close", () => {
    if (el.contains($("notice"))) {
      $("notice").hidden = true;
      document.body.append($("notice"));
    }
  });
$("notice").onclick = () => {
  $("notice").hidden = true;
};
async function run(fn) {
  if (busy) {
    notice("A transmission is in progress.");
    return;
  }
  busy = true;
  try {
    await fn();
  } catch (e) {
    notice(e.shortMessage || e.message || String(e));
  } finally {
    busy = false;
  }
}
async function sdk() {
  if (!reader) {
    const [m, c] = await Promise.all([
      import("genlayer-js"),
      import("genlayer-js/chains"),
    ]);
    lib = m;
    chain = c.studionet;
    reader = lib.createClient({ chain });
  }
  return reader;
}
window.addEventListener("eip6963:announceProvider", (e) =>
  providers.set(e.detail.provider, e.detail.info.name),
);
window.dispatchEvent(new Event("eip6963:requestProvider"));
function disconnect() {
  user = provider = local = null;
  $("wallet").classList.remove("linked");
  q("#wallet span").textContent = "Connect wallet";
}
function wallet() {
  if (window.ethereum && !providers.has(window.ethereum))
    providers.set(window.ethereum, "Browser wallet");
  if (window.okxwallet && !providers.has(window.okxwallet))
    providers.set(window.okxwallet, "OKX Wallet");
  const list = [...providers];
  modal(
    "<h3>Link a wallet</h3><p>Stable Studionet · 61999. Only use test GEN.</p>" +
      (user
        ? "<p>" + esc(user) + '</p><button id="off">Disconnect</button>'
        : list
            .map(
              ([p, n], i) =>
                '<button data-p="' + i + '">' + esc(n) + "</button>",
            )
            .join("") +
          '<button id="temp">Create temporary test wallet</button><p>The temporary signer lives in memory until reload or disconnect. It requests free test GEN on first use. Save the record link before leaving. Never send real funds.</p>'),
  );
  if (user) {
    $("off").onclick = () => {
      disconnect();
      dialog.close();
    };
    return;
  }
  $("modal")
    .querySelectorAll("button")
    .forEach(
      (btn) =>
        (btn.onclick = () => {
          dialog.close();
          run(async () => {
            await sdk();
            if (btn.id === "temp") {
              local = lib.createAccount(lib.generatePrivateKey());
              user = local.address;
            } else {
              const p = list[btn.dataset.p][0];
              const [a] = await p.request({ method: "eth_requestAccounts" });
              if (
                BigInt(await p.request({ method: "eth_chainId" })) !== 61999n
              ) {
                try {
                  await p.request({
                    method: "wallet_switchEthereumChain",
                    params: [{ chainId: "0xf22f" }],
                  });
                } catch (e) {
                  if (e.code !== 4902) throw e;
                  await p.request({
                    method: "wallet_addEthereumChain",
                    params: [
                      {
                        chainId: "0xf22f",
                        chainName: "GenLayer Studionet",
                        nativeCurrency: {
                          name: "GEN",
                          symbol: "GEN",
                          decimals: 18,
                        },
                        rpcUrls: ["https://studio.genlayer.com/api"],
                      },
                    ],
                  });
                }
              }
              if (BigInt(await p.request({ method: "eth_chainId" })) !== 61999n)
                throw Error("Switch to Studionet and reconnect.");
              provider = p;
              user = a;
              for (const event of ["accountsChanged", "chainChanged"])
                p.on?.(event, () => {
                  if (provider === p) disconnect();
                });
            }
            q("#wallet span").textContent = short(user);
            $("wallet").classList.add("linked");
            if ($("sign")) $("sign").textContent = $("sign").dataset.action;
            if (!panel.open) notice("Test wallet connected.");
          });
        }),
    );
}
$("wallet").onclick = wallet;
async function read(who, id) {
  if (!valid(who, id))
    throw Error("Enter a valid studio address and alphanumeric ID.");
  const raw = await (
    await sdk()
  ).readContract({
    address,
    functionName: "inspect",
    args: [who, id],
    transactionHashVariant: "latest-final",
  });
  if (!raw) throw Error("No finalized record for this address and ID.");
  return JSON.parse(raw);
}
async function send(fn, args) {
  const who = user,
    p = provider,
    key = local;
  notice("Checking network and consensus fee…");

  await sdk();
  const c = lib.createClient({
    chain,
    account: key || who,
    provider: p || undefined,
  });
  if (
    BigInt(await c.request({ method: "eth_chainId", params: [] })) !== 61999n ||
    BigInt(await c.request({ method: "eth_gasPrice", params: [] })) !== 0n
  )
    throw Error("Expected zero gas price on 61999.");
  const fees = await c.estimateTransactionFees({});
  const balance = async () =>
    BigInt(
      await c.request({ method: "eth_getBalance", params: [who, "latest"] }),
    );
  if (key && (await balance()) === 0n)
    await c.request({ method: "sim_fundAccount", params: [who, 1e18] });
  if ((await balance()) < fees.feeValue)
    throw Error("Insufficient test GEN. Use the Studio faucet.");
  if (
    user !== who ||
    (p &&
      (BigInt(await p.request({ method: "eth_chainId" })) !== 61999n ||
        (await p.request({ method: "eth_accounts" }))[0]?.toLowerCase() !==
          who.toLowerCase()))
  )
    throw Error("Wallet changed. Reconnect.");
  if (
    !confirm(
      fn +
        " " +
        args[0] +
        " on Studionet? Public record. Consensus deposit: " +
        Number(fees.feeValue) / 1e18 +
        " test GEN.",
    )
  )
    return notice("Submission canceled.");
  notice("Awaiting signature and broadcast…");
  const hash = await c.writeContract({
    address,
    functionName: fn,
    args,
    value: 0n,
    leaderOnly: false,
    fees,
  });
  const t = {
    hash,
    signer: who,
    who: fn === "resolve" ? args[1] : who,
    id: args[0],
    fn,
    status: "SUBMITTED",
  };
  recent.unshift(t);
  remember();
  await track(t);
}
function guide() {
  open(
    "FIELD GUIDE",
    `<h2>Music from motion</h2>
 <p>01 / Pick a star system with the arrows. Touch a planet to hear it and swap it into your duet. Select INNER or OUTER below for precise tuning. Drag across the tracks to pluck them like harp strings. Drag sideways to spin.</p>
 <p>02 / Press the star or the play disc. The inner planet sounds every 1.4 seconds at 1×. Its partner plays slower and lower in proportion to its orbital period. Tap CATALOG to hear the suggested ideal ratio instead. Tap IDEAL to switch back. Distances, sizes, colors and phases are illustrative.</p>
 <p>03 / Turn to Check ratio. Lock a small-integer claim with a tolerance. A second transaction asks GenLayer validators to independently retrieve both NASA periods and their reported errors.</p>
 <p>04 / Record vault lets anyone resolve a locked score and replay the evidence. A numerical match alone cannot establish dynamical resonance.</p>
 <button id="listen">Choose a system</button><button id="try">Explore two live scores</button>
 <p>${link(explorer + "address/" + address, "Studionet · 61999")} · ${link("https://github.com/gqzy1/orbitone-genlayer", "Source code")}</p>`,
  );
  $("listen").onclick = systems;
  $("try").onclick = vault;
}
$("info").onclick = $("guide").onclick = guide;
function systems() {
  open(
    "STAR ATLAS",
    "<h2>Choose a system</h2>" +
      hosts
        .map(
          (h, i) =>
            '<button data-s="' +
            i +
            '">' +
            h +
            " <small>" +
            catalog[h].length +
            " WORLDS</small></button>",
        )
        .join(""),
  );
  document.querySelectorAll("[data-s]").forEach(
    (b) =>
      (b.onclick = () => {
        switchSystem(+b.dataset.s);
        panel.close();
      }),
  );
}
$("system").onclick = systems;
for (const [slot, id] of ["inner", "outer"].entries()) {
  $(id).onclick = () => {
    const list = menu(slot);
    open(
      "ORBIT SELECTOR",
      "<h2>Choose " +
        id +
        " voice</h2>" +
        list
          .map(
            (r, i) =>
              '<button data-m="' +
              i +
              '" ' +
              (r.disabled ? "disabled" : "") +
              ">" +
              r.title +
              "</button>",
          )
          .join("") +
        "<p>Inner periods must be shorter than outer periods.</p>",
    );
    document.querySelectorAll("[data-m]").forEach(
      (b) =>
        (b.onclick = () => {
          list[b.dataset.m].act();
          panel.close();
        }),
    );
  };
}
function source(h) {
  return wide.url.replace("TRAPPIST-1", h);
}
$("source").onclick = () => {
  if (resetReplay()) return;
  open(
    "SOURCE / PSCompPars",
    "<h2>" +
      host() +
      "</h2><p>The instrument uses a bundled NASA Exoplanet Archive snapshot. A resolution requests fresh data independently of this display.</p>" +
      catalog[host()]
        .map(
          (d) =>
            '<div class="entry">' +
            d.pl_name +
            "<span>" +
            d.pl_orbper +
            " d</span></div>",
        )
        .join("") +
      "<p>" +
      link(source(host()), "Open NASA TAP query") +
      " · " +
      link(
        "https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html",
        "Field definitions",
      ) +
      "</p>",
  );
};
function sign(action, fn) {
  const btn = $("sign");
  btn.dataset.action = action;
  btn.textContent = user ? action : "Link wallet to continue";
  btn.onclick = () => {
    if (!user) return wallet();
    run(fn);
  };
}
function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}
function tune() {
  const rows = pair(),
    h = host(),
    [a, b] = nearest(),
    ratio = rows[1].pl_orbper / rows[0].pl_orbper;
  open(
    "INTERVAL LAB",
    `<h2>${rows[0].pl_name} × ${rows[1].pl_name.slice(-1)}</h2>
 <div class="kicker">PERIOD PREVIEW · ${ratio.toFixed(7)} : 1</div>
 <p>Lock an outer / inner period ratio before the live lookup. The suggested fraction is a listening aid.</p>
 <div class="strip"><label>Numerator<input id="p" type="number" value="${a}" min="2" max="32"></label> : <label>Denominator<input id="den" type="number" value="${b}" min="1" max="31"></label></div>
 <label>Tolerance ± <span id="bp"></span>%<input type="range" id="band" min="1" max="500" value="${replayBand()}"></label>
 <p id="deviation"></p><label>Public score ID<input id="key" maxlength="32" value="Arc${String(Date.now()).slice(-8)}"></label>
 <button id="sign" class="main"></button><p>Two Studionet transactions. First lock the claim, then resolve with NASA. Free test GEN only. No changes after locking.</p>`,
  );
  function values() {
    return [+$("p").value, +$("den").value, +$("band").value];
  }
  function update() {
    const [p, d, t] = values();
    $("bp").textContent = (t / 100).toFixed(2);
    $("deviation").textContent =
      p > 0 && d > 0
        ? "Center deviation · " +
          (Math.abs((ratio * d) / p - 1) * 100).toFixed(4) +
          "%. Final decisions use both error bounds."
        : "Enter a positive ratio.";
  }
  for (const id of ["p", "den", "band"]) $(id).oninput = update;
  update();
  sign("Lock ratio on GenLayer", async () => {
    const id = $("key").value.trim(),
      [p, d, t] = values();
    if (
      !valid(user, id) ||
      !Number.isInteger(p) ||
      !Number.isInteger(d) ||
      p > 32 ||
      d < 1 ||
      p <= d ||
      gcd(p, d) !== 1
    )
      throw Error(
        "Use an alphanumeric ID and a reduced fraction with 1 ≤ denominator < numerator ≤ 32.",
      );
    const args = [id, h, ...rows.map((r) => r.pl_name.slice(-1)), p, d, t];
    await submit("inscribe", args);
  });
}
$("tune").onclick = tune;
function vault() {
  open(
    "RECORD VAULT",
    `<h2>Three recorded duets</h2>
 <p>Compare two 3:2 bands for TRAPPIST-1 d and e, then hear the borderline 7:5 score for Kepler-11 d and e.</p>
 <button id="wide">Lyra01 &nbsp;·&nbsp; ±1.00%</button><button id="tight">Lyra02 &nbsp;·&nbsp; ±0.20%</button>
 <button id="drift">Drift03 &nbsp;·&nbsp; ±0.76%</button><h3>Find a score</h3><label>Composer address<input id="who" placeholder="0x…" value="${esc(user || net.owner)}"></label><label>Score ID<input id="find" maxlength="32" value="Lyra01"></label><button id="lookup">Read finalized record</button>
 ${recent.length ? "<p>LOCAL TRANSACTIONS · tap to recheck</p>" : ""}
 ${recent.map((t, i) => '<button data-resume="' + i + '">' + t.id + " · " + t.fn + " · " + esc(t.status) + "</button>").join("")}
 <p>${link(explorer + "address/" + address, "Studionet contract")} · ${link("https://github.com/gqzy1/orbitone-genlayer", "Repository")}</p>`,
  );
  $("drift").onclick = () => lookup(session[0].who, "Drift03", drift);
  $("wide").onclick = () => lookup(net.owner, "Lyra01", wide);
  $("tight").onclick = () => lookup(net.owner, "Lyra02", narrow);
  $("lookup").onclick = () =>
    lookup($("who").value.trim(), $("find").value.trim());
  document
    .querySelectorAll("[data-resume]")
    .forEach(
      (b) => (b.onclick = () => run(() => track(recent[b.dataset.resume]))),
    );
}
$("vault").onclick = vault;
function lookup(who, id, backup) {
  run(async () => {
    open("RECEIVER", "<h2>Reading Studionet…</h2>");
    try {
      score(who, id, await read(who, id));
    } catch (e) {
      if (backup) score(who, id, backup, true);
      else {
        vault();
        throw e;
      }
    }
  });
}
function score(who, id, s, cached = false) {
  const locked = s.status === "LOCKED",
    url = location.origin + location.pathname + "?owner=" + who + "&id=" + id;
  const details = {
    LOCKED:
      "Conditions frozen. Anyone can resolve this score using the public catalog.",
    INSIDE: "The full reported interval fits inside the chosen band.",
    OUTSIDE: "The reported interval lies entirely outside the band.",
    UNCERTAIN: "The bounds do not support a decisive result.",
  };
  const ratio = locked
    ? null
    : [s.bounds[1][0] / s.bounds[0][2], s.bounds[1][2] / s.bounds[0][0]];
  const refs = Object.values(net.transactions)
    .filter(
      (t) =>
        t.args?.[0] === id && who.toLowerCase() === net.owner.toLowerCase(),
    )
    .map((t) => t.hash);
  if (session[0].who.toLowerCase() === who.toLowerCase() && id === "Drift03")
    refs.push(...session.map((t) => t.hash));
  open(
    "SCORE / " + id,
    `<small class="kicker">${cached ? "SAVED SNAPSHOT · RPC UNAVAILABLE" : "LIVE READ · FINALIZED"}</small>
 <h2>${s.targets.map(esc).join(" × ")}</h2>
 <div class="strip"><span class="result">${esc(s.status)}</span><span>${s.ratio.join(":")} ± ${(s.bps / 100).toFixed(2)}%</span></div>
 <p>${details[s.status]}</p>
 ${locked ? '<button id="sign" class="main"></button>' : `<p>Outer / inner interval<br>${ratio.map((x) => x.toFixed(9)).join(" — ")}</p>${s.bounds.map((r, i) => '<div class="entry">' + esc(s.targets[i]) + "<span>" + r[1] / s.scale + " d</span></div>").join("")}<p>${link(s.url, "NASA source")} · Numerical proximity alone does not prove resonance.</p>`}
 <button id="replay">Load pair in instrument</button>
 <button id="download">Export score JSON</button><button id="back">Record vault</button>
 <p>${link(url, "Shareable record")} · ${esc(short(who))}<br>${refs.map(txLink).join(" ")}</p>`,
  );
  if (locked) sign("Resolve with NASA", () => submit("resolve", [id, who]));
  $("back").onclick = vault;
  $("replay").onclick = () => {
    try {
      recall(s, id);
      panel.close();
    } catch (e) {
      notice(e.message);
    }
  };
  $("download").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [JSON.stringify({ address, who, id, cached, state: s }, null, 2)],
        { type: "application/json" },
      ),
    );
    a.download = id + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  };
}
async function submit(fn, args) {
  const backup = $("content");
  backup.inert = true;
  try {
    await send(fn, args);
  } finally {
    backup.inert = false;
  }
}
async function track(t) {
  await sdk();
  open(
    "TRANSMISSION",
    "<h2>Following your score</h2><p>" +
      t.id +
      " · " +
      t.fn +
      '</p><div id="stageText"></div><p>' +
      txLink(t.hash) +
      "</p><p>You can return to this transaction through Record vault. Keep temporary wallets open until completion.</p>",
  );
  $("notice").hidden = true;
  for (let i = 0; i < 80; i++) {
    if ($("stageText"))
      $("stageText").textContent = t.status + " · waiting for finality";
    const tx = await reader.getTransaction({ hash: t.hash }).catch(() => null);
    if (tx) {
      t.status = tx.statusName;
      remember();
      if (["CANCELED", "UNDETERMINED", "REJECTED"].includes(t.status))
        throw Error("Transaction " + t.status + " · see Record vault.");
      if (t.status === "FINALIZED") {
        if (
          tx.result_name !== "MAJORITY_AGREE" ||
          tx.leader_only !== false ||
          tx.consensus_data?.leader_receipt?.at(-1)?.execution_result !==
            "SUCCESS" ||
          tx.from_address.toLowerCase() !== t.signer.toLowerCase() ||
          tx.to_address.toLowerCase() !== address.toLowerCase()
        )
          throw Error(
            "Finalized without verified success. Inspect the receipt.",
          );
        const s = await read(t.who, t.id);
        if (t.fn === "resolve" && s.status === "LOCKED")
          throw Error("Resolution not yet visible. Recheck from Record vault.");
        score(t.who, t.id, s);
        $("content").insertAdjacentHTML(
          "beforeend",
          "<p>FINALIZED · MAJORITY_AGREE · SUCCESS " + txLink(t.hash) + "</p>",
        );
        return;
      }
    }
    await new Promise((r) => setTimeout(r, 4000));
  }
  notice("Pending. Resume via Record vault.", t.hash);
}
const params = new URLSearchParams(location.search);
if (params.has("owner")) lookup(params.get("owner"), params.get("id") || "");
