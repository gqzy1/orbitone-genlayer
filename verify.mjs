import { createClient, abi } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const { owner, address, transactions, sha256 } = JSON.parse(
  read("network.json"),
);
const browser = JSON.parse(read("browser.json"));
const code = read("contract.py");
const client = createClient({ chain: studionet });
assert.equal(
  BigInt(await client.request({ method: "eth_chainId", params: [] })),
  61999n,
);
assert.equal(createHash("sha256").update(code).digest("hex"), sha256);
assert.equal(await client.getContractCode(address), code);
const expected = {
  inscribe: ["Drift03", "Kepler-11", "d", "e", 7, 5, 76],
  resolve: ["Drift03", browser[0].who],
};
for (const t of browser)
  transactions[t.fn] = {
    hash: t.hash,
    signer: t.signer,
    functionName: t.fn,
    args: expected[t.fn],
  };
assert.equal(Object.keys(transactions).length, 7);
await Promise.all(
  Object.entries(transactions).map(async ([label, entry]) => {
    const tx = await client.getTransaction({ hash: entry.hash });
    assert.equal(tx.statusName, "FINALIZED");
    assert.equal(tx.result_name, "MAJORITY_AGREE");
    assert.equal(
      tx.consensus_data.leader_receipt.at(-1).execution_result,
      "SUCCESS",
    );
    assert.equal(tx.leader_only, false);
    assert.ok(Object.values(tx.consensus_data.votes).includes("agree"));
    assert.equal(
      tx.from_address.toLowerCase(),
      (entry.signer || owner).toLowerCase(),
    );
    assert.equal(tx.to_address.toLowerCase(), address.toLowerCase());
    assert.equal(
      JSON.parse(read("receipt-" + label + ".json")).hash,
      entry.hash,
    );
    if (label !== "deploy") {
      const call = Object.fromEntries(
        abi.calldata.decode(Buffer.from(tx.data.calldata.base64, "base64")),
      );
      assert.equal(call[""] ?? call.method, entry.functionName);
      assert.deepEqual(
        call.args.map((x) => (typeof x === "bigint" ? Number(x) : x)),
        entry.args,
      );
    }
    console.log(label, entry.hash, "verified");
  }),
);
await Promise.all(
  [
    ["pass", owner, "Lyra01"],
    ["miss", owner, "Lyra02"],
    ["drift", browser[0].who, "Drift03"],
  ].map(async ([key, who, id]) => {
    const raw = await client.readContract({
      address,
      functionName: "inspect",
      args: [who, id],
      transactionHashVariant: "latest-final",
    });
    assert.deepEqual(
      JSON.parse(raw),
      JSON.parse(read("state-" + key + ".json")),
    );
    console.log(id, JSON.parse(raw).status, "verified");
  }),
);
