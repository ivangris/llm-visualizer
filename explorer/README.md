# Token Atlas

[Open Token Atlas](https://token-atlas-llm.glovedyarrow8.chatgpt.site/)

A browser-only sequel to the original LLM Visualizer. See the token a language model picked, the alternatives it passed over, and what happens if you choose another one. The original Next.js app remains in the parent directory. This app builds independently.

## A one-minute demo

1. Press **Play** or step through the opening story. Every purple choice becomes part of the next prediction. The gray candidates stop there.
2. Click **boy** at step 2. The model preferred **man** but sampled **boy**. Click **Under the hood** to see the input, raw score, rank, and how the sampling controls changed the odds.
3. Choose **Compare**. The models see the same prompt and use the same sequence of random draws. After their first different choice, their contexts are different too.
4. Try **Fact check: Explain how an LLM works.** Both small models get the definition wrong. LLM stands for large language model. Token probabilities measure text prediction, not factual accuracy.

**Why did the comma win?** Open this lesson in Try an example. At step 15, the period occupies the first 62.1% of the draw. The comma occupies the next 22.0%. The white marker landed at 82.1 out of 100, in the comma's slice. Values are rounded. Set Top-k to 1 and generate to always pick the favorite.

**Attention:** Select a word, then step through the answer. The ribbons show attention before each choice. A word that gets a lot of attention did not necessarily cause the answer.

**[One word, two paths](https://token-atlas-llm.glovedyarrow8.chatgpt.site/?demo=one-word):** In **Compare > Paths**, the same model reaches “a young boy” on both sides. We replace “named” with “who” on the right. Click **Next token** once: the model now sees different text. Watch the attention on “boy” and compare the next words. Select an earlier word to track its position on both sides, or use **Back to split** to replay. After trying your own branch in Explore, **Compare paths** shows it alongside the previous answer. Expand **Under the hood** below the main view for the selected token's details.

**Trying a different ending:** Pick the gray period, then **Play this branch**. Undo branch restores your previous answer. Eight prerecorded forks are available at step 15 of the comma lesson and step 3 of the opening story (SmolLM2 135M). Elsewhere choose **Continue here**. The browser loads one model, replays the exact prefix and your alternative, then generates a fresh continuation. Steps fixed by this action are labeled Guided. The device recomputes their odds, which can differ from a CPU recording. A live fork allows room for eight more steps up to the 64-token ceiling. A filtered token or end marker cannot be used as a continuation.

**Try your own prompt:** Use the sliders button to choose either sentence completion or question answering. Generate asks before loading model files. Try an invented email address with the email guard on. This simple local check stops before inference. It is an example of an application rule, not a general safety system.

## Running locally

Use Node 22.19+ and npm. From the repository root:

```sh
cd explorer
npm ci
npm test
npm run build
npm run preview
```

For development, run `npm run dev`. For static hosting, serve `dist/` over HTTPS with WebAssembly and JavaScript MIME types. The relative asset URLs also work in a subdirectory. The Sites manifest belongs to the original project. When publishing a fork, register your own Site.

## How it works

- **Recorded examples** come from real quantized model runs, not handwritten probabilities. The seven examples (26 traces) and eight alternate paths are bundled with the page. To regenerate them, run `node --experimental-strip-types scripts/record.mjs` then `node scripts/examples.mjs`. That downloads the pinned models, runs local CPU inference and writes scratch data under the ignored `.cache/` folder. The recordings use a shared seed of 7414. Live runs use a fresh seed shared by both models.
- **Live inference** uses [SmolLM2 135M](https://huggingface.co/onnx-community/SmolLM2-135M-Instruct-ONNX) and [SmolLM2 360M](https://huggingface.co/onnx-community/SmolLM2-360M-Instruct-ONNX). Allow approximately 136 MB and 363 MB respectively, plus a shared 14 MB ONNX WebAssembly runtime and tokenizer/config files. Browsers may evict or fail to cache large downloads. Use a recent desktop browser with sufficient memory for live comparisons. For text completion, [TinyStories 3M](https://huggingface.co/onnx-community/TinyStories-3M-ONNX) and [TinyStories Instruct 33M](https://huggingface.co/onnx-community/TinyStories-Instruct-33M-ONNX) add two smaller options at about 17 and 77 MB. These two do not use a chat template. Any two compatible models run sequentially to limit memory use, then play side by side.
- **Generation** in `src/generate.ts` uses Transformers.js for tokenization and a single ONNX session with a key/value cache per answer. Each step feeds the exact chosen token ID back to the model. The first split in Compare measures different decoded text at the same step, so different token boundaries can also cause a split.
- **Attention** in `src/attention.ts` adds an output for an existing final-layer self-attention softmax tensor in memory. The model weights stay unchanged. We read only the last query row, averaged across heads. The weights sum to one over the entire available context, including any chat formatting tokens. Brightness is relative to the strongest weight at the current step. The same attention applies to all alternatives at this step. Forking recomputes future attention. A worker keeps inference off the UI thread. Stopping the worker releases the model. Playback controls change the view, not the model.
- **Probabilities** in `src/engine.ts` use softmax over all finite scores, then temperature scaling, top-k, and top-p in that order for sampling. The tree and bars show the final draw probabilities. Others includes every choice not shown. A tiny positive probability displays as <0.1%. Entropy measures uncertainty in bits. Multiplying conditional probabilities gives the chance of the displayed path up to that point under the configured draw. A guided path shows what its odds would have been without forcing it.
- **Visualization** in `src/Tree.tsx` uses HTML nodes and SVG edges. Drag to pan, use Ctrl or Cmd with the wheel to zoom, and use Fit to see the whole tree. Horizontal, vertical and radial views share the same trace. Space toggles playback and left/right arrows step when the page has focus. `src/Inspector.tsx` explains the selected step. `src/Dialogs.tsx` holds the settings, download disclosure and guided lesson.
- **Limits**: these are small models and may invent facts, repeat text, or stop mid-sentence at the token limit. Individual token labels can show incomplete characters. The full answer is decoded from the entire sequence. No hidden reasoning, attention maps, or private provider guardrails are inferred from probabilities.

## Privacy and cost

No OpenAI endpoint, account, API key, or inference bill is involved. The app fetches static files and model weights. It does not transmit prompts or save prompts or answers in browser storage. Your device supplies memory and CPU time. Network or hosting charges can still apply.

## Verification

`npm test` covers probability calculations, filters, sampling, guided choices, the guard and attention shape and normalization, the comma lesson, branch continuity, and all four models' recorded traces. For a release also check one live prompt, Compare, branch continuation, the guard and a narrow viewport in a real browser. Changes to the GitHub branch do not automatically update a separately published ChatGPT Site.
