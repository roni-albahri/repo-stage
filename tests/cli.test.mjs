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
