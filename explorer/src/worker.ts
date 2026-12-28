import { env } from "@huggingface/transformers";
import * as ort from "onnxruntime-web/wasm";
import wasmURL from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";
import factoryURL from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import { loadModel } from "./generate.ts";
import { checkInput, models } from "./engine.ts";

env.allowLocalModels = false;
env.useWasmCache = false;
const wasm = env.backends.onnx.wasm!;
wasm.numThreads = 1;
wasm.wasmPaths = {
  wasm: new URL(wasmURL, self.location.href).href,
  mjs: new URL(factoryURL, self.location.href).href,
};

async function loadWeights(index: number) {
  const { repo, revision, size } = models[index];
  const url =
    "https://huggingface.co/" +
    repo +
    "/resolve/" +
    revision +
    "/onnx/model_quantized.onnx";
  let cache: Cache | undefined;
  try {
    cache = await caches.open(env.cacheKey);
  } catch {
    /* Private browsing may disable storage. */
  }
  const cached = await cache?.match(url);
  if (cached) return new Uint8Array(await cached.arrayBuffer());
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok || !response.body) throw Error("Unable to download model");
  const reader = response.body.getReader();
  let loaded = 0;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      loaded += value.length;
      self.postMessage({ value: Math.min(100, (100 * loaded) / (size * 1e6)) });
      controller.enqueue(value);
    },
  });
  const blob = await new Response(stream).blob();
  try {
    await cache?.put(url, new Response(blob));
  } catch {
    /* Cache quota is optional. */
  }
  return new Uint8Array(await blob.arrayBuffer());
}
self.onmessage = async ({ data }) => {
  const { index, prompt, options, seed, forced } = data;
  try {
    const warning = checkInput(prompt, options.guard);
    if (warning) throw Error(warning);
    const model = await loadModel(index, ort, await loadWeights(index));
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
