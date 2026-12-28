import protobuf from "protobufjs/minimal.js";

// Add an ONNX GraphProto.output for one existing Softmax result. Preserve the
// original nodes and weights verbatim, including large packed initializers.
export function exposeAttention(model: Uint8Array, name: string) {
  const reader = protobuf.Reader.create(model);
  while (reader.pos < reader.len) {
    const tag = reader.uint32();
    if (tag !== 58) {
      reader.skipType(tag & 7);
      continue;
    }
    const sizeOffset = reader.pos;
    const size = reader.uint32();
    const start = reader.pos;
    const end = start + size;
    if (end > model.length) throw Error("Incomplete model file");
    // ValueInfoProto: name, tensor type FLOAT, four dynamic dimensions.
    const header = protobuf.Writer.create()
      .uint32(98)
      .fork()
      .uint32(10)
      .string(name)
      .uint32(18)
      .fork()
      .uint32(10)
      .fork()
      .uint32(8)
      .uint32(1)
      .uint32(18)
      .fork();
    for (let i = 0; i < 4; i++) header.uint32(10).uint32(0);
    const output = header.ldelim().ldelim().ldelim().ldelim().finish();
    const len = protobuf.Writer.create()
      .uint32(size + output.length)
      .finish();
    const graphStart = sizeOffset + len.length;
    const out = new Uint8Array(
      model.length + output.length + graphStart - start,
    );
    out.set(model.subarray(0, sizeOffset));
    out.set(len, sizeOffset);
    out.set(model.subarray(start, end), graphStart);
    out.set(output, graphStart + size);
    out.set(model.subarray(end), graphStart + size + output.length);
    return out;
  }
  throw Error("No ONNX graph found");
}

// [batch, heads, query, key]. Only the last input position predicts this token.
export function readAttention(
  data: Float32Array,
  dims: readonly number[],
  count: number,
) {
  const [batch, heads, queries, keys] = dims;
  if (
    dims.length !== 4 ||
    batch !== 1 ||
    !heads ||
    !queries ||
    keys !== count ||
    data.length !== heads * queries * keys
  )
    throw Error("Attention shape differs from context");
  const row = Array<number>(keys).fill(0);
  for (let h = 0; h < heads; h++) {
    const offset = ((h + 1) * queries - 1) * keys;
    for (let j = 0; j < keys; j++) row[j] += data[offset + j] / heads;
  }
  if (
    row.some((x) => !Number.isFinite(x) || x < 0) ||
    Math.abs(row.reduce((a, b) => a + b, 0) - 1) > 0.001
  )
    throw Error("Invalid attention weights");
  return row;
}
