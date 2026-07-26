import assert from "node:assert/strict";
import test from "node:test";
import { runCli } from "../dist/cli.js";

const capture = async (args) => {
  const messages = [];
  await runCli(args, (...values) => messages.push(values.join(" ")));
  return messages.join("\n");
};

test("prints themes through the packaged CLI", () => {
  return capture(["themes"]).then((output) => assert.match(output, /night\ndracula\ngithub/));
});

test("presents the README-first workflow in help", () => {
  return capture(["--help"]).then((output) => {
    assert.match(output, /Turn an existing README/);
    assert.match(output, /repo-stage\s+Read README\.md, render, and insert/);
    assert.match(output, /--no-write/);
  });
});

test("rejects unknown zero-config options", async () => {
  await assert.rejects(
    () => runCli(["auto", "--mystery"], () => {}),
    /Unknown option: --mystery/,
  );
  await assert.rejects(
    () => runCli(["--mystery"], () => {}),
    /Unknown option: --mystery/,
  );
});

test("rejects unknown options", async () => {
  await assert.rejects(
    () => runCli(["render", "examples/basic/demo.yml", "--mystery"], () => {}),
    /Unknown option: --mystery/,
  );
});

test("rejects options without values", async () => {
  await assert.rejects(
    () => runCli(["preview", "examples/basic/demo.yml", "--output"], () => {}),
    /--output requires a value/,
  );
});
