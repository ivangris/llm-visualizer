import { env } from "@huggingface/transformers";
import wasmURL from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import factoryURL from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import { loadModel } from "./generate.ts";
import { checkInput } from "./engine.ts";

env.allowLocalModels = false;
env.useWasmCache = false;
const wasm = env.backends.onnx.wasm!;
wasm.numThreads = 1;
wasm.wasmPaths = {
  wasm: new URL(wasmURL, self.location.href).href,
  mjs: new URL(factoryURL, self.location.href).href,
};

self.onmessage = async ({ data }) => {
  const { index, prompt, options, seed, forced } = data;
  try {
    const warning = checkInput(prompt, options.guard);
    if (warning) throw Error(warning);
    const model = await loadModel(index, (value) =>
      self.postMessage({ value }),
    );
    const trace = await model.generate(
      prompt,
      options,
      seed,
      (step) => self.postMessage({ step }),
      (input) => self.postMessage({ input }),
      forced,
    );
    self.postMessage({ done: true, stop: trace.stop });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : "Unable to start local inference.",
    });
  }
};
